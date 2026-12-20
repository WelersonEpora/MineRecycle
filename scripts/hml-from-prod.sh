#!/usr/bin/env bash
# Atualiza o HML com os dados da produção: banco e arquivos. A produção é só lida.
#
# O que faz, em ordem:
#   1. Confere as travas (abaixo). Qualquer falha para o script antes de gravar algo.
#   2. Lê o banco da produção (pg_dump, transação só de leitura) para um arquivo temporário, apagado no fim.
#   3. Para o backend do HML (a produção continua no ar).
#   4. Recria o schema do HML e carrega o dump numa transação só, apagando no mesmo passo os dados pessoais e de
#      acesso: pedidos, log de acesso e links de comprador. Se algo falhar, o banco do HML fica como estava.
#   5. Esvazia o volume de arquivos do HML e copia o da produção (montado só para leitura).
#   6. Sobe o HML e roda as migrations (a branch hml pode estar à frente da produção).
#   7. Imprime só contagens. Nunca nomes, conteúdo ou senhas.
#
# Travas (cada uma impede que a produção seja alterada):
#   - Escrita no banco só com o usuário do HML, que não é superusuário e não consegue nem conectar no banco da
#     produção. O script confere as duas coisas e para se alguma não valer.
#   - Leitura da produção com default_transaction_read_only=on (o Postgres recusa qualquer escrita).
#   - Volume da produção montado com :ro (o kernel recusa qualquer escrita).
#   - Destino precisa ter "hml" no nome do banco, do usuário, do volume e do projeto Compose, e ser diferente da
#     origem.
#   - Nenhum comando para, sobe ou altera os contêineres da produção.
#
# Uso no servidor (como deploy, que roda o Docker):
#   sudo -iu deploy bash /opt/apps/minerecycle-hml/app/scripts/hml-from-prod.sh --dry-run   # só confere e lê
#   sudo -iu deploy bash /opt/apps/minerecycle-hml/app/scripts/hml-from-prod.sh             # pede confirmação
#
# Configuração: lida dos .env da produção e do HML (SRC_APP_DIR, DST_APP_DIR). Para o teste local
# (scripts/test-hml-from-prod.sh), tudo pode vir por variável de ambiente: SRC_DB, SRC_USER, SRC_PASSWORD,
# SRC_VOLUME, DST_DB, DST_USER, DST_PASSWORD, DST_VOLUME, DST_APP_DIR (vazio = não mexe em contêiner do HML).
set -euo pipefail

DRY_RUN=0
ASSUME_YES=0
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --yes) ASSUME_YES=1 ;;
    *) echo "Uso: $0 [--dry-run] [--yes]" >&2; exit 2 ;;
  esac
done

PG_CONTAINER="${PG_CONTAINER:-postgres}"
ALPINE_IMAGE="${ALPINE_IMAGE:-alpine:3.20}"
SRC_APP_DIR="${SRC_APP_DIR-/opt/apps/minerecycle/app}"
DST_APP_DIR="${DST_APP_DIR-/opt/apps/minerecycle-hml/app}"

log() { echo "$(date -u +'%F %T') $*"; }
fail() { log "ERRO: $*"; exit 1; }

# Lê uma chave de um .env sem executar o arquivo.
env_value() {
  local file="$1" key="$2"
  [ -f "$file" ] || return 0
  # Chave ausente não é erro (o padrão vale): sem o "|| true", o grep sem resultado pararia o script em silêncio
  # (set -e com pipefail), como aconteceu na produção, que não tem FILE_STORAGE_VOLUME no .env.
  { grep -E "^${key}=" "$file" || true; } | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//"
}

SRC_ENV="${SRC_APP_DIR:+$SRC_APP_DIR/.env}"
DST_ENV="${DST_APP_DIR:+$DST_APP_DIR/.env}"

SRC_DB="${SRC_DB:-$(env_value "$SRC_ENV" POSTGRES_DATABASE)}"
SRC_USER="${SRC_USER:-$(env_value "$SRC_ENV" POSTGRES_USER)}"
SRC_PASSWORD="${SRC_PASSWORD:-$(env_value "$SRC_ENV" POSTGRES_PASSWORD)}"
SRC_VOLUME="${SRC_VOLUME:-$(env_value "$SRC_ENV" FILE_STORAGE_VOLUME)}"
SRC_VOLUME="${SRC_VOLUME:-minerecycle_file_storage}"

