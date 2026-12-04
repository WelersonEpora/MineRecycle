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

  await t.test("the selects list the values that exist", async () => {
    const res = await seller.get("/api/v1/seller/lots/field-values");
    assert.equal(res.status, 200);
    assert.deepEqual(res.data.commercialFamily, ["Motors", "Pumps"]);
    assert.equal(res.data.subfamily, undefined);
    assert.equal((await anon.get("/api/v1/seller/lots/field-values")).status, 401);
  });

  await t.test("empty description and unknown values are refused, and nothing is saved", async () => {
    const empty = await edit({ title: "  ", commercialFamily: "Motors" });
    assert.equal(empty.status, 400);
    assert.equal(empty.data.error.code, "LOT_TITLE_REQUIRED");
    const unknown = await edit({ commercialFamily: "Valves" });
    assert.equal(unknown.status, 400);
    assert.equal(unknown.data.error.code, "LOT_VALUE_UNKNOWN");
    assert.equal(unknown.data.error.details.field, "commercialFamily");
    await lot1.reload();
    assert.equal(lot1.commercialFamily, "Pumps");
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
