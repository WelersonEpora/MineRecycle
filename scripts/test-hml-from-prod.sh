#!/usr/bin/env bash
# Teste LOCAL do scripts/hml-from-prod.sh. Nunca rodar no servidor (recusa se existir /opt/apps).
#
# Monta no Postgres do C:\Source\infra um cenário que imita a servidor02:
#   - "produção de mentira": banco e usuário mrsync_prod, volume mrsync_prod_file_storage;
#   - "HML de mentira":      banco e usuário mrsync_hml,  volume mrsync_hml_file_storage;
#   - usuários sem superusuário e bancos sem CONNECT para PUBLIC, como lá.
# A origem recebe uma cópia do banco local minerecycle (que não é alterado) mais pedidos, links e log fictícios, e
# arquivos aleatórios no volume. O destino recebe uma tabela e um arquivo "velhos", que precisam sumir.
#
# Confere: as travas param o script sem tocar em nada; a simulação não grava; a execução real deixa a origem
# idêntica (impressão digital do banco e dos arquivos) e o destino igual à origem, sem pedidos, links e log;
# as migrations rodam no destino com o usuário dele. No fim, apaga bancos, usuários e volumes de teste
# (KEEP=1 para mantê-los).
#
# Uso (Git Bash, na raiz do repositório): bash scripts/test-hml-from-prod.sh
set -euo pipefail
export MSYS_NO_PATHCONV=1

[ ! -d /opt/apps ] || { echo "Este teste é só local." >&2; exit 1; }

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SCRIPT="$ROOT_DIR/scripts/hml-from-prod.sh"
PG_CONTAINER="${PG_CONTAINER:-postgres}"
LOCAL_DB="${LOCAL_DB:-minerecycle}"
PASS="mrsync_test"
ALPINE_IMAGE="alpine:3.20"

SRC=mrsync_prod
DST=mrsync_hml
SRC_VOL=mrsync_prod_file_storage
DST_VOL=mrsync_hml_file_storage

FAILS=0
ok() { echo "  OK    $*"; }
ko() { echo "  FALHA $*"; FAILS=$((FAILS + 1)); }
check() { if [ "$2" = "$3" ]; then ok "$1"; else ko "$1 (esperado '$3', veio '$2')"; fi; }

su_sql() { docker exec -i "$PG_CONTAINER" psql -X -q -At -v ON_ERROR_STOP=1 -U postgres -d "${2:-postgres}" -c "$1"; }
as_sql() { docker exec -i -e PGPASSWORD="$PASS" "$PG_CONTAINER" psql -X -q -At -v ON_ERROR_STOP=1 -U "$1" -d "$1" -c "$2"; }

cleanup() {
  for db in $SRC $DST; do
    su_sql "select pg_terminate_backend(pid) from pg_stat_activity where datname = '$db'" >/dev/null 2>&1 || true
    su_sql "drop database if exists $db" >/dev/null
  done
  su_sql "drop role if exists $SRC" >/dev/null
  su_sql "drop role if exists $DST" >/dev/null
  docker volume rm -f "$SRC_VOL" "$DST_VOL" >/dev/null 2>&1 || true
}

# Sem as linhas \restrict/\unrestrict: o pg_dump põe nelas uma chave aleatória a cada execução (desde 2025).
db_fingerprint() {
  docker exec "$PG_CONTAINER" pg_dump -U postgres -d "$1" --no-owner --no-privileges \
    | grep -vE '^\\(un)?restrict ' | md5sum | cut -d' ' -f1
}
vol_fingerprint() {
  docker run --rm -v "$1":/d:ro "$ALPINE_IMAGE" sh -c 'cd /d && find . -type f -exec md5sum {} + | sort | md5sum' | cut -d' ' -f1
}

