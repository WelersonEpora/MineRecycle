"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { planLotEdit, reimportLotFields, sheetValueOf, cleanField } = require("./lot-edit");

const lot = { title: "Pump 10HP", masterSupplier: "ACME", siteName: "Site A", linkedSystem: "Water", commercialFamily: "Pumps", subfamily: null, sheetValues: {} };
const known = { commercialFamily: new Set(["Pumps", "Motors"]), siteName: new Set(["Site A", "Site B"]), masterSupplier: new Set(["ACME"]) };

test("cleanField joins spaces and line breaks, like the import", () => {
  assert.equal(cleanField("  Site   A "), "Site A");
  assert.equal(cleanField(" Line  1 \n  Line 2 "), "Line 1 Line 2");
  assert.equal(cleanField("   "), null);
});

test("an edit keeps what the sheet said and marks only the edited fields", () => {
  const r = planLotEdit(lot, { commercialFamily: "Motors", title: "Pump 10 HP", siteName: "Site A" }, known);
  assert.deepEqual(r.changes, { commercialFamily: "Motors", title: "Pump 10 HP" });
  assert.deepEqual(r.sheetValues, { commercialFamily: "Pumps", title: "Pump 10HP" });
  assert.equal(r.changed, true);
});

test("editing back to the sheet value follows the sheet again", () => {
  const edited = { ...lot, commercialFamily: "Motors", sheetValues: { commercialFamily: "Pumps" } };
  assert.equal(sheetValueOf(edited, "commercialFamily"), "Pumps");
  const r = planLotEdit(edited, { commercialFamily: "Pumps" }, known);
  assert.deepEqual(r.changes, { commercialFamily: "Pumps" });
  assert.deepEqual(r.sheetValues, {});
});

test("nothing changes when the values are the same", () => {
  assert.equal(planLotEdit(lot, { title: "Pump 10HP", commercialFamily: "Pumps" }, known).changed, false);
});

test("validation: title required, list values must exist, lengths and types", () => {
  assert.deepEqual(planLotEdit(lot, { title: "  " }, known), { error: { field: "title", code: "required" } });
  assert.deepEqual(planLotEdit(lot, { commercialFamily: "Valves" }, known), { error: { field: "commercialFamily", code: "unknown_value" } });
  assert.deepEqual(planLotEdit(lot, { siteName: 3 }, known), { error: { field: "siteName", code: "invalid" } });
  assert.deepEqual(planLotEdit(lot, { title: "x".repeat(5001) }, known), { error: { field: "title", code: "too_long" } });
  // Vazio é aceito nos campos de lista; o valor da planilha também, mesmo que nenhum outro lote o tenha.
  assert.equal(planLotEdit(lot, { linkedSystem: "" }, known).changes.linkedSystem, null);
  const edited = { ...lot, linkedSystem: null, sheetValues: { linkedSystem: "Water" } };
  assert.deepEqual(planLotEdit(edited, { linkedSystem: "Water" }, {}).sheetValues, {});
});

test("reimport keeps an edit while the sheet says the same, and replaces it when the sheet changes", () => {
  const edited = { ...lot, commercialFamily: "Motors", siteName: "Site B", sheetValues: { commercialFamily: "Pumps", siteName: "Site A" } };
  const sheet = { title: "Pump 10HP", masterSupplier: "ACME", siteName: "Site C", linkedSystem: "Water", commercialFamily: "Pumps", subfamily: null };
  const r = reimportLotFields(edited, sheet);
  assert.equal(r.values.commercialFamily, "Motors");
  assert.equal(r.values.siteName, "Site C");
  assert.deepEqual(r.sheetValues, { commercialFamily: "Pumps" });
  assert.deepEqual(r.cleared, [{ field: "siteName", value: "Site B", sheetValue: "Site C" }]);
});

test("reimport: the sheet now saying what the edit said only drops the mark; new lots follow the sheet", () => {
  const edited = { ...lot, commercialFamily: "Motors", sheetValues: { commercialFamily: "Pumps" } };
  const r = reimportLotFields(edited, { ...lot, commercialFamily: "Motors" });
  assert.equal(r.values.commercialFamily, "Motors");
  assert.deepEqual(r.sheetValues, {});
  assert.deepEqual(r.cleared, []);
  assert.deepEqual(reimportLotFields(undefined, { title: "New" }).values.title, "New");
});

test("sameSheetValues ignores key order", () => {
  const { sameSheetValues } = require("./lot-edit");
  assert.equal(sameSheetValues({ title: "a", siteName: "b" }, { siteName: "b", title: "a" }), true);
  assert.equal(sameSheetValues({ title: "a" }, {}), false);
  assert.equal(sameSheetValues(null, {}), true);
});