DST_DB="${DST_DB:-$(env_value "$DST_ENV" POSTGRES_DATABASE)}"
DST_USER="${DST_USER:-$(env_value "$DST_ENV" POSTGRES_USER)}"
DST_PASSWORD="${DST_PASSWORD:-$(env_value "$DST_ENV" POSTGRES_PASSWORD)}"
DST_VOLUME="${DST_VOLUME:-$(env_value "$DST_ENV" FILE_STORAGE_VOLUME)}"
DST_PROJECT=""
if [ -n "$DST_APP_DIR" ]; then
  DST_PROJECT="$(env_value "$DST_ENV" COMPOSE_PROJECT)"
fi

# psql/pg_dump dentro do contêiner do Postgres, como o usuário indicado. A senha vai por variável de ambiente
# do processo (nunca na linha de comando nem no log).
pg_src() { docker exec -i -e PGPASSWORD="$SRC_PASSWORD" -e PGOPTIONS="-c default_transaction_read_only=on" "$PG_CONTAINER" "$@"; }
pg_dst() { docker exec -i -e PGPASSWORD="$DST_PASSWORD" "$PG_CONTAINER" "$@"; }
src_sql() { pg_src psql -X -q -At -v ON_ERROR_STOP=1 -U "$SRC_USER" -d "$SRC_DB" -c "$1"; }
dst_sql() { pg_dst psql -X -q -At -v ON_ERROR_STOP=1 -U "$DST_USER" -d "$DST_DB" -c "$1"; }

COUNTS_SQL="select (select count(*) from public.lot) || ' lotes, ' || (select count(*) from public.package) || ' pacotes, '"
COUNTS_SQL+=" || (select count(*) from public.attachment) || ' anexos, ' || (select count(*) from public.inquiry) || ' pedidos, '"
COUNTS_SQL+=" || (select count(*) from public.access_link) || ' links, ' || (select count(*) from public.app_user) || ' usuários'"

volume_summary() {
  docker run --rm -v "$1":/data:ro "$ALPINE_IMAGE" sh -c \
    'echo "$(find /data -type f | wc -l) arquivos, $(du -sh /data | cut -f1)"'
}

dc_dst() {
  docker compose -p "$DST_PROJECT" --project-directory "$DST_APP_DIR" -f "$DST_APP_DIR/docker/compose.prod.yml" "$@"
}

# ---------------------------------------------------------------------------------------------------------------
log "[1/7] Conferindo as travas..."

for v in SRC_DB SRC_USER SRC_VOLUME DST_DB DST_USER DST_VOLUME; do
  [ -n "${!v}" ] || fail "$v vazio (confira os .env da produção e do HML)."
done
[ "$SRC_DB" != "$DST_DB" ] || fail "banco de origem e de destino são o mesmo."
[ "$SRC_USER" != "$DST_USER" ] || fail "usuário de origem e de destino são o mesmo."
[ "$SRC_VOLUME" != "$DST_VOLUME" ] || fail "volume de origem e de destino são o mesmo."
case "$DST_DB" in *hml*) ;; *) fail "o banco de destino ($DST_DB) não tem 'hml' no nome." ;; esac
case "$DST_USER" in *hml*) ;; *) fail "o usuário de destino ($DST_USER) não tem 'hml' no nome." ;; esac
case "$DST_VOLUME" in *hml*) ;; *) fail "o volume de destino ($DST_VOLUME) não tem 'hml' no nome." ;; esac
case "$SRC_DB$SRC_USER$SRC_VOLUME" in *hml*) fail "a origem tem 'hml' no nome: origem e destino invertidos?" ;; esac
if [ -n "$DST_APP_DIR" ]; then
  case "$DST_PROJECT" in *hml*) ;; *) fail "o projeto Compose do HML ('$DST_PROJECT') não tem 'hml' no nome." ;; esac
  [ "$(cd "$DST_APP_DIR" && pwd -P)" != "$(cd "$SRC_APP_DIR" && pwd -P)" ] || fail "pasta do HML é a da produção."
fi

docker volume inspect "$SRC_VOLUME" >/dev/null 2>&1 || fail "volume de origem $SRC_VOLUME não existe."
docker volume inspect "$DST_VOLUME" >/dev/null 2>&1 || fail "volume de destino $DST_VOLUME não existe."

[ "$(src_sql "select rolsuper from pg_roles where rolname = current_user")" = "f" ] \
  || fail "o usuário de origem é superusuário."
[ "$(dst_sql "select rolsuper from pg_roles where rolname = current_user")" = "f" ] \
  || fail "o usuário de destino é superusuário."
[ "$(dst_sql "select current_database()")" = "$DST_DB" ] || fail "não conectou no banco de destino."

