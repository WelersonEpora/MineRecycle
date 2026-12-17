"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { buildLotImportPlan } = require("./lot-plan");

let rowNumber = 7;
const row = (lotNumber, over = {}) => ({
  rowNumber: rowNumber++,
  values: {
    lotNumber,
    siteName: "Site A",
    title: `Item ${lotNumber}`,
    masterSupplier: "Acme",
    linkedSystem: "Kiln",
    commercialFamily: null,
    subfamily: null,
    status: null,
    ...over
  }
});
const sheet = (rows, extra = {}) => ({ headerRow: 6, columns: {}, missing: [], rows, truncated: false, ...extra });
const existing = (lotNumber, over = {}) => ({
  id: `id-${lotNumber}`,
  lotNumber,
  siteName: "Site A",
  title: `Item ${lotNumber}`,
  masterSupplier: "Acme",
  linkedSystem: "Kiln",
  commercialFamily: null,
  subfamily: null,
  sheetStatus: "available",
  soldBySheet: false,
  status: "available",
  withdrawnAt: null,
  saleCount: 0,
  ...over
});
const plan = (rows, existingLots = [], autoPackages = [], extra) => buildLotImportPlan({ sheet: sheet(rows, extra), existingLots, autoPackages });

test("first import creates lots and automatic packages", () => {
  const p = plan([row("2", { commercialFamily: "Motors" }), row("1", { status: "Sold" })]);
  assert.deepEqual(p.errors, []);
  assert.deepEqual(p.lots.create.map((c) => [c.lotNumber, c.data.status, c.data.soldBySheet]), [
    ["1", "sold", true],
    ["2", "available", false]
  ]);
  assert.deepEqual(p.statusChanges, [{ lotNumber: "1", from: null, to: "sold" }]);
  assert.deepEqual(p.packages.create.map((c) => [c.source, c.sourceValue, c.lotNumbers]), [
    ["linked_system", "Kiln", ["1", "2"]],
    ["family", "Motors", ["2"]]
  ]);
  assert.equal(p.summary.created, 2);
});

test("re-import updates sheet fields, keeps the seller description and counts unchanged lots", () => {
  const p = plan(
    [row("1", { title: "Item 1 (revised)" }), row("2")],
    [existing("1", { description: "Seller text" }), existing("2")]
  );
  assert.equal(p.lots.update.length, 1);
  assert.deepEqual(p.lots.update[0].changes, { title: { from: "Item 1", to: "Item 1 (revised)" } });
  assert.equal("description" in p.lots.update[0].data, false);
  assert.equal(p.lots.unchanged, 1);
});

test("optional Storage column: compared and written when present, untouched when absent", () => {
  const withColumn = { columns: { storage: 22 } };
  const sheetSaid = (storage) => ({ storage, sheetStorage: storage });
  const lots = [existing("1", sheetSaid("Stock")), existing("2", sheetSaid("Erect")), existing("3", sheetSaid(null))];
  const p = plan([row("1", { storage: "Stock" }), row("2", { storage: null }), row("3", { storage: "Removable" }), row("4", { storage: "Stock" })], lots, [], withColumn);
  assert.deepEqual(p.errors, []);
  assert.deepEqual(p.lots.update.map((u) => [u.lotNumber, u.changes]), [
    ["2", { storage: { from: "Erect", to: null }, sheetStorage: { from: "Erect", to: null } }],
    ["3", { storage: { from: null, to: "Removable" }, sheetStorage: { from: null, to: "Removable" } }]
  ]);
  assert.equal(p.lots.create[0].data.storage, "Stock");
  assert.equal(p.lots.create[0].data.sheetStorage, "Stock");
  assert.deepEqual(p.storageCleared, []);

  // Sem a coluna: nada muda e o campo nem entra no que é gravado.
  const q = plan([row("1"), row("2"), row("4")], lots.slice(0, 2));
  assert.equal(q.lots.update.length, 0);
  assert.equal(q.lots.unchanged, 2);
  assert.equal("storage" in q.lots.create[0].data, false);

  const long = plan([row("1", { storage: "x".repeat(61) })], [], [], withColumn);
  assert.deepEqual(long.errors, [{ code: "LOT_VALUE_TOO_LONG", row: long.errors[0].row, field: "storage", max: 60 }]);
});

