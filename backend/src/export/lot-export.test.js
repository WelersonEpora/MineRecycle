"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const XLSX = require("xlsx");
const { buildLotWorkbook, lotExportFileName } = require("./lot-export");
const { readWorkbook, defaultLotSheet, readLotSheet } = require("../import/lot-sheet");
const { buildLotImportPlan } = require("../import/lot-plan");

// Lotes fictícios como o banco os tem.
const LOTS = [
  {
    id: "a",
    lotNumber: "010",
    siteName: "Site A",
    title: "Fictitious pump",
    masterSupplier: "Acme",
    linkedSystem: "Water",
    commercialFamily: "Pumps",
    subfamily: null,
    storage: "Stock",
    sheetStorage: "Stock",
    priority: 3,
    sheetPriority: 3,
    sheetStatus: "available",
    soldBySheet: false,
    status: "sold",
    saleCount: 1,
    description: "Checked on site",
    packages: [{ number: 3, name: "Water" }, { number: 9, name: "Pump set" }],
    attachmentCount: 2
  },
  {
    id: "b",
    lotNumber: "2",
    siteName: "Site B",
    title: "Fictitious crane",
    masterSupplier: null,
    linkedSystem: null,
    commercialFamily: "Cranes",
    subfamily: "Overhead",
    // Storage editado pelo vendedor (2026-11-30): a planilha diz Stock, o sistema Erect.
    storage: "Erect",
    sheetStorage: "Stock",
    storageEditedAt: new Date("2026-11-30T12:00:00Z"),
    // Prioridade editada (2026-12-17): a planilha diz 3, o sistema 1.
    priority: 1,
    sheetPriority: 3,
    priorityEditedAt: new Date("2026-12-17T12:00:00Z"),
    sheetStatus: "sold",
    soldBySheet: true,
    // Vendido pela planilha, mas ajustado à mão para disponível (2026-11-24).
    status: "available",
    manualStatus: "available",
    saleCount: 0,
    description: null,
    packages: [],
    attachmentCount: 0
  },
  {
    id: "c",
    lotNumber: "3",
    title: "Fictitious truck",
    masterSupplier: "Beta",
    linkedSystem: "Fleet",
    // Campos editados pelo vendedor (ESP-06): a planilha diz Site B e família vazia.
    siteName: "Site C",
    commercialFamily: "Trucks",
    sheetValues: { siteName: "Site B", commercialFamily: null },
    dataEditedAt: new Date("2026-12-04T12:00:00Z"),
    subfamily: null,
    sheetStatus: "unavailable",
    soldBySheet: false,
    status: "unavailable",
    saleCount: 0,
    description: null,
    packages: [],
    attachmentCount: 0
  },
  {
    // Lote criado no sistema (ESP-13): situação sempre no ajuste manual, sem planilha.
    id: "d",
    lotNumber: "10000",
    source: "system",
    siteName: null,
    title: "Fictitious generator",
    masterSupplier: null,
    linkedSystem: "Power",
    commercialFamily: null,
    subfamily: null,
    storage: "Erect",
    sheetStorage: null,
    priority: 2,
    sheetPriority: null,
    sheetStatus: "available",
    soldBySheet: false,
    status: "unavailable",
    manualStatus: "unavailable",
    saleCount: 0,
    description: null,
    packages: [],
    attachmentCount: 0
  }
];

const rowsOf = (buffer) => {
  const wb = XLSX.read(buffer, { type: "buffer" });
  return { names: wb.SheetNames, rows: XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "" }) };
};

