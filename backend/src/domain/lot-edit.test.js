"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { planLotEdit, planLotCreate, reimportLotFields, sheetValueOf, cleanField } = require("./lot-edit");

const lot = { title: "Pump 10HP", masterSupplier: "ACME", siteName: "Site A", linkedSystem: "Water", commercialFamily: "Pumps", subfamily: null, sheetValues: {} };
const known = { commercialFamily: ["Pumps", "Motors"], siteName: ["Site A", "Site B"], masterSupplier: ["ACME"] };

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

test("list fields accept new values, but keep the existing spelling of a value that only differs in case or accents", () => {
  const r = planLotEdit(lot, { commercialFamily: "Valves" }, known);
  assert.deepEqual(r.changes, { commercialFamily: "Valves" });
  assert.deepEqual(r.sheetValues, { commercialFamily: "Pumps" });
  assert.equal(planLotEdit(lot, { commercialFamily: "  motors " }, known).changes.commercialFamily, "Motors");
  assert.equal(planLotEdit(lot, { siteName: "SITÉ  b" }, known).changes.siteName, "Site B");
  // A grafia da planilha vence: volta a seguir a planilha.
  const edited = { ...lot, masterSupplier: "Other", sheetValues: { masterSupplier: "ACME" } };
  const back = planLotEdit(edited, { masterSupplier: "acme" }, { masterSupplier: ["Acme"] });
  assert.equal(back.changes.masterSupplier, "ACME");
  assert.deepEqual(back.sheetValues, {});
});

test("canonicalValue: exact match first, then the first match without case or accents, else as typed", () => {
  const { canonicalValue } = require("./lot-edit");
  assert.equal(canonicalValue("Weg", ["WEG", "Weg"]), "Weg");
  assert.equal(canonicalValue("wég", [null, "WEG"]), "WEG");
  assert.equal(canonicalValue("New", ["WEG"]), "New");
  assert.equal(canonicalValue(null, ["WEG"]), null);
});

test("validation: title and linked system required, lengths and types", () => {
  assert.deepEqual(planLotEdit(lot, { title: "  " }, known), { error: { field: "title", code: "required" } });
  assert.deepEqual(planLotEdit(lot, { masterSupplier: "x".repeat(201) }, known), { error: { field: "masterSupplier", code: "too_long" } });
  assert.deepEqual(planLotEdit(lot, { siteName: 3 }, known), { error: { field: "siteName", code: "invalid" } });
  assert.deepEqual(planLotEdit(lot, { title: "x".repeat(5001) }, known), { error: { field: "title", code: "too_long" } });
  // Sistema vinculado obrigatório em qualquer edição (ESP-13, 2026-12-11), mesmo sem ser enviado.
  assert.deepEqual(planLotEdit(lot, { linkedSystem: "" }, known), { error: { field: "linkedSystem", code: "required" } });
  assert.deepEqual(planLotEdit({ ...lot, linkedSystem: null }, { title: "Pump" }, known), { error: { field: "linkedSystem", code: "required" } });
  // Vazio é aceito nos outros campos de lista; o valor da planilha também, mesmo que nenhum outro lote o tenha.
  assert.equal(planLotEdit(lot, { siteName: "" }, known).changes.siteName, null);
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

test("lot created in the system: edits never mark the sheet (there is none)", () => {
  const created = { ...lot, source: "system", sheetValues: {} };
  const r = planLotEdit(created, { commercialFamily: "Motors", title: "Pump 12HP" }, known);
  assert.deepEqual(r.changes, { commercialFamily: "Motors", title: "Pump 12HP" });
  assert.deepEqual(r.sheetValues, {});
  assert.equal(r.changed, true);
  assert.equal(planLotEdit(created, { title: "Pump 10HP" }, known).changed, false);
});

test("planLotCreate: title and linked system required, existing spelling wins", () => {
  assert.deepEqual(planLotCreate({ title: "Pump", linkedSystem: "" }), { error: { field: "linkedSystem", code: "required" } });
  assert.deepEqual(planLotCreate({ linkedSystem: "Water" }), { error: { field: "title", code: "required" } });
  const r = planLotCreate({ title: " Pump  5HP ", linkedSystem: "Water", commercialFamily: "pumps", siteName: "New site" }, { commercialFamily: ["Pumps"] });
  assert.deepEqual(r.values, { title: "Pump 5HP", masterSupplier: null, siteName: "New site", linkedSystem: "Water", commercialFamily: "Pumps" });
});