test("a seller edit of Storage stays while the sheet says the same, and is replaced when it changes", () => {
  const withColumn = { columns: { storage: 22 } };
  const edited = (n) => existing(n, { storage: "Erect", sheetStorage: "Stock", storageEditedAt: new Date("2026-11-30T12:00:00Z"), storageEditedBy: "u1" });
  const same = plan([row("1", { storage: "Stock" })], [edited("1")], [], withColumn);
  assert.equal(same.lots.update.length, 0);
  assert.deepEqual(same.storageCleared, []);

  const changed = plan([row("1", { storage: "Removable" }), row("2", { storage: "Erect" })], [edited("1"), edited("2")], [], withColumn);
  const byLot = Object.fromEntries(changed.lots.update.map((u) => [u.lotNumber, u]));
  assert.deepEqual(byLot["1"].changes, { storage: { from: "Erect", to: "Removable" }, sheetStorage: { from: "Stock", to: "Removable" } });
  assert.equal(byLot["1"].data.storageEditedAt, null);
  // A planilha passou a dizer o mesmo que a edição: a edição sai sem aviso (o valor não muda).
  assert.deepEqual(byLot["2"].changes, { sheetStorage: { from: "Stock", to: "Erect" } });
  assert.deepEqual(changed.storageCleared, [{ lotNumber: "1", storage: "Erect", sheetStorage: "Removable" }]);

  // Sem a coluna, a edição fica.
  assert.equal(plan([row("1")], [edited("1")]).lots.update.length, 0);
});

test("optional Priority column: whole numbers, compared and written when present, untouched when absent", () => {
  const withColumn = { columns: { priority: 6 } };
  const lots = [existing("1", { priority: 3, sheetPriority: 3 }), existing("2", { priority: 1, sheetPriority: 1 })];
  const p = plan([row("1", { priority: "3" }), row("2", { priority: null }), row("4", { priority: "2" })], lots, [], withColumn);
  assert.deepEqual(p.errors, []);
  assert.deepEqual(p.lots.update.map((u) => [u.lotNumber, u.changes]), [["2", { priority: { from: 1, to: null }, sheetPriority: { from: 1, to: null } }]]);
  assert.equal(p.lots.create[0].data.priority, 2);
  assert.equal(p.lots.create[0].data.sheetPriority, 2);
  assert.deepEqual(p.priorityCleared, []);

  // Sem a coluna: nada muda e o campo nem entra no que é gravado.
  const q = plan([row("1"), row("2"), row("4")], lots);
  assert.equal(q.lots.update.length, 0);
  assert.equal("priority" in q.lots.create[0].data, false);

  // Valor que não é inteiro de 1 a 99 impede a importação, com a linha.
  const bad = plan([row("1", { priority: "P1" }), row("2", { priority: "1.5" }), row("3", { priority: "0" })], [], [], withColumn);
  assert.deepEqual(bad.errors.map((e) => [e.code, e.field, e.value]), [
    ["LOT_PRIORITY_INVALID", "priority", "P1"],
    ["LOT_PRIORITY_INVALID", "priority", "1.5"],
    ["LOT_PRIORITY_INVALID", "priority", "0"]
  ]);
});

test("a seller edit of Priority stays while the sheet says the same, and is replaced when it changes", () => {
  const withColumn = { columns: { priority: 6 } };
  const edited = (n) => existing(n, { priority: 1, sheetPriority: 3, priorityEditedAt: new Date("2026-12-17T12:00:00Z"), priorityEditedBy: "u1" });
  const same = plan([row("1", { priority: "3" })], [edited("1")], [], withColumn);
  assert.equal(same.lots.update.length, 0);
  assert.deepEqual(same.priorityCleared, []);

  const changed = plan([row("1", { priority: "2" }), row("2", { priority: "1" })], [edited("1"), edited("2")], [], withColumn);
  const byLot = Object.fromEntries(changed.lots.update.map((u) => [u.lotNumber, u]));
  assert.deepEqual(byLot["1"].changes, { priority: { from: 1, to: 2 }, sheetPriority: { from: 3, to: 2 } });
  assert.equal(byLot["1"].data.priorityEditedAt, null);
  // A planilha passou a dizer o mesmo que a edição: a edição sai sem aviso.
  assert.deepEqual(byLot["2"].changes, { sheetPriority: { from: 3, to: 1 } });
  assert.deepEqual(changed.priorityCleared, [{ lotNumber: "1", priority: 1, sheetPriority: 2 }]);

  // Sem a coluna, a edição fica.
  assert.equal(plan([row("1")], [edited("1")]).lots.update.length, 0);
});