test("one sheet in the import format, natural lot order, extra columns after", () => {
  const { names, rows } = rowsOf(buildLotWorkbook(LOTS, { lang: "pt" }));
  assert.deepEqual(names, ["Matriz de lotes"]);
  assert.deepEqual(rows[0], [
    "Lot Number",
    "Site Name",
    "Title / Equipment Description",
    "Master Supplier",
    "Equipamento ou sistema vinculado",
    "Família comercial",
    "Subfamília",
    "STATUS",
    "Storage",
    "Priority",
    "Situação no sistema",
    "Criado no sistema",
    "Ajuste manual",
    "Storage editado",
    "Prioridade editada",
    "Dados editados",
    "Pacotes",
    "Descrição do vendedor",
    "Arquivos"
  ]);
  assert.deepEqual(rows.slice(1).map((r) => r[0]), ["2", "3", "010", "10000"]);
  const pump = rows[3];
  // Vendido por pacote: STATUS fica como a planilha disse; a situação do sistema vai na coluna extra.
  assert.equal(pump[7], "");
  assert.equal(pump[8], "Stock");
  assert.equal(pump[9], 3);
  assert.equal(pump[10], "Vendido");
  assert.equal(pump[11], "");
  assert.equal(pump[12], "");
  assert.equal(pump[13], "");
  assert.equal(pump[14], "");
  assert.equal(pump[15], "");
  assert.equal(pump[16], "#3 Water; #9 Pump set");
  assert.equal(pump[17], "Checked on site");
  // Ajuste manual: STATUS continua o da planilha; o ajuste aparece só na coluna informativa.
  assert.equal(rows[1][7], "Sold");
  // Storage editado: a coluna da importação leva o da planilha; a edição vai na coluna informativa.
  assert.equal(rows[1][8], "Stock");
  assert.equal(rows[1][13], "Erect");
  // Prioridade editada: igual ao Storage.
  assert.equal(rows[1][9], 3);
  assert.equal(rows[1][14], 1);
  assert.equal(rows[1][10], "Disponível");
  assert.equal(rows[1][12], "Disponível");
  assert.equal(rows[2][7], "Collected by court officer");
  assert.equal(rows[2][8], "");
  assert.equal(rows[2][9], "");
  // Campos editados: as colunas da importação levam o da planilha; a edição vai em "Dados editados".
  assert.equal(rows[2][1], "Site B");
  assert.equal(rows[2][5], "");
  assert.equal(rows[2][15], "Site: Site C; Família comercial: Trucks");
  // Criado no sistema (ESP-13): marcado, e STATUS/Storage com o que vale no sistema (não há planilha).
  const created = rows[4];
  assert.equal(created[7], "Collected by court officer");
  assert.equal(created[8], "Erect");
  assert.equal(created[9], 2);
  assert.equal(created[11], "Sim");
  assert.equal(created[12], "");
  assert.ok(!rows[0].some((h) => /price|preço|valor|value/i.test(h)));
});

test("importing the export back changes nothing", () => {
  const workbook = readWorkbook(buildLotWorkbook(LOTS, { lang: "en" }));
  const sheet = readLotSheet(workbook, defaultLotSheet(workbook.SheetNames));
  assert.deepEqual(sheet.missing, []);
  // A coluna opcional Storage volta junto (e é comparada: o valor gravado bate com o do arquivo).
  assert.notEqual(sheet.columns.storage, undefined);
  assert.notEqual(sheet.columns.priority, undefined);
  const autoPackages = [
    { id: "p1", source: "linked_system", sourceValue: "Water" },
    { id: "p2", source: "linked_system", sourceValue: "Fleet" },
    { id: "p3", source: "family", sourceValue: "Pumps" },
    { id: "p4", source: "family", sourceValue: "Cranes" },
    { id: "p5", source: "subfamily", sourceValue: "Overhead" }
  ];
  const plan = buildLotImportPlan({ sheet, existingLots: LOTS, autoPackages, fileHash: "x" });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.summary.created, 0);
  assert.equal(plan.summary.updated, 0);
  assert.equal(plan.summary.withdrawn, 0);
  assert.equal(plan.summary.packagesCreated, 0);
  // As edições dos campos continuam valendo depois da volta.
  assert.deepEqual(plan.fieldsCleared, []);
  assert.deepEqual(plan.priorityCleared, []);
  assert.deepEqual(plan.storageCleared, []);
  // O lote criado no sistema volta no arquivo e é ignorado (ESP-13).
  assert.deepEqual(plan.ignored.map((i) => i.lotNumber), ["10000"]);
  assert.equal(plan.summary.ignored, 1);
});

test("file name uses the Brazil date", () => {
  assert.equal(lotExportFileName(new Date("2026-11-20T01:30:00Z"), "pt"), "MineRecycle - Lotes - 2026-11-19.xlsx");
  assert.equal(lotExportFileName(new Date("2026-11-20T12:00:00Z"), "en"), "MineRecycle - Lots - 2026-11-20.xlsx");
});
