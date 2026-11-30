"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { cleanStorage, planStorageEdit, reimportStorage } = require("./lot-warehousing");

test("cleanStorage trims, joins spaces and turns empty into null", () => {
  assert.equal(cleanStorage("  Stock  "), "Stock");
  assert.equal(cleanStorage("Erect   on  site"), "Erect on site");
  assert.equal(cleanStorage("   "), null);
  assert.equal(cleanStorage(null), null);
});

test("an edit equal to the sheet value follows the sheet again", () => {
  assert.deepEqual(planStorageEdit({ sheetStorage: "Stock" }, "Erect"), { storage: "Erect", edited: true });
  assert.deepEqual(planStorageEdit({ sheetStorage: "Stock" }, " Stock "), { storage: "Stock", edited: false });
  assert.deepEqual(planStorageEdit({ sheetStorage: "Stock" }, ""), { storage: null, edited: true });
  assert.deepEqual(planStorageEdit({ sheetStorage: null }, ""), { storage: null, edited: false });
  assert.deepEqual(planStorageEdit({ sheetStorage: null }, "x".repeat(61)), { error: "too_long" });
});

test("re-import keeps an edit while the sheet says the same, and takes over when it changes", () => {
  const edited = { storage: "Erect", sheetStorage: "Stock", storageEditedAt: new Date() };
  assert.deepEqual(reimportStorage(edited, "Stock"), { storage: "Erect", sheetStorage: "Stock", editCleared: false });
  assert.deepEqual(reimportStorage(edited, "Removable"), { storage: "Removable", sheetStorage: "Removable", editCleared: true });
  assert.deepEqual(reimportStorage(edited, null), { storage: null, sheetStorage: null, editCleared: true });
  // Sem edição, a planilha manda; lote novo também.
  assert.deepEqual(reimportStorage({ storage: "Stock", sheetStorage: "Stock" }, "Erect"), { storage: "Erect", sheetStorage: "Erect", editCleared: false });
  assert.deepEqual(reimportStorage(undefined, "Stock"), { storage: "Stock", sheetStorage: "Stock", editCleared: false });
});
