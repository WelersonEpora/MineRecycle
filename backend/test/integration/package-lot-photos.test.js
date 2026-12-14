"use strict";

// Fotos dos lotes no pacote (ESP-11, decisões de 2026-12-11): capa com fallback para a primeira foto de lote, galeria
// com as fotos dos lotes na ordem do pacote, filtro, e nenhuma foto que o visitante não possa ver. Dados fictícios.
const test = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");
const h = require("./helpers");

const skip = !h.ENABLED && "needs a test database (npm run test:integration)";
const png = () => sharp({ create: { width: 400, height: 300, channels: 3, background: "#4a7" } }).png().toBuffer();

test("package lot photos", { skip }, async (t) => {
  const server = await h.startServer();
  t.after(async () => {
    await server.close();
    await h.cleanup();
  });
  await h.resetDatabase();
  const seller = await h.loggedInSeller(server.base);
  const anon = h.client(server.base);
  const upLot = async (lotId, fields = {}) =>
    (await seller.post(`/api/v1/seller/lots/${lotId}/attachments`, { form: h.fileForm({ kind: "photo", ...fields }, [{ name: "p.png", buffer: await png() }]) })).data[0];
  const upPkg = async (pkgId) =>
    (await seller.post(`/api/v1/seller/packages/${pkgId}/attachments`, { form: h.fileForm({ kind: "photo" }, [{ name: "p.png", buffer: await png() }]) })).data[0];

  const lots = await h.createLots([
    { lotNumber: "F-1", linkedSystem: "Water", commercialFamily: "Pumps" },
    { lotNumber: "F-2", linkedSystem: "Water", commercialFamily: "Motors" },
    { lotNumber: "F-3", linkedSystem: "Water", commercialFamily: "Pumps", status: "unavailable" }
  ]);
  // Ordem no pacote: F-2, F-1, F-3 (não a do nº).
  const pkg = await h.packageWithLots(seller, { number: 40, name: "Photo package", lots: [lots[1], lots[0], lots[2]], status: "active" });
  const f1a = await upLot(lots[0].id);
  const f1b = await upLot(lots[0].id);
  const f2 = await upLot(lots[1].id);
  const hidden = await upLot(lots[2].id); // lote indisponível
  const restricted = await upLot(lots[1].id, { visibility: "restricted" });

  const catalogCover = async () => (await anon.get("/api/v1/catalog/packages")).data.items.find((p) => p.number === 40).coverUrl;
  const pageLots = async (client, params = "") => (await client.get(`/api/v1/catalog/packages/40/lots${params}`)).data;

  await t.test("without package photos, the cover is the first lot photo, in the package order", async () => {
    assert.equal(await catalogCover(), `/api/v1/files/${f2.id}/thumb`);
    const sellerList = (await seller.get("/api/v1/seller/packages")).data;
    assert.equal((sellerList.items || sellerList).find((p) => p.number === 40).coverUrl, `/api/v1/files/${f2.id}/thumb`);
    assert.equal((await anon.get(`/api/v1/files/${f2.id}/thumb`)).status, 200);
  });

  await t.test("the gallery gets the lot photos in the package order, only what the visitor may see, with the origin", async () => {
    const r = await pageLots(anon);
    assert.deepEqual(r.lotPhotos.map((a) => a.id), [f2.id, f1a.id, f1b.id]);
    assert.equal(r.lotPhotoTotal, 3);
    assert.ok(r.lotPhotos.every((a) => a.origin === "lot" && a.lotId));
    assert.ok(!r.lotPhotos.some((a) => a.id === hidden.id || a.id === restricted.id));
    assert.equal((await anon.get(`/api/v1/files/${hidden.id}/thumb`)).status, 404);
    // O vendedor vê também o lote indisponível e a foto restrita.
    const s = await pageLots(seller);
    assert.deepEqual(s.lotPhotos.map((a) => a.id), [f2.id, restricted.id, f1a.id, f1b.id, hidden.id]);
  });

  await t.test("with a lot filter, only the photos of the filtered lots; the table sort does not change the order", async () => {
    const r = await pageLots(anon, "?family=Pumps&sort=lotNumber&order=desc");
    assert.deepEqual(r.lotPhotos.map((a) => a.id), [f1a.id, f1b.id]);
    assert.equal(r.lotPhotoTotal, 3);
    const none = await pageLots(anon, "?q=nothing-matches");
    assert.deepEqual(none.lotPhotos, []);
  });

  await t.test("the search also finds a lot by the tags and titles of its files, only the ones the visitor may see", async () => {
    // Decisão de 2026-12-14: a TAG da foto do lote filtra o lote; o lote achado traz todas as fotos dele.
    const tagged = await upLot(lots[0].id, { tags: JSON.stringify(["Catana"]) });
    const r = await pageLots(anon, "?q=catana");
    assert.deepEqual(r.items.map((l) => l.lotNumber), ["F-1"]);
    assert.deepEqual(r.lotPhotos.map((a) => a.id), [f1a.id, f1b.id, tagged.id]);
    // Título do arquivo (documento) vale como TAG.
    await seller.post(`/api/v1/seller/lots/${lots[1].id}/attachments`, {
      form: h.fileForm({ kind: "drawing", visibility: "public", title: "Manual Zephyr" }, [{ name: "m.pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") }])
    });
    assert.deepEqual((await pageLots(anon, "?q=zephyr")).items.map((l) => l.lotNumber), ["F-2"]);
    // TAG de arquivo restrito ou interno não acha o lote para quem não vê o arquivo; o vendedor acha.
    await upLot(lots[1].id, { visibility: "internal", tags: JSON.stringify(["Secretword"]) });
    await upLot(lots[0].id, { visibility: "restricted", tags: JSON.stringify(["Hushword"]) });
    assert.deepEqual((await pageLots(anon, "?q=secretword")).items, []);
    assert.deepEqual((await pageLots(anon, "?q=hushword")).items, []);
    assert.deepEqual((await pageLots(seller, "?q=secretword")).items.map((l) => l.lotNumber), ["F-2"]);
    assert.deepEqual((await pageLots(seller, "?q=hushword")).items.map((l) => l.lotNumber), ["F-1"]);
    // Os chips continuam só pelos dados do lote.
    assert.deepEqual((await pageLots(anon, "?q=catana&family=Motors")).items, []);
  });

  await t.test("with a package photo, it becomes the cover and comes first; lot photos still come after", async () => {
    const own = await upPkg(pkg.id);
    assert.equal(await catalogCover(), `/api/v1/files/${own.id}/thumb`);
    const detail = (await anon.get("/api/v1/catalog/packages/40")).data;
    assert.deepEqual(detail.attachments.map((a) => [a.id, a.origin]), [[own.id, "package"]]);
    assert.equal((await pageLots(anon)).lotPhotos.length, 4);
  });
});
