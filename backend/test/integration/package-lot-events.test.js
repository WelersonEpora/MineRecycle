"use strict";

// Inclusão de lotes em pacote existente (ESP-12, decisões de 2026-12-11): resultado lote a lote, sem barrar os válidos,
// repetição sem efeito, situação do lote intocada e registro de quem incluiu ou retirou quais lotes. Dados fictícios.
const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const h = require("./helpers");

const skip = !h.ENABLED && "needs a test database (npm run test:integration)";

test("package lot events", { skip }, async (t) => {
  const server = await h.startServer();
  t.after(async () => {
    await server.close();
    await h.cleanup();
  });
  await h.resetDatabase();
  const seller = await h.loggedInSeller(server.base);
  const { Lot, PackageLotEvent } = require("../../src/models");
  const lots = await h.createLots([
    { lotNumber: "P-1", linkedSystem: "Water" },
    { lotNumber: "P-2", linkedSystem: "Water", status: "unavailable" },
    { lotNumber: "P-10", linkedSystem: "Water" }
  ]);
  const pkg = await h.packageWithLots(seller, { lots: [lots[0]] });
  const add = (lotIds) => seller.post(`/api/v1/seller/packages/${pkg.id}/lots`, { json: { lotIds } });
  const events = async () => (await seller.get(`/api/v1/seller/packages/${pkg.id}/lot-events`)).data;

  await t.test("valid lots are added and the others come back with the reason", async () => {
    const missing = randomUUID();
    const res = await add([lots[2].id, lots[0].id, missing, lots[1].id]);
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.deepEqual(res.data.lotChanges.added.map((a) => a.lotNumber), ["P-10", "P-2"]);
    assert.deepEqual(
      res.data.lotChanges.rejected.map((r) => [r.lotNumber, r.reason]),
      [
        ["P-1", "LOT_ALREADY_IN_PACKAGE"],
        [null, "LOT_NOT_FOUND"]
      ]
    );
    // A situação do lote não muda (o indisponível entra e continua indisponível).
    assert.equal((await Lot.findByPk(lots[1].id)).status, "unavailable");
    const list = (await seller.get(`/api/v1/seller/packages/${pkg.id}/lots`)).data;
    assert.equal(list.total, 3);
  });

  await t.test("sending the same request again creates nothing, not even an event", async () => {
    const before = await PackageLotEvent.count();
    const res = await add([lots[2].id, lots[1].id]);
    assert.equal(res.status, 200);
    assert.deepEqual(res.data.lotChanges.added, []);
    assert.equal(await PackageLotEvent.count(), before);
  });

  await t.test("removals are recorded too, and the history lists who, when and which lots", async () => {
    const res = await seller.post(`/api/v1/seller/packages/${pkg.id}/lots/remove`, { json: { lotIds: [lots[1].id, randomUUID()] } });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.deepEqual(res.data.lotChanges.removed.map((r) => r.lotNumber), ["P-2"]);
    assert.equal(res.data.lotChanges.rejected[0].reason, "LOT_NOT_FOUND");
    const list = await events();
    assert.deepEqual(
      list.map((e) => [e.action, e.lotNumbers]),
      [
        ["remove", ["P-2"]],
        ["add", ["P-2", "P-10"]]
      ]
    );
    assert.ok(list.every((e) => e.userName && e.createdAt));
  });

  await t.test("reordering is not recorded, and a sold package refuses changes", async () => {
    const before = await PackageLotEvent.count();
    const order = await seller.put(`/api/v1/seller/packages/${pkg.id}/lots/order`, { json: { lotIds: [lots[2].id, lots[0].id] } });
    assert.equal(order.status, 200, JSON.stringify(order.data));
    assert.equal(await PackageLotEvent.count(), before);
    const sold = await h.packageWithLots(seller, { lots: [lots[0]], status: "sold" });
    const res = await seller.post(`/api/v1/seller/packages/${sold.id}/lots`, { json: { lotIds: [lots[2].id] } });
    assert.equal(res.status, 409);
    assert.equal(res.data.error.code, "PACKAGE_SOLD_LOCKED");
  });
});
