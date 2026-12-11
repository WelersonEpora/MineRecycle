"use strict";

// Lote criado no sistema (ESP-13, decisões de 2026-12-11): nº gerado a partir de 10000, obrigatórios, situação padrão
// Indisponível, a importação o ignora (com aviso) e nunca o retira, exportação o identifica, sem exclusão, e a
// Limpeza geral recomeça a numeração. Dados fictícios.
const test = require("node:test");
const assert = require("node:assert/strict");
const XLSX = require("xlsx");
const h = require("./helpers");

const skip = !h.ENABLED && "needs a test database (npm run test:integration)";

test("lots created in the system", { skip }, async (t) => {
  const server = await h.startServer();
  t.after(async () => {
    await server.close();
    await h.cleanup();
  });
  await h.resetDatabase();
  const seller = await h.loggedInSeller(server.base);
  const anon = h.client(server.base);
  const { Lot, sequelize } = require("../../src/models");

  const importRows = async (rows) => {
    const preview = (await seller.post("/api/v1/seller/lot-imports", { form: h.fileForm({}, [{ field: "file", name: "inventory.xlsx", buffer: h.lotWorkbook(rows) }]) })).data;
    assert.equal(preview.canCommit, true, JSON.stringify(preview.errors.items));
    const res = await seller.post(`/api/v1/seller/lot-imports/${preview.importId}/commit`, { json: { fingerprint: preview.fingerprint, sheet: preview.sheet } });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    return preview;
  };
  // [lotNumber, site, title, supplier, system, family, subfamily, status]
  await importRows([["S-1", "Site A", "Fictitious pump", "Acme", "Water", "Pumps", "", ""]]);

  const create = (json) => seller.post("/api/v1/seller/lots", { json });

  await t.test("only sellers create lots, and description and linked system are required", async () => {
    assert.equal((await anon.post("/api/v1/seller/lots", { json: { title: "X", linkedSystem: "Y" } })).status, 401);
    const noSystem = await create({ title: "Fictitious valve" });
    assert.equal(noSystem.status, 400);
    assert.equal(noSystem.data.error.code, "LOT_LINKED_SYSTEM_REQUIRED");
    const noTitle = await create({ linkedSystem: "Water" });
    assert.equal(noTitle.status, 400);
    assert.equal(noTitle.data.error.code, "LOT_TITLE_REQUIRED");
    assert.equal(await Lot.count({ where: { source: "system" } }), 0);
  });

  let first;
  await t.test("the number starts at 10000, the status defaults to unavailable and the creator is kept", async () => {
    const res = await create({ title: "Fictitious valve", linkedSystem: "water ", commercialFamily: "Valves", storage: "Stock", description: "Seller text" });
    assert.equal(res.status, 201, JSON.stringify(res.data));
    first = res.data;
    assert.equal(first.lotNumber, "10000");
    assert.equal(first.source, "system");
    assert.equal(first.status, "unavailable");
    assert.equal(first.manualStatus, "unavailable");
    // A grafia existente vence ("water " vira "Water").
    assert.equal(first.linkedSystem, "Water");
    assert.equal(first.storage, "Stock");
    assert.equal(first.storageEditedAt, null);
    assert.ok(first.createdByName);
    assert.deepEqual(first.packages, []);
  });

  await t.test("the next number skips one that already exists, and the chosen status is kept", async () => {
    await h.createLots([{ lotNumber: "10001", linkedSystem: "Water" }]);
    const res = await create({ title: "Fictitious motor", linkedSystem: "Drive", status: "available" });
    assert.equal(res.status, 201, JSON.stringify(res.data));
    assert.equal(res.data.lotNumber, "10002");
    assert.equal(res.data.status, "available");
    await Lot.destroy({ where: { lotNumber: "10001" } });
  });

  await t.test("editing keeps no sheet marks; the status can change but never back to 'follow the sheet'", async () => {
    const edit = await seller.patch(`/api/v1/seller/lots/${first.id}`, { json: { title: "Fictitious valve 2in", commercialFamily: "Gates" } });
    assert.equal(edit.status, 200, JSON.stringify(edit.data));
    assert.deepEqual(edit.data.sheetValues, {});
    assert.ok(edit.data.dataEditedAt);
    const noSystem = await seller.patch(`/api/v1/seller/lots/${first.id}`, { json: { linkedSystem: "" } });
    assert.equal(noSystem.data.error.code, "LOT_LINKED_SYSTEM_REQUIRED");
    const follow = await seller.put(`/api/v1/seller/lots/${first.id}/status`, { json: { status: null } });
    assert.equal(follow.status, 400);
    const available = await seller.put(`/api/v1/seller/lots/${first.id}/status`, { json: { status: "available" } });
    assert.equal(available.status, 200, JSON.stringify(available.data));
    assert.equal(available.data.status, "available");
  });

  await t.test("there is no way to delete a lot", async () => {
    const res = await seller.del(`/api/v1/seller/lots/${first.id}`);
    assert.equal(res.status, 404);
    assert.ok(await Lot.findByPk(first.id));
  });

  await t.test("a re-import ignores the sheet rows with its number, warns, and never withdraws it", async () => {
    const preview = await importRows([
      ["S-1", "Site A", "Fictitious pump", "Acme", "Water", "Pumps", "", ""],
      ["10000", "Site Z", "Changed in Excel", "Other", "Other system", "", "", "Sold"]
    ]);
    assert.deepEqual(preview.ignored.items.map((i) => i.lotNumber), ["10000"]);
    assert.equal(preview.summary.ignored, 1);
    assert.equal(preview.summary.withdrawn, 0);
    const lot = await Lot.findByPk(first.id);
    assert.equal(lot.title, "Fictitious valve 2in");
    assert.equal(lot.status, "available");
    assert.equal(lot.withdrawnAt, null);
    assert.equal(lot.importedAt, null);
    // O 10002 não estava no arquivo e continua como está.
    assert.equal((await Lot.findOne({ where: { lotNumber: "10002" } })).withdrawnAt, null);
  });

  await t.test("the export marks the lots created in the system", async () => {
    const res = await seller.get("/api/v1/seller/lots/export?lang=pt");
    assert.equal(res.status, 200);
    const wb = XLSX.read(res.data, { type: "buffer" });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "" });
    const col = rows[0].indexOf("Criado no sistema");
    assert.ok(col > 0);
    const byNumber = Object.fromEntries(rows.slice(1).map((r) => [r[0], r[col]]));
    assert.deepEqual(byNumber, { "S-1": "", 10000: "Sim", 10002: "Sim" });
  });

  await t.test("the general reset starts the numbering again", async () => {
    await sequelize.query(`TRUNCATE inquiry, access_log, access_link_package, access_link, lot_sale, package_lot_event, package_lot, attachment, package, lot RESTART IDENTITY`);
    const res = await create({ title: "Fictitious crane", linkedSystem: "Lifting" });
    assert.equal(res.data.lotNumber, "10000");
  });
});
