"use strict";

const { createHash } = require("node:crypto");
const { parseSheetStatus, lotStatus, reimportStatus } = require("../domain/lot-status");
const { reimportStorage } = require("../domain/lot-warehousing");
const { parsePriority, reimportPriority } = require("../domain/lot-priority");
const { reimportLotFields, sameSheetValues, LOT_FIELD_MAX } = require("../domain/lot-edit");
const { planAutoPackages, cleanGroupValue, compareLotNumbers } = require("../domain/auto-packages");

// Plano da importação de lotes (decisão de 2026-11-19). Regra pura: recebe as linhas lidas (lot-sheet.js) e o estado
// do banco, e diz o que vai mudar. Nada é gravado antes de o vendedor confirmar a prévia; o commit refaz o plano e só
// grava se a impressão digital for a mesma.
//
// - Chave: nº do lote. Lote novo é criado; existente é atualizado nos campos da planilha (a descrição do vendedor
//   não muda); lote que sumiu da planilha é marcado como retirado (nunca apagado: pode ter fotos, pedidos ou estar em
//   pacote manual); retirado que volta é restaurado.
// - Situação: "Sold" marca o lote como vendido pela planilha, e isso a importação nunca desfaz. O ajuste manual da
//   situação (2026-11-24) fica enquanto o STATUS do lote não mudar na planilha; mudou, a planilha volta a mandar
//   (reimportStatus em domain/lot-status.js).
// - Pacotes automáticos: só são criados para valores novos; os que já existem são do vendedor e não mudam
//   (auto-packages.js, revisto em 2026-11-26).
// - Colunas opcionais ("Storage", 2026-11-30, e "Priority", 2026-12-17): se a planilha não tem a coluna, o campo não é
//   comparado nem gravado e o valor de cada lote fica como está. Com a coluna, célula vazia limpa o valor daquele lote.
//   A edição do vendedor fica enquanto a planilha disser o mesmo daquele lote (reimportStorage em
//   domain/lot-warehousing.js, reimportPriority em domain/lot-priority.js). Prioridade que não é inteiro de 1 a 99
//   impede a importação (LOT_PRIORITY_INVALID, com a linha).
// - Campos editados pelo vendedor (ESP-06, 2026-12-04): a edição de cada campo fica enquanto a planilha disser o mesmo
//   daquele campo do lote (reimportLotFields em domain/lot-edit.js). Os pacotes automáticos novos se formam pelo que a
//   planilha diz, não pela edição.
// - Lotes criados no sistema (ESP-13, 2026-12-11): a planilha nunca mexe neles. Linha cujo nº é de um lote criado no
//   sistema é ignorada e listada em `ignored` (a prévia avisa, sem impedir o resto); o lote nunca vira retirado e não
//   entra na formação dos pacotes automáticos.

const LIMITS = { lotNumber: 40, ...LOT_FIELD_MAX, storage: 60 };
const SHEET_FIELDS = ["siteName", "title", "masterSupplier", "linkedSystem", "commercialFamily", "subfamily"];
const OPTIONAL_FIELDS = ["storage", "priority"];
// Campos comparados para dizer se o lote mudou (mais os opcionais que a planilha trouxer).
const COMPARED_FIELDS = [...SHEET_FIELDS, "sheetStatus", "status", "manualStatus"];
// Estado do banco na impressão digital.
const STATE_FIELDS = [...COMPARED_FIELDS, ...OPTIONAL_FIELDS, "sheetStorage", "sheetPriority", "sheetValues", "source"];

function cleanText(value) {
  return cleanGroupValue(value);
}

// Uma linha da planilha -> { lotNumber, data, errors }. `optional`: campos opcionais cuja coluna está na planilha.
function readRow({ rowNumber, values }, optional) {
  const errors = [];
  const data = {};
  const lotNumber = cleanText(values.lotNumber);
  if (!lotNumber) errors.push({ code: "LOT_NUMBER_EMPTY", row: rowNumber, field: "lotNumber" });
  for (const field of [...SHEET_FIELDS, ...optional]) data[field] = cleanText(values[field]);
  if (optional.includes("priority")) {
    const parsed = parsePriority(data.priority);
    if (parsed.error) errors.push({ code: "LOT_PRIORITY_INVALID", row: rowNumber, field: "priority", value: String(data.priority).slice(0, 60) });
    data.priority = parsed.value ?? null;
  }
  if (!data.title) errors.push({ code: "LOT_TITLE_EMPTY", row: rowNumber, field: "title" });
  for (const [field, max] of Object.entries(LIMITS)) {
    const value = field === "lotNumber" ? lotNumber : data[field];
    if (value && value.length > max) errors.push({ code: "LOT_VALUE_TOO_LONG", row: rowNumber, field, max });
  }
  const sheetStatus = parseSheetStatus(values.status);
  if (sheetStatus === null) errors.push({ code: "LOT_STATUS_UNKNOWN", row: rowNumber, field: "status", value: String(values.status).slice(0, 60) });
  data.sheetStatus = sheetStatus ?? "available";
  return { lotNumber, data, errors };
}