test("seller edits of sheet fields stay while the sheet says the same, and packages follow the sheet", () => {
  const at = new Date("2026-12-04T12:00:00Z");
  const edited = existing("1", { title: "Pump 10 HP", commercialFamily: "Motors", sheetValues: { title: "Item 1", commercialFamily: null }, dataEditedAt: at, dataEditedBy: "u1" });
  const same = plan([row("1")], [edited]);
  assert.equal(same.lots.update.length, 0);
  assert.deepEqual(same.fieldsCleared, []);
  // A família editada não vira pacote automático: os pacotes novos se formam pelo que a planilha diz.
  assert.ok(!same.packages.create.some((c) => c.sourceValue === "Motors"));

  const familyChanged = plan([row("1", { commercialFamily: "Pumps" })], [edited]);
  const u = familyChanged.lots.update[0];
  assert.deepEqual(u.changes, { commercialFamily: { from: "Motors", to: "Pumps" } });
  assert.equal(u.data.title, "Pump 10 HP");
  assert.deepEqual(u.data.sheetValues, { title: "Item 1" });
  assert.equal(u.data.dataEditedAt, undefined);
  assert.deepEqual(familyChanged.fieldsCleared, [{ lotNumber: "1", field: "commercialFamily", value: "Motors", sheetValue: "Pumps" }]);

  // A planilha muda os dois campos: nenhuma edição sobra, e quem/quando sai junto.
  const both = plan([row("1", { commercialFamily: "Pumps", title: "Pump" })], [edited]);
  assert.deepEqual(both.lots.update[0].data.sheetValues, {});
  assert.equal(both.lots.update[0].data.dataEditedAt, null);
  // A planilha passou a dizer o mesmo que a edição: a marcação sai sem aviso, e o lote é gravado.
  const agreed = plan([row("1", { commercialFamily: "Motors", title: "Pump 10 HP" })], [edited]);
  assert.equal(agreed.lots.update.length, 1);
  assert.deepEqual(agreed.lots.update[0].changes, {});
  assert.deepEqual(agreed.fieldsCleared, []);
});

test("lots missing from the sheet are withdrawn, and come back when they reappear", () => {
  const gone = plan([row("1")], [existing("1"), existing("2")]);
  assert.deepEqual(gone.lots.withdraw, [{ id: "id-2", lotNumber: "2" }]);

  const back = plan([row("1"), row("2")], [existing("1"), existing("2", { withdrawnAt: new Date() })]);
  assert.deepEqual(back.lots.restore, [{ id: "id-2", lotNumber: "2" }]);
  assert.equal(back.lots.update[0].restored, true);
  // Retirado que continua fora da planilha: nada muda.
  assert.equal(plan([row("1")], [existing("1"), existing("2", { withdrawnAt: new Date() })]).lots.unchanged, 2);
});

test("sold by the sheet is never undone by a later import", () => {
  const p = plan([row("1", { status: null })], [existing("1", { sheetStatus: "sold", soldBySheet: true, status: "sold" })]);
  assert.equal(p.lots.update[0].data.status, "sold");
  assert.equal(p.lots.update[0].data.soldBySheet, true);
  assert.deepEqual(p.lots.update[0].changes, { sheetStatus: { from: "sold", to: "available" } });
  assert.deepEqual(p.statusChanges, []);
});

test("a lot sold by a package stays sold, and the sheet disagreement is reported", () => {
  const p = plan([row("1")], [existing("1", { status: "sold", saleCount: 1 })]);
  assert.deepEqual(p.disagreements, [{ lotNumber: "1", sheetStatus: "available" }]);
  assert.equal(p.lots.unchanged, 1);
});

test("court officer makes the lot unavailable; back to available when the sheet clears", () => {
  const out = plan([row("1", { status: "Collected by court officer" })], [existing("1")]);
  assert.deepEqual(out.statusChanges, [{ lotNumber: "1", from: "available", to: "unavailable" }]);
  const back = plan([row("1")], [existing("1", { sheetStatus: "unavailable", status: "unavailable" })]);
  assert.deepEqual(back.statusChanges, [{ lotNumber: "1", from: "unavailable", to: "available" }]);
});

test("blocking errors: empty or duplicate lot number, empty title, unknown status, too long", () => {
  const p = plan([row(null), row("1"), row("1"), row("2", { title: null }), row("3", { status: "Reserved" }), row("4", { siteName: "x".repeat(121) })]);
  assert.deepEqual(
    p.errors.map((e) => e.code),
    ["LOT_NUMBER_EMPTY", "LOT_NUMBER_DUPLICATE", "LOT_TITLE_EMPTY", "LOT_STATUS_UNKNOWN", "LOT_VALUE_TOO_LONG"]
  );
  const dup = p.errors.find((e) => e.code === "LOT_NUMBER_DUPLICATE");
  assert.equal(dup.value, "1");
  assert.equal(dup.firstRow, dup.row - 1);
});

