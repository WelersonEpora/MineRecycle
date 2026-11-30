# Carga de dados: a planilha de lotes

Referência para carregar e atualizar os lotes do MineRecycle. Desde 2026-11-19 a fonte é a aba **"Matriz de lotes"**
da planilha de inventário da Horizonte. O STOR deixou de ser a fonte: o levantamento antigo (pastas, planilhas por
pacote, códigos de documento) está no histórico do git, na versão deste arquivo anterior a 2026-11-19.

> **Confidencialidade.** A planilha real fica só na máquina local, em `_sample-data/` (no `.gitignore` e nos
> `.dockerignore`), e nunca vai para commit, imagem Docker ou log. No servidor, ela entra só pela tela de importação.
> Este documento não traz números de lote, nomes de fornecedor, preços nem valores; mantenha assim. Testes e exemplos
> usam dados fictícios.

## O que é lido

Só 8 colunas da aba, achadas pelo nome do cabeçalho (em qualquer uma das 30 primeiras linhas, em qualquer ordem;
nomes comparados sem acento, maiúsculas ou pontuação). Todas são obrigatórias: coluna faltando impede a importação.

| Coluna na planilha | Campo | Observação |
|---|---|---|
| Lot Number | `lot_number` | Chave do lote. Não pode faltar nem se repetir. |
| Site Name | `site_name` | Mostrado como está na planilha, também ao comprador. |
| Title / Equipment Description | `title` | Obrigatório em cada linha. |
| Master Supplier | `master_supplier` | Opcional. |
| Equipamento ou sistema vinculado (AA) | `linked_system` | Cada valor vira um pacote automático. |
| Família comercial (AB) | `commercial_family` | Cada valor vira um pacote automático. |
| Subfamília (AC) | `subfamily` | Cada valor vira um pacote automático. |
| STATUS | `sheet_status` | Vazio/"Available": disponível. "Sold": vendido. "Collected by court officer": fora da venda. Outro valor impede a importação. |

Todas as outras colunas são ignoradas. **As colunas de preço e valor (N, O, X) nunca são lidas.** País também não é
usado. Sinônimos aceitos: `LOT_COLUMNS` em `backend/src/import/lot-sheet.js`.

## Como carregar

- **No servidor:** área do vendedor → Lotes → Importar lotes. A prévia mostra o que muda; nada é gravado antes de
  confirmar.
- **No local:** `cd backend && npm run import:lots -- "../_sample-data/<planilha>.xlsm"`. Usa o mesmo plano da tela,
  imprime só contagens e recusa rodar com `NODE_ENV=production`.

## O que a importação faz

1. **Lotes:** cria os novos, atualiza os alterados e marca como **retirado** (`withdrawn_at`) o lote que saiu da
   planilha. Retirado nunca é apagado (guarda anexos e histórico), some do lado público e volta se reaparecer.
2. **Situação:** "Sold" marca o lote como vendido (`sold_by_sheet`), e a planilha nunca desfaz isso. Se o sistema tem
   um lote vendido (por um pacote) que a planilha não tem, a prévia avisa e ele continua vendido.
3. **Pacotes automáticos:** um por valor **novo** de AA, AB e AC, criado como **rascunho**, com o valor como nome, o
   próximo ID e os lotes desse valor em ordem natural do nº. Depois de criado, o pacote é do vendedor, como um manual
   (decisão de 2026-11-26): a reimportação não acrescenta nem tira lotes dele. Lote novo da planilha só entra num
   pacote existente se o vendedor incluir; lote que sai da planilha fica retirado, mas continua no pacote. Automático
   excluído volta na próxima importação se o valor ainda estiver na planilha.
4. **Nunca mexe** na descrição do vendedor, nos anexos, nos pacotes que já existem (lotes, nome e situação).

O commit refaz o plano sob um lock e só grava se o arquivo, a aba e o banco forem os mesmos da prévia
(`IMPORT_STALE`), numa transação só.

## Exportar

Lotes → Exportar lotes gera uma planilha com todos os lotes não retirados, no mesmo formato (aba "Matriz de lotes", as
8 colunas e, depois, colunas informativas que o importador ignora). STATUS sai como a planilha disse, não como o
sistema: assim o arquivo pode ser importado de volta sem marcar como "vendido pela planilha" o que foi vendido por um
pacote. A planilha do cliente continua sendo a fonte; a exportação serve para consultar e repassar o estado do sistema.

## Arquivos órfãos

A limpeza de 2026-11-19 apagou os registros de anexos, não os arquivos. `npm run files:orphans`
mostra os arquivos sem registro (com margem de 1 hora, e de 24 horas para prévias de importação); `-- --delete`
apaga. No servidor: `docker compose exec backend node scripts/files-orphans.js` (rodado em 2026-11-19).