// sheet = readLotSheet(); existingLots = [{ id, lotNumber, ...SHEET_FIELDS, sheetStatus, soldBySheet, status,
// manualStatus, withdrawnAt, saleCount }]; autoPackages = [{ id, source, sourceValue }].
function buildLotImportPlan({ sheet, existingLots, autoPackages, fileHash = "" }) {
  const errors = [];
  if (sheet.headerRow === null) errors.push({ code: "LOT_SHEET_NO_HEADER" });
  else if (sheet.missing.length) errors.push({ code: "LOT_SHEET_MISSING_COLUMNS", fields: sheet.missing });
  if (sheet.truncated) errors.push({ code: "LOT_SHEET_TOO_MANY_ROWS" });
  if (sheet.headerRow !== null && sheet.rows.length === 0) errors.push({ code: "LOT_SHEET_EMPTY" });
  const optional = OPTIONAL_FIELDS.filter((field) => sheet.columns?.[field] !== undefined);
  const withStorage = optional.includes("storage");
  const withPriority = optional.includes("priority");
  const compared = [...COMPARED_FIELDS, ...(withStorage ? ["storage", "sheetStorage"] : []), ...(withPriority ? ["priority", "sheetPriority"] : [])];

  // Linhas lidas, sem repetição de nº do lote (a repetição impede a importação; vale a primeira para a prévia).
  const incoming = new Map();
  const firstRow = new Map();
  for (const row of sheet.rows) {
    const read = readRow(row, optional);
    errors.push(...read.errors);
    if (!read.lotNumber) continue;
    if (incoming.has(read.lotNumber)) {
      errors.push({ code: "LOT_NUMBER_DUPLICATE", row: row.rowNumber, field: "lotNumber", value: read.lotNumber, firstRow: firstRow.get(read.lotNumber) });
      continue;
    }
    incoming.set(read.lotNumber, read.data);
    firstRow.set(read.lotNumber, row.rowNumber);
  }

  // Lotes criados no sistema: fora do plano (a planilha não os cria, atualiza nem retira).
  const isSystem = (l) => l.source === "system";
  const systemNumbers = new Set(existingLots.filter(isSystem).map((l) => l.lotNumber));
  const ignored = [];
  for (const lotNumber of [...incoming.keys()]) {
    if (!systemNumbers.has(lotNumber)) continue;
    ignored.push({ lotNumber, row: firstRow.get(lotNumber) });
    incoming.delete(lotNumber);
  }
  const sheetLots = existingLots.filter((l) => !isSystem(l));
  const existingByNumber = new Map(sheetLots.map((l) => [l.lotNumber, l]));
  const create = [];
  const update = [];
  const restore = [];
  const withdraw = [];
  const statusChanges = [];
  const disagreements = [];
  const manualCleared = [];
  const storageCleared = [];
  const priorityCleared = [];
  const fieldsCleared = [];
  let unchanged = 0;

  for (const [lotNumber, sheetData] of incoming) {
    const current = existingByNumber.get(lotNumber);
    const { manualStatus, manualCleared: cleared, soldBySheet } = reimportStatus(current, sheetData.sheetStatus);
    const status = lotStatus({ soldBySheet, saleCount: current?.saleCount ?? 0, sheetStatus: sheetData.sheetStatus, manualStatus });
    const fields = reimportLotFields(current, sheetData);
    const data = { ...sheetData, ...fields.values, sheetValues: fields.sheetValues, soldBySheet, status, manualStatus };
    if (current?.dataEditedAt && Object.keys(fields.sheetValues).length === 0) Object.assign(data, { dataEditedBy: null, dataEditedAt: null });
    for (const c of fields.cleared) fieldsCleared.push({ lotNumber, ...c });
    if (cleared) {
      Object.assign(data, { manualStatusNote: null, manualStatusBy: null, manualStatusAt: null });
      manualCleared.push({ lotNumber, manualStatus: current.manualStatus, sheetStatus: sheetData.sheetStatus });
    }
    if (withStorage) {
      const s = reimportStorage(current, sheetData.storage);
      Object.assign(data, { storage: s.storage, sheetStorage: s.sheetStorage });
      if (s.editCleared) {
        Object.assign(data, { storageEditedBy: null, storageEditedAt: null });
        // Só avisa quando o valor muda de fato (a planilha pode ter passado a dizer o mesmo que a edição).
        if ((current.storage ?? null) !== s.storage) storageCleared.push({ lotNumber, storage: current.storage ?? null, sheetStorage: s.sheetStorage });
      }
    }
    if (withPriority) {
      const p = reimportPriority(current, sheetData.priority);
      Object.assign(data, { priority: p.priority, sheetPriority: p.sheetPriority });
      if (p.editCleared) {
        Object.assign(data, { priorityEditedBy: null, priorityEditedAt: null });
        if ((current.priority ?? null) !== p.priority) priorityCleared.push({ lotNumber, priority: current.priority ?? null, sheetPriority: p.sheetPriority });
      }
    }
    if (!current) {
      create.push({ lotNumber, row: firstRow.get(lotNumber), data });
      if (status !== "available") statusChanges.push({ lotNumber, from: null, to: status });
      continue;
    }
    const changes = {};
    for (const field of compared) {
      if ((current[field] ?? null) !== (data[field] ?? null)) changes[field] = { from: current[field] ?? null, to: data[field] ?? null };
    }
    // Marcação das edições: muda quando a planilha substitui uma edição ou passa a dizer o mesmo que ela. Grava, mas
    // não entra em `changes` (a prévia mostra as edições substituídas em fieldsCleared).
    const marksChanged = !sameSheetValues(current.sheetValues, data.sheetValues);
    if (changes.status) statusChanges.push({ lotNumber, from: changes.status.from, to: changes.status.to });
    // O sistema diz vendido (por pacote) e a planilha não: avisa, para a equipe atualizar a planilha.
    if (status === "sold" && !soldBySheet) disagreements.push({ lotNumber, sheetStatus: sheetData.sheetStatus });
    if (current.withdrawnAt) restore.push({ id: current.id, lotNumber });
    if (current.withdrawnAt || marksChanged || Object.keys(changes).length) update.push({ id: current.id, lotNumber, changes, data, restored: Boolean(current.withdrawnAt) });
    else unchanged += 1;
  }
  for (const lot of sheetLots) {
    if (incoming.has(lot.lotNumber)) continue;
    if (lot.withdrawnAt) unchanged += 1;
    else withdraw.push({ id: lot.id, lotNumber: lot.lotNumber });
  }

  // Lotes como ficam depois da importação, para formar os pacotes automáticos novos (pelo que a planilha diz).
  const resulting = [
    ...[...incoming].map(([lotNumber, d]) => ({ lotNumber, ...d, withdrawn: false })),
    ...sheetLots.filter((l) => !incoming.has(l.lotNumber)).map((l) => ({ ...l, withdrawn: true }))
  ];
  const packages = planAutoPackages(resulting, autoPackages);

  const byNumber = (a, b) => compareLotNumbers(a.lotNumber, b.lotNumber);
  for (const list of [create, update, restore, withdraw, statusChanges, disagreements, manualCleared, storageCleared, priorityCleared, fieldsCleared, ignored]) list.sort(byNumber);

  // Impressão digital: o arquivo e o estado do banco usados no plano. Mudou qualquer um, a prévia está velha.
  const fingerprint = createHash("sha256")
    .update(JSON.stringify({ fileHash, sheet: sheet.rows, existingLots: existingLots.map(stateOf).sort(byNumber), autoPackages: autoPackages.map(packageStateOf).sort((a, b) => a.id.localeCompare(b.id)) }))
    .digest("hex");

  return {
    errors,
    lots: { create, update, restore, withdraw, unchanged },
    statusChanges,
    disagreements,
    manualCleared,
    storageCleared,
    priorityCleared,
    fieldsCleared,
    ignored,
    packages,
    summary: {
      rows: sheet.rows.length,
      created: create.length,
      updated: update.length,
      restored: restore.length,
      withdrawn: withdraw.length,
      unchanged,
      ignored: ignored.length,
      packagesCreated: packages.create.length
    },
    fingerprint
  };
}

function stateOf(lot) {
  const out = { id: lot.id, lotNumber: lot.lotNumber, soldBySheet: Boolean(lot.soldBySheet), withdrawn: Boolean(lot.withdrawnAt), saleCount: lot.saleCount ?? 0 };
  for (const field of STATE_FIELDS) out[field] = lot[field] ?? null;
  out.sheetValues = JSON.stringify(Object.entries(lot.sheetValues || {}).sort(([a], [b]) => a.localeCompare(b)));
  return out;
}

function packageStateOf(pkg) {
  return { id: pkg.id, source: pkg.source, sourceValue: pkg.sourceValue };
}

module.exports = { buildLotImportPlan, LIMITS };