# Roda o script apontando para o cenário de teste; argumentos extras viram variáveis (ex.: DST_DB=...).
run_script() {
  local args=()
  while [ $# -gt 0 ] && [[ "$1" == *=* ]]; do args+=("$1"); shift; done
  env SRC_APP_DIR= DST_APP_DIR= \
    SRC_DB=$SRC SRC_USER=$SRC SRC_PASSWORD=$PASS SRC_VOLUME=$SRC_VOL \
    DST_DB=$DST DST_USER=$DST DST_PASSWORD=$PASS DST_VOLUME=$DST_VOL \
    "${args[@]}" bash "$SCRIPT" "$@"
}

if [ "${KEEP:-0}" != 1 ]; then trap cleanup EXIT; fi

# ---------------------------------------------------------------------------------------------------------------
echo "== Montando o cenário"
cleanup
docker pull -q "$ALPINE_IMAGE" >/dev/null
for r in $SRC $DST; do
  su_sql "create role $r login password '$PASS' nosuperuser nocreatedb nocreaterole" >/dev/null
  su_sql "create database $r owner $r" >/dev/null
  su_sql "revoke connect on database $r from public" >/dev/null
done

# Origem: cópia do banco local (só leitura dele) + dados fictícios de pedidos, links e log.
docker exec "$PG_CONTAINER" pg_dump -U postgres -d "$LOCAL_DB" --no-owner --no-privileges --no-comments \
  | docker exec -i -e PGPASSWORD="$PASS" "$PG_CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -U $SRC -d $SRC >/dev/null
as_sql $SRC "
  insert into access_link (id, token_hash, label, buyer_email, expires_at, created_at, updated_at)
    values (gen_random_uuid(), md5(random()::text) || md5(random()::text), 'Fictitious buyer', 'buyer@example.com',
            now() + interval '30 days', now(), now());
  insert into access_link_package (access_link_id, package_id)
    select (select id from access_link limit 1), id from package limit 2;
  insert into access_log (access_link_id, action, ip, created_at)
    select id, 'open', '192.0.2.1', now() from access_link;
  insert into inquiry (id, package_name, name, email, phone, created_at, updated_at)
    values (gen_random_uuid(), 'Fictitious package', 'Jane Example', 'jane@example.com', '+00 0000-0000', now(), now()),
           (gen_random_uuid(), 'Fictitious package', 'John Example', null, '+00 1111-1111', now(), now());" >/dev/null

# Destino: algo "velho" que precisa sumir.
as_sql $DST "create table public.hml_old_marker (x int); insert into public.hml_old_marker values (1);" >/dev/null

docker volume create "$SRC_VOL" >/dev/null
docker volume create "$DST_VOL" >/dev/null
# Uma linha só: o docker.exe do Windows trava com argumento de várias linhas.
docker run --rm -v "$SRC_VOL":/d "$ALPINE_IMAGE" sh -c 'mkdir -p /d/files/packages/p1 /d/files/lots/l1 && head -c 300000 /dev/urandom > /d/files/packages/p1/a-web.webp && head -c 50000 /dev/urandom > /d/files/packages/p1/a-thumb.webp && head -c 120000 /dev/urandom > /d/files/lots/l1/b.pdf'
docker run --rm -v "$DST_VOL":/d "$ALPINE_IMAGE" sh -c 'mkdir -p /d/files && echo old > /d/files/stale.txt'

SRC_DB_FP="$(db_fingerprint $SRC)"
SRC_VOL_FP="$(vol_fingerprint $SRC_VOL)"
SRC_LOTS="$(as_sql $SRC "select count(*) from lot")"
echo "  origem: $SRC_LOTS lotes, $(as_sql $SRC "select count(*) from inquiry") pedidos, $(as_sql $SRC "select count(*) from access_link") links"

assert_source_untouched() {
  check "$1: banco da origem intacto" "$(db_fingerprint $SRC)" "$SRC_DB_FP"
  check "$1: arquivos da origem intactos" "$(vol_fingerprint $SRC_VOL)" "$SRC_VOL_FP"
}
assert_destination_untouched() {
  check "$1: destino não foi tocado (tabela velha)" "$(as_sql $DST "select count(*) from public.hml_old_marker")" "1"
  check "$1: destino não foi tocado (arquivo velho)" \
    "$(docker run --rm -v "$DST_VOL":/d:ro "$ALPINE_IMAGE" sh -c 'test -f /d/files/stale.txt && echo sim || echo nao')" "sim"
}
expect_fail() {
  local name="$1"; shift
  if run_script "$@" --yes >/dev/null 2>&1; then ko "$name: o script deveria ter parado"; else ok "$name: o script parou"; fi
}

# ---------------------------------------------------------------------------------------------------------------
echo "== Travas"
expect_fail "origem e destino iguais" DST_DB=$SRC DST_USER=$SRC DST_VOLUME=$SRC_VOL
expect_fail "destino sem 'hml' no nome" DST_DB=$SRC
expect_fail "origem e destino invertidos" SRC_DB=$DST SRC_USER=$DST SRC_VOLUME=$DST_VOL DST_DB=$SRC DST_USER=$SRC DST_VOLUME=$SRC_VOL
expect_fail "volume de destino inexistente" DST_VOLUME=mrsync_hml_nao_existe

su_sql "grant connect on database $SRC to $DST" >/dev/null
expect_fail "usuário do HML com acesso ao banco da produção"
su_sql "revoke connect on database $SRC from $DST" >/dev/null

su_sql "alter role $DST superuser" >/dev/null
expect_fail "usuário do HML superusuário"
su_sql "alter role $DST nosuperuser" >/dev/null

assert_source_untouched "depois das travas"
assert_destination_untouched "depois das travas"

# ---------------------------------------------------------------------------------------------------------------
echo "== Simulação (--dry-run)"
if run_script --dry-run >/dev/null 2>&1; then ok "simulação terminou"; else ko "simulação falhou"; fi
assert_source_untouched "depois da simulação"
assert_destination_untouched "depois da simulação"

# ---------------------------------------------------------------------------------------------------------------
echo "== Execução real"
if run_script --yes; then ok "script terminou"; else ko "script falhou"; fi
assert_source_untouched "depois da execução"

for t in lot package package_lot attachment app_user setting; do
  check "destino com o mesmo nº de linhas em $t" "$(as_sql $DST "select count(*) from public.$t")" "$(as_sql $SRC "select count(*) from public.$t")"
done
for t in inquiry access_log access_link_package access_link; do
  check "destino sem $t" "$(as_sql $DST "select count(*) from public.$t")" "0"
done
check "origem continua com seus pedidos" "$(as_sql $SRC "select count(*) from inquiry")" "2"
check "tabela velha do destino sumiu" "$(as_sql $DST "select count(*) from pg_tables where tablename = 'hml_old_marker'")" "0"
check "arquivos do destino iguais aos da origem" "$(vol_fingerprint $DST_VOL)" "$SRC_VOL_FP"
check "dono das tabelas do destino" "$(as_sql $DST "select string_agg(distinct tableowner, ',') from pg_tables where schemaname = 'public'")" "$DST"

echo "== Migrations no destino (usuário do HML)"
if (cd "$ROOT_DIR/backend" && POSTGRES_HOST=localhost POSTGRES_PORT=5432 POSTGRES_DATABASE=$DST POSTGRES_USER=$DST \
      POSTGRES_PASSWORD=$PASS npm run --silent db:migrate >/dev/null 2>&1); then
  ok "db:migrate rodou no destino"
else
  ko "db:migrate falhou no destino"
fi

echo "== Segunda execução (o HML já preenchido é substituído de novo)"
if run_script --yes >/dev/null 2>&1; then ok "script terminou"; else ko "script falhou"; fi
assert_source_untouched "depois da segunda execução"
check "lotes no destino" "$(as_sql $DST "select count(*) from public.lot")" "$SRC_LOTS"

echo
if [ "$FAILS" = 0 ]; then echo "TUDO CERTO"; else echo "$FAILS FALHA(S)"; exit 1; fi
