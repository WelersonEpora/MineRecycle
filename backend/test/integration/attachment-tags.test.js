"use strict";

// TAGs dos arquivos (ESP-10, 2026-12-04): gravação no envio e na edição, sugestões e entrega ao público.
const test = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers");

const skip = !h.ENABLED && "needs a test database (npm run test:integration)";
const pdf = (name) => ({ name, buffer: Buffer.from("%PDF-1.4\n%%EOF") });

test("attachment tags", { skip }, async (t) => {
  const server = await h.startServer();
  t.after(async () => {
    await server.close();
    await h.cleanup();
  });
  await h.resetDatabase();
  const seller = await h.loggedInSeller(server.base);
  const anon = h.client(server.base);

  const lots = await h.createLots([
    { lotNumber: "T-1", commercialFamily: "Cables", siteName: "Site A" },
    { lotNumber: "T-2", commercialFamily: "Pumps", siteName: "Site B" }
  ]);
  const pkg = await h.packageWithLots(seller, { number: 30, name: "Tagged package", lots, status: "active" });
  const base = `/api/v1/seller/packages/${pkg.id}/attachments`;

  await t.test("upload stores the same tags on every file, cleaned and deduped", async () => {
    const res = await seller.post(base, {
      form: h.fileForm({ kind: "drawing", visibility: "public", tags: JSON.stringify(["Cables", " cables ", "Site  A"]) }, [pdf("a.pdf"), pdf("b.pdf")])
    });
    assert.equal(res.status, 201);
    assert.deepEqual(
      res.data.map((a) => a.tags),
      [
        ["Cables", "Site A"],
        ["Cables", "Site A"]
      ]
    );
  });

  await t.test("tags are optional and editable; bad input is a field error", async () => {
    const [doc] = (await seller.post(base, { form: h.fileForm({ kind: "drawing", visibility: "public" }, [pdf("c.pdf")]) })).data;
    assert.deepEqual(doc.tags, []);
    const edited = await seller.patch(`/api/v1/seller/attachments/${doc.id}`, { json: { tags: ["Bombas", "BOMBAS"] } });
    assert.equal(edited.status, 200);
    assert.deepEqual(edited.data.tags, ["Bombas"]);
    const bad = await seller.patch(`/api/v1/seller/attachments/${doc.id}`, { json: { tags: ["x".repeat(61)] } });
    assert.equal(bad.status, 400);
    assert.equal(bad.data.error.details.field, "tags");
  });

  await t.test("suggestions bring the lots' family and site first, then the tags in use", async () => {
    const res = await seller.get(`/api/v1/seller/packages/${pkg.id}/attachment-tags`);
    assert.equal(res.status, 200);
    assert.deepEqual(res.data.items, ["Cables", "Pumps", "Site A", "Site B", "Bombas"]);
    const forLot = await seller.get(`/api/v1/seller/lots/${lots[1].id}/attachment-tags`);
    assert.deepEqual(forLot.data.items, ["Pumps", "Site B", "Bombas", "Cables", "Site A"]);
    assert.equal((await anon.get(`/api/v1/seller/packages/${pkg.id}/attachment-tags`)).status, 401);
  });

  await t.test("the public package page receives the tags, for the file filter", async () => {
    const detail = (await anon.get("/api/v1/catalog/packages/30")).data;
    assert.ok(detail.attachments.some((a) => a.tags.includes("Cables")));
  });
});
