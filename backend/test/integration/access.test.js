"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");
const h = require("./helpers");

const skip = !h.ENABLED && "needs a test database (npm run test:integration)";
const DAY = 24 * 60 * 60 * 1000;

async function png() {
  return sharp({ create: { width: 900, height: 600, channels: 3, background: "#4a7" } }).png().toBuffer();
}

test("access links and attachment visibility", { skip }, async (t) => {
  const server = await h.startServer();
  t.after(async () => {
    await server.close();
    await h.cleanup();
  });
  await h.resetDatabase();
  const seller = await h.loggedInSeller(server.base);
  const anon = h.client(server.base);
  const { AccessLink, AccessLog } = require("../../src/models");
  const anm = await h.originId("ANM");

  // Cada pacote com um lote próprio (pacote sem lote em oferta não aparece no catálogo).
  const mk = async (number, status) => {
    const lots = await h.createLots([{ lotNumber: `L-${number}` }]);
    return h.packageWithLots(seller, { number, name: `Pkg ${number}`, originId: anm, lots, status });
  };
  const active = await mk(10, "active");
  const negotiating = await mk(11, "under_negotiation");
  const other = await mk(12, "under_negotiation");
  const draft = await mk(13, "draft");

  const uploadTo = async (pkgId, fields, file) =>
    (await seller.post(`/api/v1/seller/packages/${pkgId}/attachments`, { form: h.fileForm(fields, [file]) })).data[0];
  const photo = await uploadTo(active.id, { kind: "photo" }, { name: "IMG_1.jpg", buffer: await png() });
  const datasheet = await uploadTo(active.id, { kind: "datasheet", visibility: "restricted" }, { name: "ficha.pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") });
  const proposal = await uploadTo(active.id, { kind: "proposal", visibility: "public" }, { name: "proposta.pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") });
  const publicDoc = await uploadTo(active.id, { kind: "drawing", visibility: "public" }, { name: "layout.pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") });
  const internalDoc = await uploadTo(active.id, { kind: "list", visibility: "internal" }, { name: "planilha.pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") });
  const draftPhoto = await uploadTo(draft.id, { kind: "photo" }, { name: "d.png", buffer: await png() });
  const negotiatingDoc = await uploadTo(negotiating.id, { kind: "datasheet" }, { name: "n.pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") });

  await t.test("macro-enabled workbooks are accepted; unknown types get a stable code", async () => {
    const own = await mk(14, "draft");
    const xlsm = await uploadTo(own.id, { kind: "list", visibility: "internal" }, { name: "inventario.xlsm", buffer: Buffer.from("PK fictitious") });
    assert.equal(xlsm.mimeType, "application/vnd.ms-excel.sheet.macroEnabled.12");
    const res = await seller.post(`/api/v1/seller/packages/${own.id}/attachments`, {
      form: h.fileForm({ kind: "list" }, [{ name: "script.exe", buffer: Buffer.from("MZ") }])
    });
    assert.equal(res.status, 400);
    assert.equal(res.data.error.code, "ATTACHMENT_FILE_TYPE");
    assert.ok(res.data.error.details.allowed.includes(".xlsm"));
  });

  await t.test("photos get web and thumbnail versions; proposals are forced restricted", async () => {
    assert.equal(photo.visibility, "public");
    assert.ok(photo.webUrl && photo.thumbUrl);
    assert.ok(photo.width <= 1600);
    assert.equal(proposal.visibility, "restricted");
    const thumb = await anon.get(photo.thumbUrl);
    assert.equal(thumb.status, 200);
    assert.equal(thumb.headers.get("content-type"), "image/webp");
    const meta = await sharp(thumb.data).metadata();
    assert.deepEqual([meta.width, meta.height], [480, 360]);
  });

  await t.test("anonymous visitor sees only public attachments of public packages", async () => {
    const detail = (await anon.get("/api/v1/catalog/packages/10")).data;
    assert.equal(detail.access, "public");
    assert.deepEqual(detail.attachments.map((a) => a.id).sort(), [photo.id, publicDoc.id].sort());
    assert.equal(detail.restrictedCount, 2);
    assert.equal(detail.attachments.find((a) => a.id === photo.id).url, null);

    assert.equal((await anon.get(`/api/v1/files/${datasheet.id}/original`)).status, 404);
    assert.equal((await anon.get(`/api/v1/files/${proposal.id}/original`)).status, 404);
    assert.equal((await anon.get(`/api/v1/files/${photo.id}/original`)).status, 404);
    assert.equal((await anon.get(`/api/v1/files/${publicDoc.id}/original`)).status, 200);
    assert.equal((await anon.get(`/api/v1/files/${internalDoc.id}/original`)).status, 404);
    assert.equal((await anon.get(`/api/v1/files/${draftPhoto.id}/thumb`)).status, 404);
    // Em negociação: a página é pública e aparece na lista (ESP-07: sem a caixa).
    assert.equal((await anon.get("/api/v1/catalog/packages/11")).status, 200);
    assert.equal((await anon.get("/api/v1/catalog/packages/13")).status, 404);

    const list = (await anon.get("/api/v1/catalog/packages")).data.items.map((p) => p.number);
    assert.deepEqual(list, [10, 11, 12]);
  });

  await t.test("restricted files are never cached; seller reads everything", async () => {
    const res = await seller.get(`/api/v1/files/${datasheet.id}/original`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "private, no-store");
    assert.equal((await seller.get(`/api/v1/files/${draftPhoto.id}/original`)).status, 200);
    assert.equal((await seller.get(`/api/v1/files/${internalDoc.id}/original`)).status, 200);
    assert.equal((await seller.get("/api/v1/catalog/packages/10")).data.attachments.length, 5);
  });

  await t.test("draft packages cannot be shared", async () => {
    const res = await seller.post("/api/v1/seller/access-links", {
      json: { label: "Buyer", expiresAt: new Date(Date.now() + DAY).toISOString(), packageIds: [draft.id] }
    });
    assert.equal(res.status, 400);
    assert.equal(res.data.error.details.code, "package_not_available");
  });

  // Aguardando liberação (2026-12-17): montado, mas fora do catálogo; qualquer vendedor libera. Desde a ESP-19
  // (2026-12-18) entra no link do comprador, que vê lotes, fotos e documentos e pode pedir, sem o pacote ir ao catálogo.
  await t.test("packages awaiting release stay out of the catalog, but buyer links show them, until a seller activates them", async () => {
    const [lot] = await h.createLots(["L-AWAIT"]);
    const pkg = await h.packageWithLots(seller, { number: 30, name: "Awaiting", lots: [lot], status: "awaiting_release" });
    const sheet = await uploadTo(pkg.id, { kind: "datasheet", visibility: "restricted" }, { name: "a.pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") });
    const lotPhoto = (
      await seller.post(`/api/v1/seller/lots/${lot.id}/attachments`, { form: h.fileForm({ kind: "photo" }, [{ name: "a.png", buffer: await png() }]) })
    ).data[0];
    const listed = (await seller.get("/api/v1/seller/packages?status=awaiting_release")).data;
    assert.deepEqual(listed.map((p) => p.number), [30]);
    const offCatalog = async () => {
      assert.equal((await anon.get("/api/v1/catalog/packages/30")).status, 404);
      assert.ok(!(await anon.get("/api/v1/catalog/packages")).data.items.some((p) => p.number === 30));
      assert.equal((await anon.get(`/api/v1/files/${lotPhoto.id}/thumb`)).status, 404);
    };
    await offCatalog();

    const link = await seller.post("/api/v1/seller/access-links", {
      json: { label: "Buyer", expiresAt: new Date(Date.now() + DAY).toISOString(), packageIds: [pkg.id] }
    });
    assert.equal(link.status, 201);
    const awaitingBuyer = h.client(server.base);
    assert.equal((await awaitingBuyer.post("/api/v1/access/redeem", { json: { token: link.data.url.split("#")[1] } })).status, 204);
    assert.deepEqual((await awaitingBuyer.get("/api/v1/access/packages")).data.items.map((p) => p.number), [30]);
    const detail = (await awaitingBuyer.get("/api/v1/catalog/packages/30")).data;
    assert.equal(detail.access, "buyer");
    assert.equal(detail.canInquire, true);
    assert.equal((await awaitingBuyer.get(`/api/v1/files/${sheet.id}/original`)).status, 200);
    assert.equal((await awaitingBuyer.get(`/api/v1/files/${lotPhoto.id}/original`)).status, 200);
    const asked = await awaitingBuyer.post("/api/v1/catalog/packages/30/inquiries", { json: { email: "buyer@example.test" } });
    assert.equal(asked.status, 201);
    // Nem o envio nem os acessos mudam a situação nem põem o pacote no catálogo.
    assert.equal((await seller.get(`/api/v1/seller/packages/${pkg.id}`)).data.status, "awaiting_release");
    await offCatalog();
    // Pacote que volta a rascunho sai do link: o comprador não o alcança mais.
    await seller.put(`/api/v1/seller/packages/${pkg.id}/status`, { json: { status: "draft" } });
    assert.equal((await awaitingBuyer.get("/api/v1/catalog/packages/30")).status, 404);
    assert.equal((await awaitingBuyer.get(`/api/v1/files/${sheet.id}/original`)).status, 404);
    await seller.put(`/api/v1/seller/packages/${pkg.id}/status`, { json: { status: "awaiting_release" } });
    // Liberar: qualquer vendedor ativa.
    const released = await seller.put(`/api/v1/seller/packages/${pkg.id}/status`, { json: { status: "active" } });
    assert.equal(released.data.status, "active");
    assert.equal((await anon.get("/api/v1/catalog/packages/30")).status, 200);
    // Sai do caminho dos testes seguintes, que contam o catálogo.
    assert.equal((await seller.del(`/api/v1/seller/packages/${pkg.id}`)).status, 204);
  });

  await t.test("expiry must be in the future and within a year", async () => {
    const past = await seller.post("/api/v1/seller/access-links", {
      json: { label: "Buyer", expiresAt: new Date(Date.now() - DAY).toISOString(), packageIds: [active.id] }
    });
    assert.equal(past.status, 400);
    const far = await seller.post("/api/v1/seller/access-links", {
      json: { label: "Buyer", expiresAt: new Date(Date.now() + 400 * DAY).toISOString(), packageIds: [active.id] }
    });
    assert.equal(far.status, 400);
  });

  const created = (
    await seller.post("/api/v1/seller/access-links", {
      json: { label: "ACME Metals", buyerEmail: "buyer@acme.test", expiresAt: new Date(Date.now() + 7 * DAY).toISOString(), packageIds: [active.id, negotiating.id] }
    })
  ).data;
  const token = created.url.split("#")[1];

  await t.test("link URL carries the token in the fragment and the database stores only its hash", async () => {
    assert.match(created.url, /\/access#[A-Za-z0-9_-]{40,}$/);
    const row = await AccessLink.findByPk(created.id);
    assert.notEqual(row.tokenHash, token);
    assert.equal(row.tokenHash.length, 64);
    const listed = (await seller.get("/api/v1/seller/access-links")).data[0];
    assert.equal(listed.url, undefined);
  });

  const buyer = h.client(server.base);

  await t.test("invalid token is refused", async () => {
    const res = await buyer.post("/api/v1/access/redeem", { json: { token: "x".repeat(43) } });
    assert.equal(res.status, 401);
    assert.equal(res.data.error.code, "LINK_INVALID");
  });

  await t.test("buyer opens the link and sees restricted files of packages in scope", async () => {
    const res = await buyer.post("/api/v1/access/redeem", { json: { token } });
    assert.equal(res.status, 204);
    assert.ok(buyer.jar.has("mr_buyer"));

    const session = (await buyer.get("/api/v1/access/session")).data;
    assert.deepEqual(session.packages.map((p) => p.number), [10, 11]);
    // Filtros do link: sem a caixa de negociação; só os pacotes do link.
    const browse = (await buyer.get("/api/v1/access/packages")).data;
    assert.deepEqual(browse.items.map((p) => p.number), [10, 11]);
    assert.equal(browse.facets.level.all, 2);
    assert.deepEqual((await buyer.get("/api/v1/access/packages?level=family")).data.items, []);
    assert.equal((await anon.get("/api/v1/access/packages")).status, 401);

    const detail = (await buyer.get("/api/v1/catalog/packages/10")).data;
    assert.equal(detail.access, "buyer");
    assert.equal(detail.attachments.length, 4);
    // Interno (planilha original da importação): nem o comprador vê.
    assert.ok(!detail.attachments.some((a) => a.id === internalDoc.id));
    assert.equal((await buyer.get(`/api/v1/files/${internalDoc.id}/original`)).status, 404);
    assert.equal((await buyer.get(`/api/v1/files/${datasheet.id}/original`)).status, 200);
    assert.equal((await buyer.get(`/api/v1/files/${proposal.id}/original`)).status, 200);
    assert.equal((await buyer.get(`/api/v1/files/${photo.id}/original`)).status, 200);

    // Pacote em negociação: fora do catálogo, mas no escopo do link.
    assert.equal((await buyer.get("/api/v1/catalog/packages/11")).data.access, "buyer");
    assert.equal((await buyer.get(`/api/v1/files/${negotiatingDoc.id}/original`)).status, 200);
    // Fora do escopo: o 12 está em negociação e é público, então o comprador o vê como visitante.
    assert.equal((await buyer.get("/api/v1/catalog/packages/12")).data.access, "public");
    assert.equal((await buyer.get("/api/v1/catalog/packages/13")).status, 404);
    assert.equal((await buyer.get(`/api/v1/files/${draftPhoto.id}/thumb`)).status, 404);
    assert.ok(other.id);
  });

  await t.test("accesses are logged", async () => {
    const logs = (await seller.get(`/api/v1/seller/access-links/${created.id}/logs`)).data;
    const actions = logs.map((l) => l.action);
    assert.ok(actions.includes("open"));
    assert.ok(actions.includes("view_package"));
    assert.equal(actions.filter((a) => a === "download").length, 4);
    assert.ok(logs.some((l) => l.action === "download" && l.attachment?.kind === "proposal"));
    const listed = (await seller.get("/api/v1/seller/access-links")).data.find((l) => l.id === created.id);
    assert.equal(listed.accessCount, logs.length);
  });

  await t.test("changing the scope takes effect immediately", async () => {
    await seller.patch(`/api/v1/seller/access-links/${created.id}`, { json: { packageIds: [active.id] } });
    // O 11 saiu do link: continua público (em negociação), mas sem os arquivos restritos.
    assert.equal((await buyer.get("/api/v1/catalog/packages/11")).data.access, "public");
    assert.equal((await buyer.get(`/api/v1/files/${negotiatingDoc.id}/original`)).status, 404);
  });

  await t.test("an expired link stops working, even with the cookie already set", async () => {
    await AccessLink.update({ expiresAt: new Date(Date.now() - 1000) }, { where: { id: created.id } });
    assert.equal((await buyer.get(`/api/v1/files/${datasheet.id}/original`)).status, 404);
    assert.equal((await buyer.get("/api/v1/access/session")).status, 401);
    const again = await h.client(server.base).post("/api/v1/access/redeem", { json: { token } });
    assert.equal(again.status, 410);
    assert.equal(again.data.error.code, "LINK_EXPIRED");
  });

  await t.test("a revoked link stops working immediately", async () => {
    const link2 = (
      await seller.post("/api/v1/seller/access-links", {
        json: { label: "Second", expiresAt: new Date(Date.now() + DAY).toISOString(), packageIds: [active.id] }
      })
    ).data;
    const b2 = h.client(server.base);
    await b2.post("/api/v1/access/redeem", { json: { token: link2.url.split("#")[1] } });
    assert.equal((await b2.get(`/api/v1/files/${datasheet.id}/original`)).status, 200);
    const revoked = (await seller.post(`/api/v1/seller/access-links/${link2.id}/revoke`)).data;
    assert.equal(revoked.state, "revoked");
    assert.equal((await b2.get(`/api/v1/files/${datasheet.id}/original`)).status, 404);
    const again = await h.client(server.base).post("/api/v1/access/redeem", { json: { token: link2.url.split("#")[1] } });
    assert.equal(again.data.error.code, "LINK_REVOKED");
    assert.ok((await AccessLog.count()) > 0);
  });

  await t.test("sold packages never show publicly, but stay visible on the buyer's link", async () => {
    await seller.put(`/api/v1/seller/packages/${other.id}/status`, { json: { status: "sold" } });
    const list = (await anon.get("/api/v1/catalog/packages")).data.items.map((p) => p.number);
    assert.deepEqual(list, [10, 11]);
    assert.equal((await anon.get("/api/v1/catalog/packages/12")).status, 404);
    assert.equal((await anon.get(`/api/v1/files/${negotiatingDoc.id}/original`)).status, 404);

    const link = (
      await seller.post("/api/v1/seller/access-links", {
        json: { label: "Owner", expiresAt: new Date(Date.now() + 7 * DAY).toISOString(), packageIds: [other.id] }
      })
    ).data;
    const owner = h.client(server.base);
    assert.equal((await owner.post("/api/v1/access/redeem", { json: { token: link.url.split("#")[1] } })).status, 204);
    assert.deepEqual((await owner.get("/api/v1/access/packages")).data.items.map((p) => p.number), [12]);
  });

  await t.test("lot attachments follow the lot into every package, with the best access among them", async () => {
    const [lot] = await h.createLots([{ lotNumber: "L-SHARED", storage: "Erect", priority: 2, sheetPriority: 2 }]);
    const [hidden] = await h.createLots([{ lotNumber: "L-HIDDEN" }]);
    const upLot = async (lotId, fields, file) =>
      (await seller.post(`/api/v1/seller/lots/${lotId}/attachments`, { form: h.fileForm(fields, [file]) })).data[0];
    const lotPhoto = await upLot(lot.id, { kind: "photo" }, { name: "lot.png", buffer: await png() });
    const lotSheet = await upLot(lot.id, { kind: "datasheet", visibility: "restricted" }, { name: "lot.pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") });
    const hiddenPhoto = await upLot(hidden.id, { kind: "photo" }, { name: "h.png", buffer: await png() });
    assert.equal(lotPhoto.lotId, lot.id);
    assert.equal(lotPhoto.packageId, null);

    // O lote está num pacote ativo (público) e num rascunho; o outro só num rascunho.
    const shown = await h.packageWithLots(seller, { number: 20, name: "Shown", lots: [lot], status: "active" });
    await h.packageWithLots(seller, { number: 21, name: "Hidden", lots: [lot, hidden] });

    assert.equal((await anon.get(lotPhoto.thumbUrl)).status, 200);
    assert.equal((await anon.get(`/api/v1/files/${lotSheet.id}/original`)).status, 404);
    assert.equal((await anon.get(`/api/v1/files/${hiddenPhoto.id}/thumb`)).status, 404);
    const page = (await anon.get(`/api/v1/catalog/packages/20/lots/${lot.id}`)).data;
    assert.deepEqual(page.attachments.map((a) => a.id), [lotPhoto.id]);
    const row = (await anon.get("/api/v1/catalog/packages/20/lots")).data.items[0];
    assert.equal(row.attachmentCount, 1);
    assert.ok(row.coverUrl);
    // Armazenamento (2026-11-30): só a equipe vê, nem como critério de ordenação.
    assert.equal("storage" in row, false);
    assert.equal("storage" in page.lot, false);
    const sorted = (await anon.get("/api/v1/catalog/packages/20/lots?sort=storage")).data;
    assert.equal(sorted.items.length, 1);
    const sellerRow = (await seller.get(`/api/v1/seller/packages/${shown.id}/lots?sort=storage`)).data.items[0];
    assert.equal(sellerRow.storage, "Erect");
    // Prioridade (2026-12-17): também só a equipe, nem como ordenação.
    for (const field of ["priority", "sheetPriority", "priorityEditedAt"]) {
      assert.equal(field in row, false, field);
      assert.equal(field in page.lot, false, field);
    }
    assert.equal((await anon.get("/api/v1/catalog/packages/20/lots?sort=priority")).data.items.length, 1);
    assert.equal((await seller.get(`/api/v1/seller/packages/${shown.id}/lots?sort=priority`)).data.items[0].priority, 2);
    assert.equal("priority" in (await anon.get("/api/v1/catalog/packages/20")).data, false);
    // O mesmo lote não abre pelo pacote em rascunho.
    assert.equal((await anon.get(`/api/v1/catalog/packages/21/lots/${lot.id}`)).status, 404);

    // Comprador com o pacote no link: vê o restrito do lote, e o download fica registrado.
    const link = (
      await seller.post("/api/v1/seller/access-links", {
        json: { label: "Lots buyer", expiresAt: new Date(Date.now() + DAY).toISOString(), packageIds: [shown.id] }
      })
    ).data;
    const b3 = h.client(server.base);
    await b3.post("/api/v1/access/redeem", { json: { token: link.url.split("#")[1] } });
    const buyerPage = (await b3.get(`/api/v1/catalog/packages/20/lots/${lot.id}`)).data;
    assert.equal(buyerPage.attachments.length, 2);
    assert.equal("storage" in buyerPage.lot, false);
    assert.equal("priority" in buyerPage.lot, false);
    assert.equal((await b3.get(`/api/v1/files/${lotSheet.id}/original`)).status, 200);
    assert.equal((await b3.get(`/api/v1/files/${hiddenPhoto.id}/thumb`)).status, 404);
    const logs = (await seller.get(`/api/v1/seller/access-links/${link.id}/logs`)).data;
    assert.ok(logs.some((l) => l.action === "download" && l.attachment?.kind === "datasheet" && l.package?.number === 20));
    // O vendedor lê tudo.
    assert.equal((await seller.get(`/api/v1/files/${hiddenPhoto.id}/original`)).status, 200);
  });

  await t.test("package lots: family and site chips, counted over what the visitor sees", async () => {
    const lots = await h.createLots([
      { lotNumber: "F-1", commercialFamily: "Pumps", siteName: "North" },
      { lotNumber: "F-2", commercialFamily: "Pumps", siteName: "South" },
      { lotNumber: "F-3", commercialFamily: "Valves", siteName: "North" },
      { lotNumber: "F-5", commercialFamily: null, siteName: "North" },
      { lotNumber: "F-4", commercialFamily: "Cranes", siteName: "East", status: "unavailable" }
    ]);
    await h.packageWithLots(seller, { number: 30, name: "Mixed", lots, status: "active" });
    const get = async (qs) => (await anon.get(`/api/v1/catalog/packages/30/lots${qs}`)).data;

    const all = await get("");
    assert.equal(all.total, 4);
    // Fora da venda não aparece nem nas contagens; sem família vira "-", no fim.
    assert.deepEqual(all.facets.family, {
      all: 4,
      options: [{ value: "Pumps", count: 2 }, { value: "Valves", count: 1 }, { value: "-", count: 1 }]
    });
    assert.deepEqual(all.facets.site.options.map((o) => o.value), ["North", "South"]);
    assert.deepEqual((await get("?family=-")).items.map((l) => l.lotNumber), ["F-5"]);

    const pumps = await get("?family=Pumps");
    assert.deepEqual(pumps.items.map((l) => l.lotNumber).sort(), ["F-1", "F-2"]);
    assert.equal(pumps.facets.family.all, 4);
    assert.deepEqual(pumps.facets.site, { all: 2, options: [{ value: "North", count: 1 }, { value: "South", count: 1 }] });
    assert.deepEqual((await get("?family=Pumps&site=North")).items.map((l) => l.lotNumber), ["F-1"]);
    // A busca acha pelo site e pela família.
    assert.deepEqual((await get("?q=south")).items.map((l) => l.lotNumber), ["F-2"]);
    assert.deepEqual((await get("?q=valv")).items.map((l) => l.lotNumber), ["F-3"]);
    assert.equal((await get("?q=cranes")).total, 0);
  });

  await t.test("deactivated seller loses access at once", async () => {
    const admin = await h.loggedInSeller(server.base, { email: "admin@example.test", role: "admin" });
    const users = (await admin.get("/api/v1/seller/users")).data;
    const s = users.find((u) => u.email === "seller@example.test");
    await admin.patch(`/api/v1/seller/users/${s.id}`, { json: { active: false } });
    assert.equal((await seller.get("/api/v1/seller/packages")).status, 401);
  });
});