# A barreira principal: o usuário que grava (HML) não pode nem entrar no banco da produção.
if pg_dst psql -X -q -At -U "$DST_USER" -d "$SRC_DB" -c "select 1" >/dev/null 2>&1; then
  fail "o usuário do HML ($DST_USER) consegue conectar no banco da produção. Pare e revise as permissões."
fi
log "  OK: usuários sem superusuário e o do HML sem acesso ao banco da produção."

log "  Produção: $(src_sql "$COUNTS_SQL"); $(volume_summary "$SRC_VOLUME")"
log "  HML hoje: $(dst_sql "select count(*) || ' tabelas' from pg_tables where schemaname = 'public'"); $(volume_summary "$DST_VOLUME")"

# ---------------------------------------------------------------------------------------------------------------
log "[2/7] Lendo o banco da produção (somente leitura)..."
DUMP_FILE="$(mktemp "${TMPDIR:-/tmp}/hml-from-prod.XXXXXX")"
chmod 600 "$DUMP_FILE"
trap 'rm -f "$DUMP_FILE"' EXIT

pg_src pg_dump -U "$SRC_USER" -d "$SRC_DB" --no-owner --no-privileges --no-comments >"$DUMP_FILE" \
  || fail "pg_dump da produção falhou."
grep -q "PostgreSQL database dump complete" "$DUMP_FILE" || fail "o dump da produção veio incompleto."
log "  OK: $(du -h "$DUMP_FILE" | cut -f1)."

if [ "$DRY_RUN" = 1 ]; then
  log "Simulação (--dry-run): nada foi gravado. Na execução real, os próximos passos seriam:"
  [ -n "$DST_APP_DIR" ] && log "  [3/7] parar o backend do projeto $DST_PROJECT"
  log "  [4/7] recriar o schema public de $DST_DB (como $DST_USER), carregar o dump e apagar pedidos, log de acesso e links"
  log "  [5/7] esvaziar o volume $DST_VOLUME e copiar $SRC_VOLUME (montado :ro) para ele"
  [ -n "$DST_APP_DIR" ] && log "  [6/7] subir o projeto $DST_PROJECT e rodar as migrations"
  exit 0
fi

if [ "$ASSUME_YES" != 1 ]; then
  echo
  echo "O HML ($DST_DB e $DST_VOLUME) será APAGADO e substituído pelos dados da produção."
  read -r -p "Digite HML para continuar: " answer
  [ "$answer" = "HML" ] || fail "cancelado."
fi

# ---------------------------------------------------------------------------------------------------------------
if [ -n "$DST_APP_DIR" ]; then
  log "[3/7] Parando o backend do HML ($DST_PROJECT)..."
  dc_dst stop backend
else
  log "[3/7] Sem DST_APP_DIR: nenhum contêiner do HML a parar."
fi

log "[4/7] Carregando o banco no HML (uma transação; dados pessoais e links apagados)..."
{
  echo "DROP SCHEMA IF EXISTS public CASCADE;"
  echo "CREATE SCHEMA public;"
  cat "$DUMP_FILE"
  # O dump zera o search_path: nomes com o schema.
  echo "DELETE FROM public.inquiry;"
  echo "DELETE FROM public.access_log;"
  echo "DELETE FROM public.access_link_package;"
  echo "DELETE FROM public.access_link;"
} | pg_dst psql -X -q -v ON_ERROR_STOP=1 --single-transaction -U "$DST_USER" -d "$DST_DB" >/dev/null \
  || fail "a carga no HML falhou; o banco do HML ficou como estava (transação desfeita)."
log "  OK: HML: $(dst_sql "$COUNTS_SQL")."

log "[5/7] Copiando os arquivos para o HML..."
docker run --rm -v "$SRC_VOLUME":/src:ro -v "$DST_VOLUME":/dst "$ALPINE_IMAGE" \
  sh -c 'find /dst -mindepth 1 -delete && cp -a /src/. /dst/' \
  || fail "a cópia dos arquivos falhou (o banco do HML já foi atualizado; rode o script de novo)."
log "  OK: $(volume_summary "$DST_VOLUME")."

if [ -n "$DST_APP_DIR" ]; then
  log "[6/7] Subindo o HML e rodando as migrations..."
  dc_dst up -d
  sleep 10
  dc_dst exec -T backend npm run db:migrate
else
  log "[6/7] Sem DST_APP_DIR: migrations não rodadas aqui."
fi

log "[7/7] Produção depois: $(src_sql "$COUNTS_SQL"); $(volume_summary "$SRC_VOLUME")"
log "Concluído."
