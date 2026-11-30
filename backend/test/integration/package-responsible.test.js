"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers");

const skip = !h.ENABLED && "needs a test database (npm run test:integration)";

// Responsável por pacote (decisão de 2026-11-26): contato público do usuário, responsável no pacote (um a um e em
// massa), contato mostrado na página do pacote e pedido do formulário já atribuído.
test("package responsible", { skip }, async (t) => {
  const server = await h.startServer();
  t.after(async () => {
    await server.close();
    await h.cleanup();
  });
  await h.resetDatabase();
  const admin = await h.loggedInSeller(server.base, { email: "admin@example.test", role: "admin" });
  const seller = await h.loggedInSeller(server.base, { email: "seller@example.test" });
  const anon = h.client(server.base);
  const { User, Inquiry } = require("../../src/models");
  const ana = await User.findOne({ where: { email: "seller@example.test" } });
  const adminUser = await User.findOne({ where: { email: "admin@example.test" } });

  await admin.put("/api/v1/seller/contact", { json: { email: "sales@example.test", whatsapp: "+55 11 90000-0000" } });
  const mk = async (number, json = {}) => {
    const lots = await h.createLots([{ lotNumber: `R-${number}` }]);
    return h.packageWithLots(admin, { number, name: `Pkg ${number}`, lots, status: "active", ...json });
  };
  const team = { source: "team", name: null, email: "sales@example.test", whatsapp: "5511900000000" };

  await t.test("own contact: separate from login email, validated, admin can also edit", async () => {
    const me = await seller.get("/api/v1/seller/me");
    assert.equal(me.data.email, "seller@example.test");
    assert.equal(me.data.contactEmail, null);
    assert.equal((await seller.put("/api/v1/seller/me/contact", { json: { contactWhatsapp: "12" } })).data.error.code, "WHATSAPP_INVALID");
    assert.equal((await seller.put("/api/v1/seller/me/contact", { json: { contactEmail: "nope" } })).data.error.code, "EMAIL_INVALID");
    const ok = await seller.put("/api/v1/seller/me/contact", { json: { contactEmail: "Ana@Example.test", contactWhatsapp: "+55 (11) 91111-1111" } });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.contactEmail, "ana@example.test");
    assert.equal(ok.data.contactWhatsapp, "5511911111111");
    assert.equal(ok.data.email, "seller@example.test");
    const byAdmin = await admin.patch(`/api/v1/seller/users/${ana.id}`, { json: { name: "Ana" } });
    assert.equal(byAdmin.data.contactEmail, "ana@example.test");
  });

  await t.test("team list is open to every seller and shows only active users", async () => {
    const list = await seller.get("/api/v1/seller/team");
    assert.equal(list.status, 200);
    assert.deepEqual(list.data.map((u) => u.id).sort(), [ana.id, adminUser.id].sort());
    assert.deepEqual(Object.keys(list.data[0]).sort(), ["id", "name"]);
  });

  await t.test("public page shows the responsible's contact, else the team's", async () => {
    const without = await mk(1);
    assert.deepEqual((await anon.get("/api/v1/catalog/packages/1")).data.contact, team);

    const withAna = await mk(2, { responsibleId: ana.id });
    assert.equal(withAna.responsibleId, ana.id);
    assert.deepEqual(withAna.responsible, { id: ana.id, name: "Ana", active: true, shown: true });
    const page = (await anon.get("/api/v1/catalog/packages/2")).data;
    assert.deepEqual(page.contact, { source: "responsible", name: "Ana", email: "ana@example.test", whatsapp: "5511911111111" });
    // O público não recebe o id nem o nome do responsável fora do contato.
    assert.equal(page.package.responsibleId, undefined);
    assert.equal(page.package.responsible, undefined);

    // Responsável sem contato preenchido: volta para a equipe.
    const withAdmin = await mk(3, { responsibleId: adminUser.id });
    assert.deepEqual((await anon.get("/api/v1/catalog/packages/3")).data.contact, team);
    assert.equal(withAdmin.responsible.shown, false);
    assert.ok(without && withAdmin);
  });

  await t.test("responsible must be an active user; the current one may stay when inactive", async () => {
    const p = await mk(4);
    const bad = await seller.patch(`/api/v1/seller/packages/${p.id}`, { json: { responsibleId: "00000000-0000-4000-8000-000000000000" } });
    assert.equal(bad.status, 400);
    assert.equal(bad.data.error.code, "RESPONSIBLE_INVALID");
    const other = await h.createSeller({ email: "bob@example.test" });
    const bob = await User.findOne({ where: { email: other.email } });
    await User.update({ contactEmail: "bob@example.test" }, { where: { id: bob.id } });
    assert.equal((await seller.patch(`/api/v1/seller/packages/${p.id}`, { json: { responsibleId: bob.id } })).status, 200);
    assert.equal((await anon.get("/api/v1/catalog/packages/4")).data.contact.source, "responsible");

    await admin.patch(`/api/v1/seller/users/${bob.id}`, { json: { active: false } });
    // Inativo: a página volta para a equipe, a área do vendedor mostra o responsável como inativo.
    assert.deepEqual((await anon.get("/api/v1/catalog/packages/4")).data.contact, team);
    const sellerView = (await seller.get(`/api/v1/seller/packages/${p.id}`)).data;
    assert.equal(sellerView.responsible.active, false);
    assert.equal(sellerView.responsible.shown, false);
    // Salvar o pacote com o mesmo responsável (inativo) continua aceito; trocar para ele não.
    assert.equal((await seller.patch(`/api/v1/seller/packages/${p.id}`, { json: { name: "Pkg 4b", responsibleId: bob.id } })).status, 200);
    const q = await mk(5);
    assert.equal((await seller.patch(`/api/v1/seller/packages/${q.id}`, { json: { responsibleId: bob.id } })).status, 400);
    // Vazio tira o responsável.
    assert.equal((await seller.patch(`/api/v1/seller/packages/${p.id}`, { json: { responsibleId: "" } })).data.responsibleId, null);
  });

  await t.test("bulk: sets and clears the responsible of several packages, sold included", async () => {
    const a = await mk(6);
    const b = await mk(7, { responsibleId: ana.id });
    const sold = await mk(8, { status: "sold" });
    const set = await seller.post("/api/v1/seller/packages/responsible", { json: { packageIds: [a.id, b.id, sold.id], responsibleId: ana.id } });
    assert.equal(set.status, 200);
    assert.equal(set.data.updated, 2);
    const listed = (await seller.get("/api/v1/seller/packages")).data.filter((p) => [a.id, b.id, sold.id].includes(p.id));
    assert.ok(listed.every((p) => p.responsible?.name === "Ana"));

    const clear = await seller.post("/api/v1/seller/packages/responsible", { json: { packageIds: [a.id, b.id], responsibleId: null } });
    assert.equal(clear.data.updated, 2);
    assert.equal((await seller.post("/api/v1/seller/packages/responsible", { json: { packageIds: [a.id], responsibleId: null } })).data.updated, 0);

    assert.equal((await seller.post("/api/v1/seller/packages/responsible", { json: { packageIds: [] } })).status, 400);
    const unknown = await seller.post("/api/v1/seller/packages/responsible", { json: { packageIds: ["00000000-0000-4000-8000-000000000000"], responsibleId: ana.id } });
    assert.equal(unknown.status, 400);
    assert.equal((await anon.post("/api/v1/seller/packages/responsible", { json: { packageIds: [a.id] } })).status, 401);
  });

  await t.test("form request is born assigned to the package responsible, still new", async () => {
    await mk(9, { responsibleId: ana.id });
    assert.equal((await anon.post("/api/v1/catalog/packages/9/inquiries", { json: { email: "buyer@example.test" } })).status, 201);
    const row = await Inquiry.findOne({ where: { packageName: "Pkg 9" } });
    assert.equal(row.assignedTo, ana.id);
    assert.equal(row.status, "new");

    // Sem responsável: ninguém.
    assert.equal((await anon.post("/api/v1/catalog/packages/1/inquiries", { json: { email: "buyer@example.test" } })).status, 201);
    assert.equal((await Inquiry.findOne({ where: { packageName: "Pkg 1" } })).assignedTo, null);

    // "Assumir" (o próprio responsável) passa a em atendimento.
    const taken = await seller.patch(`/api/v1/seller/inquiries/${row.id}`, { json: { assignedTo: "me" } });
    assert.equal(taken.data.status, "in_progress");
  });
});
