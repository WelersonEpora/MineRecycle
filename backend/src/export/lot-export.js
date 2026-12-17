"use strict";

const XLSX = require("xlsx");
const { compareLotNumbers } = require("../domain/auto-packages");
const { sheetValueOf, LOT_EDIT_FIELDS } = require("../domain/lot-edit");

// Exportação dos lotes para planilha (decisão de 2026-11-19). Regra pura: recebe os lotes e devolve o .xlsx.
//
// Uma aba só, "Matriz de lotes", no formato da importação: as colunas que o importador lê (8 obrigatórias, Storage e Priority), com os nomes da planilha
// do cliente, e depois colunas só informativas (o importador ignora o que não reconhece). Por isso o arquivo pode ser
// editado e importado de volta. Cuidados para a volta não estragar dados:
// - STATUS sai como a planilha disse (sheet_status), nunca a situação no sistema: um lote vendido por um pacote sairia
//   "Sold" e, reimportado, ficaria vendido pela planilha, o que não tem volta. O ajuste manual (2026-11-24) aparece só
//   na coluna informativa "Ajuste manual", para a equipe levar à planilha.
// - Campos editados pelo vendedor (ESP-06, 2026-12-04): como o Storage, as colunas da importação levam o que a
//   planilha disse, e a edição vai na coluna informativa "Dados editados" (senão a volta tiraria a edição da regra).
// - Sempre todos os lotes, sem filtro, e só os não retirados: lote fora do arquivo vira retirado na importação.
// - Lotes criados no sistema (ESP-13, 2026-12-11): saem com a coluna informativa "Criado no sistema". A importação os
//   ignora (pelo nº, não pela coluna), então STATUS e Storage saem com o que vale no sistema (não há planilha).
// Nunca há coluna de preço ou valor (o modelo não tem).

const SHEET_NAME = "Matriz de lotes";

// Mesmos nomes da planilha do cliente (reconhecidos por LOT_COLUMNS em import/lot-sheet.js).
const IMPORT_COLUMNS = [
  { header: "Lot Number", value: (l) => l.lotNumber },
  { header: "Site Name", value: (l) => sheetValueOf(l, "siteName") },
  { header: "Title / Equipment Description", value: (l) => sheetValueOf(l, "title") },
  { header: "Master Supplier", value: (l) => sheetValueOf(l, "masterSupplier") },
  { header: "Equipamento ou sistema vinculado", value: (l) => sheetValueOf(l, "linkedSystem") },
  { header: "Família comercial", value: (l) => sheetValueOf(l, "commercialFamily") },
  { header: "Subfamília", value: (l) => sheetValueOf(l, "subfamily") },
  { header: "STATUS", value: (l) => SHEET_STATUS_TEXT[isSystem(l) ? l.status : l.sheetStatus] ?? "" },
  // Coluna opcional da importação (2026-11-30). Sai sempre e, como o STATUS, com o que a planilha disse: a edição do
  // vendedor vai na coluna informativa "Storage editado" (senão a volta tiraria a edição da regra de reimportação).
  { header: "Storage", value: (l) => (isSystem(l) ? l.storage : l.sheetStorage) },
  // Coluna opcional da importação (2026-12-17), com a mesma regra do Storage: o valor da planilha aqui e a edição na
  // coluna informativa "Prioridade editada".
  { header: "Priority", value: (l) => (isSystem(l) ? l.priority : l.sheetPriority) }
];

function isSystem(lot) {
  return lot.source === "system";
}

// Texto que a importação reconhece (domain/lot-status.js). Disponível sai vazio, como na planilha do cliente.
const SHEET_STATUS_TEXT = { available: "", sold: "Sold", unavailable: "Collected by court officer" };

