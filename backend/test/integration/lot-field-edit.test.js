"use strict";

// Edição dos campos da planilha pelo vendedor (ESP-06, decisão de 2026-12-04): vale até a planilha trazer outro valor
// para o campo do lote; os pacotes não mudam; o catálogo mostra o valor novo. Dados fictícios.
const test = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers");

const skip = !h.ENABLED && "needs a test database (npm run test:integration)";

// [lotNumber, site, title, supplier, system, family, subfamily, status]
const ROWS = [
  ["E-1", "Site A", "Fictitious pump", "Acme", "Water", "Pumps", "", ""],
  ["E-2", "Site B", "Fictitious motor", "Beta", "Drive", "Motors", "AC", ""]
];

test("lot field edit", { skip }, async (t) => {
  const server = await h.startServer();
  t.after(async () => {
    await server.close();
    await h.cleanup();
  });
  await h.resetDatabase();
  const seller = await h.loggedInSeller(server.base);
  const anon = h.client(server.base);
  const { Lot, Package, PackageLot } = require("../../src/models");

  const importRows = async (rows) => {
    const preview = (await seller.post("/api/v1/seller/lot-imports", { form: h.fileForm({}, [{ field: "file", name: "inventory.xlsx", buffer: h.lotWorkbook(rows) }]) })).data;
    assert.equal(preview.canCommit, true, JSON.stringify(preview.errors.items));
    const res = await seller.post(`/api/v1/seller/lot-imports/${preview.importId}/commit`, { json: { fingerprint: preview.fingerprint, sheet: preview.sheet } });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    return preview;
  };
  await importRows(ROWS);
  const lot1 = await Lot.findOne({ where: { lotNumber: "E-1" } });
  const edit = (json) => seller.patch(`/api/v1/seller/lots/${lot1.id}`, { json });
  const packagesOf = async (lotId) => (await PackageLot.findAll({ where: { lotId } })).map((pl) => pl.packageId).sort();
  const before = await packagesOf(lot1.id);

  await t.test("the suggestions list the values that exist, with how many lots use each", async () => {
    const res = await seller.get("/api/v1/seller/lots/field-values");
    assert.equal(res.status, 200);
    assert.deepEqual(res.data.commercialFamily, [
      { value: "Motors", count: 1 },
      { value: "Pumps", count: 1 }
    ]);
    assert.equal(res.data.subfamily, undefined);
    assert.equal((await anon.get("/api/v1/seller/lots/field-values")).status, 401);
  });

  await t.test("empty description and too long values are refused, and nothing is saved", async () => {
    const empty = await edit({ title: "  ", commercialFamily: "Motors" });
    assert.equal(empty.status, 400);
    assert.equal(empty.data.error.code, "LOT_TITLE_REQUIRED");
    const long = await edit({ commercialFamily: "x".repeat(201) });
    assert.equal(long.status, 400);
    assert.equal(long.data.error.code, "LOT_VALUE_TOO_LONG");
    assert.equal(long.data.error.details.field, "commercialFamily");
    await lot1.reload();
    assert.equal(lot1.commercialFamily, "Pumps");
  });

  await t.test("a new value is saved as typed; a value that differs only in case takes the existing spelling", async () => {
    const created = await edit({ commercialFamily: "Valves", masterSupplier: "bÉTA" });
    assert.equal(created.status, 200, JSON.stringify(created.data));
    assert.equal(created.data.commercialFamily, "Valves");
    assert.equal(created.data.masterSupplier, "Beta");
    const values = (await seller.get("/api/v1/seller/lots/field-values")).data;
    assert.ok(values.commercialFamily.some((o) => o.value === "Valves" && o.count === 1));
    // Valor que só este lote tem: a grafia pode ser corrigida.
    const fixed = await edit({ commercialFamily: "VALVES" });
    assert.equal(fixed.data.commercialFamily, "VALVES");
    assert.deepEqual(await packagesOf(lot1.id), before);
  });

  await t.test("five fields, description and storage in one save, with who and when; packages stay", async () => {
    const res = await edit({
      title: "Fictitious pump 10 HP",
      masterSupplier: "Beta",
      siteName: "Site B",
      linkedSystem: "Drive",
      commercialFamily: "Motors",
      description: "Checked",
      storage: "Erect"
    });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.commercialFamily, "Motors");
    assert.equal(res.data.description, "Checked");
    assert.equal(res.data.storage, "Erect");
    assert.deepEqual(res.data.sheetValues, {
      commercialFamily: "Pumps",
      linkedSystem: "Water",
      masterSupplier: "Acme",
      siteName: "Site A",
      title: "Fictitious pump"
    });
    assert.ok(res.data.dataEditedAt);
    assert.ok(res.data.dataEditedByName);
    assert.deepEqual(await packagesOf(lot1.id), before);
  });

  await t.test("the public package page shows the new values", async () => {
    const pkg = await Package.findOne({ where: { source: "family", sourceValue: "Pumps" } });
    await seller.put(`/api/v1/seller/packages/${pkg.id}/status`, { json: { status: "active", confirm: true } });
    const lots = (await anon.get(`/api/v1/catalog/packages/${pkg.number}/lots`)).data;
    assert.equal(lots.items[0].commercialFamily, "Motors");
    assert.deepEqual(lots.facets.family.options.map((o) => o.value), ["Motors"]);
  });

  await t.test("reimport keeps edits while the sheet says the same and replaces those it changes", async () => {
    const preview = await importRows([["E-1", "Site A", "Fictitious pump", "Acme", "Water", "Gears", "", ""], ROWS[1]]);
    assert.deepEqual(preview.fieldsCleared.items, [{ lotNumber: "E-1", field: "commercialFamily", value: "Motors", sheetValue: "Gears" }]);
    await lot1.reload();
    assert.equal(lot1.commercialFamily, "Gears");
    assert.equal(lot1.siteName, "Site B");
    assert.equal(lot1.sheetValues.commercialFamily, undefined);
    assert.ok(lot1.dataEditedAt);
    // A família nova da planilha cria o pacote automático; o lote não sai dos pacotes onde estava.
    assert.ok(await Package.findOne({ where: { source: "family", sourceValue: "Gears" } }));
    const now = await packagesOf(lot1.id);
    assert.ok(before.every((id) => now.includes(id)));
  });

  await t.test("editing back to the sheet values clears the edit mark", async () => {
    const res = await edit({ title: "Fictitious pump", masterSupplier: "Acme", siteName: "Site A", linkedSystem: "Water" });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.deepEqual(res.data.sheetValues, {});
    assert.equal(res.data.dataEditedAt, null);
  });
});