test("blocking errors on the sheet itself", () => {
  assert.deepEqual(plan([], [], [], { headerRow: null }).errors.map((e) => e.code), ["LOT_SHEET_NO_HEADER"]);
  assert.deepEqual(plan([row("1")], [], [], { missing: ["subfamily"] }).errors, [{ code: "LOT_SHEET_MISSING_COLUMNS", fields: ["subfamily"] }]);
  assert.deepEqual(plan([]).errors.map((e) => e.code), ["LOT_SHEET_EMPTY"]);
});

test("existing automatic packages are left alone; only new values become packages", () => {
  const p = plan([row("1"), row("2", { linkedSystem: "Dryer" })], [existing("1"), existing("3")], [{ id: "pk", source: "linked_system", sourceValue: "Kiln" }]);
  assert.deepEqual(p.packages.create.filter((c) => c.source === "linked_system").map((c) => [c.sourceValue, c.lotNumbers]), [["Dryer", ["2"]]]);
});

test("the fingerprint changes with the file or the database", () => {
  const rows = [row("1")];
  const base = buildLotImportPlan({ sheet: sheet(rows), existingLots: [], autoPackages: [], fileHash: "a" }).fingerprint;
  assert.equal(buildLotImportPlan({ sheet: sheet(rows), existingLots: [], autoPackages: [], fileHash: "a" }).fingerprint, base);
  assert.notEqual(buildLotImportPlan({ sheet: sheet(rows), existingLots: [], autoPackages: [], fileHash: "b" }).fingerprint, base);
  assert.notEqual(buildLotImportPlan({ sheet: sheet(rows), existingLots: [existing("9")], autoPackages: [], fileHash: "a" }).fingerprint, base);
});

test("manual adjustment: kept while the sheet STATUS is unchanged, cleared and reported when it changes", () => {
  const kept = plan([row("1", { status: "Sold" })], [existing("1", { sheetStatus: "sold", soldBySheet: true, status: "available", manualStatus: "available" })]);
  assert.deepEqual(kept.errors, []);
  assert.equal(kept.summary.updated, 0);
  assert.deepEqual(kept.manualCleared, []);

  const cleared = plan([row("1", { status: "" })], [existing("1", { sheetStatus: "sold", soldBySheet: true, status: "available", manualStatus: "available" })]);
  assert.deepEqual(cleared.manualCleared, [{ lotNumber: "1", manualStatus: "available", sheetStatus: "available" }]);
  const u = cleared.lots.update[0];
  assert.equal(u.data.manualStatus, null);
  assert.equal(u.data.manualStatusAt, null);
  assert.equal(u.data.soldBySheet, false);
  assert.equal(u.data.status, "available");
  assert.deepEqual(cleared.statusChanges, []);
});

test("manual adjustment to sold is reported as a sheet disagreement", () => {
  const p = plan([row("1")], [existing("1", { status: "sold", manualStatus: "sold" })]);
  assert.deepEqual(p.disagreements, [{ lotNumber: "1", sheetStatus: "available" }]);
});

test("lots created in the system (ESP-13): sheet rows with their number are ignored, never withdrawn or grouped", () => {
  const created = existing("10000", { source: "system", linkedSystem: "Boiler", status: "unavailable", manualStatus: "unavailable" });
  const p = plan(
    [row("1"), row("10000", { title: "Changed in Excel", linkedSystem: "Boiler", status: "Sold" })],
    [existing("1"), created, existing("10001", { source: "system", linkedSystem: "Boiler" })]
  );
  assert.deepEqual(p.errors, []);
  assert.deepEqual(p.ignored.map((i) => i.lotNumber), ["10000"]);
  assert.equal(p.summary.ignored, 1);
  assert.deepEqual(p.lots.create, []);
  assert.deepEqual(p.lots.update, []);
  // Fora da planilha, o lote criado no sistema não é retirado.
  assert.deepEqual(p.lots.withdraw, []);
  assert.deepEqual(p.statusChanges, []);
  // Nem forma pacote automático (o "Boiler" só existe nos lotes criados no sistema).
  assert.ok(!p.packages.create.some((c) => c.sourceValue === "Boiler"));
});