// Colunas informativas, no idioma da tela. Os nomes não podem coincidir com os da importação.
const LABELS = {
  en: {
    systemStatus: "System status",
    createdInSystem: "Created in the system",
    yes: "Yes",
    manualStatus: "Manual adjustment",
    storageEdited: "Edited storage",
    priorityEdited: "Edited priority",
    dataEdited: "Edited data",
    fields: { title: "Description", masterSupplier: "Supplier", siteName: "Site", linkedSystem: "Linked system", commercialFamily: "Commercial family", subfamily: "Subfamily" },
    empty: "(empty)",
    packages: "Packages",
    sellerDescription: "Seller description",
    files: "Files",
    status: { available: "Available", sold: "Sold", unavailable: "Off sale" }
  },
  pt: {
    systemStatus: "Situação no sistema",
    createdInSystem: "Criado no sistema",
    yes: "Sim",
    manualStatus: "Ajuste manual",
    storageEdited: "Storage editado",
    priorityEdited: "Prioridade editada",
    dataEdited: "Dados editados",
    fields: { title: "Descrição", masterSupplier: "Fornecedor", siteName: "Site", linkedSystem: "Sistema vinculado", commercialFamily: "Família comercial", subfamily: "Subfamília" },
    empty: "(vazio)",
    packages: "Pacotes",
    sellerDescription: "Descrição do vendedor",
    files: "Arquivos",
    status: { available: "Disponível", sold: "Vendido", unavailable: "Fora da venda" }
  }
};

// lots = [{ source, lotNumber, siteName, title, masterSupplier, linkedSystem, commercialFamily, subfamily, sheetStatus, storage, sheetStorage,
//           storageEditedAt, priority, sheetPriority, priorityEditedAt, status, manualStatus, description, packages: [{ number, name }], attachmentCount }]
function buildLotWorkbook(lots, { lang = "en" } = {}) {
  const t = LABELS[lang] || LABELS.en;
  const header = [...IMPORT_COLUMNS.map((c) => c.header), t.systemStatus, t.createdInSystem, t.manualStatus, t.storageEdited, t.priorityEdited, t.dataEdited, t.packages, t.sellerDescription, t.files];
  const sorted = [...lots].sort((a, b) => compareLotNumbers(a.lotNumber, b.lotNumber));
  const rows = sorted.map((l) => [
    ...IMPORT_COLUMNS.map((c) => c.value(l) ?? ""),
    t.status[l.status] ?? l.status,
    isSystem(l) ? t.yes : "",
    l.manualStatus && !isSystem(l) ? (t.status[l.manualStatus] ?? l.manualStatus) : "",
    l.storageEditedAt ? (l.storage ?? t.empty) : "",
    l.priorityEditedAt ? (l.priority ?? t.empty) : "",
    editedData(l, t),
    (l.packages || []).map((p) => `#${p.number} ${p.name}`).join("; "),
    l.description ?? "",
    l.attachmentCount || 0
  ]);
  const sheet = XLSX.utils.aoa_to_sheet([header, ...rows]);
  // Nº do lote sempre como texto (não vira número nem perde zero à esquerda).
  for (let r = 1; r <= rows.length; r += 1) {
    const cell = sheet[XLSX.utils.encode_cell({ r, c: 0 })];
    if (cell) cell.t = "s";
  }
  sheet["!cols"] = [14, 18, 60, 28, 32, 28, 28, 26, 12, 10, 16, 16, 16, 16, 16, 40, 40, 40, 8].map((wch) => ({ wch }));
  sheet["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: header.length - 1 } }) };
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, SHEET_NAME);
  return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
}

// "Família comercial: Motors; Site: (vazio)": os campos editados, com o valor que vale no sistema.
function editedData(lot, t) {
  const saved = lot.sheetValues || {};
  return LOT_EDIT_FIELDS.filter((f) => Object.hasOwn(saved, f))
    .map((f) => `${t.fields[f]}: ${lot[f] ?? t.empty}`)
    .join("; ");
}

// "MineRecycle - Lotes - 2026-11-19.xlsx" (data no fuso do Brasil).
function lotExportFileName(now = new Date(), lang = "en") {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
  return `MineRecycle - ${lang === "pt" ? "Lotes" : "Lots"} - ${date}.xlsx`;
}

module.exports = { buildLotWorkbook, lotExportFileName, SHEET_NAME, IMPORT_COLUMNS };
