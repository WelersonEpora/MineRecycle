"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers");

const skip = !h.ENABLED && "needs a test database (npm run test:integration)";
const DAY = 24 * 60 * 60 * 1000;
const in30 = () => new Date(Date.now() + 30 * DAY).toISOString();

// Planilha de acompanhamento fictícia (formato da do cliente).
function salesMap() {
  const XLSX = require("xlsx");
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ["Package", "Company", "Contact", "VISIT", "Proposal received", "Best Offer R$", "NDA", "CT", "OBs", "Status"],
      ["Pumps", "Kappa Metais", "Kátia", true, true, 1000, true, true, "Offer by kg", ""],
      ["", "Lambda Sucatas", "Luís", false, false, "", false, false, "waiting response", ""],
      ["", "Lambda Sucatas Ltda", "", false, false, "", false, false, "", "Declined"],
      ["Unknown block", "Mu Trading", "", false, false, "", false, false, "", ""]
    ]),
    "P1"
  );
  const summary = XLSX.utils.aoa_to_sheet([
    ["Category", "Package", "# Offers", "Estimate USD", "Replacement Value USD *", "Approval of Recommendation", "Estimated completion of sale", "Original Sales Plan", "Status", "Next Steps"],
    [1, "Pipes", 0, 112000, 50000, "", "6-Dec-26", "9-Oct-26", "Waiting visits", "Call buyers"],
    ["", "", "", 112000, 50000]
  ]);
  summary.D2.z = '"R$" #,##0';
  XLSX.utils.book_append_sheet(wb, summary, "Summary");
  // Etapa 2b: plano do topo da P3 (preço pedido e formas de venda) e a matriz de preços por kg.
  const p3 = XLSX.utils.aoa_to_sheet([
    ["Package", "Asking Price EUR", "Complete package", "Components and materials", "Closed gate", "Subpackages", "Comments"],
    ["Pipes", 200000, "Likelly", "Medium", "Hard to sell", "Valves, fittings", "Sell by kg"],
    ["", 200000]
  ]);
  p3.B2.z = '"€" #,##0';
  XLSX.utils.book_append_sheet(wb, p3, "P3");
  const matrix = XLSX.utils.aoa_to_sheet([
    ["", "Nu Reciclagem", "Xi Ferro"],
    ["Pumps", 2.5, ""]
  ]);
  matrix.B2.z = '"R$" #,##0.00';
  XLSX.utils.book_append_sheet(wb, matrix, "Support Facilities");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
}

test("buyer companies, package funnel, company links and the sales map import", { skip }, async (t) => {
  const server = await h.startServer();
  t.after(async () => {
    await server.close();
    await h.cleanup();
  });
  await h.resetDatabase();
  const seller = await h.loggedInSeller(server.base);
  const anon = h.client(server.base);
  const api = "/api/v1/seller";

  const lots = await h.createLots(["F-1", "F-2", "F-3"]);
  const pumps = await h.packageWithLots(seller, { number: 21, name: "Pumps", lots: [lots[0]], status: "active" });
  const pipes = await h.packageWithLots(seller, { number: 22, name: "Pipes", lots: [lots[1]], status: "active" });

  let rm;
  await t.test("companies: unique name (case and accents ignored); only the team sees them", async () => {
    const created = await seller.post(`${api}/buyers`, { json: { name: "Recicla Metais", email: "joana@recicla.example", ndaStatus: "signed", ndaDate: "2026-12-02" } });
    assert.equal(created.status, 201);
    rm = created.data;
    assert.equal(rm.ndaStatus, "signed");
    const dup = await seller.post(`${api}/buyers`, { json: { name: "RECICLA  metais" } });
    assert.equal(dup.status, 409);
    assert.equal(dup.data.error.code, "COMPANY_NAME_TAKEN");
    // NDA "nenhum" apaga a data.
    const none = await seller.patch(`${api}/buyers/${rm.id}`, { json: { ndaStatus: "none" } });
    assert.equal(none.data.ndaDate, null);
    await seller.patch(`${api}/buyers/${rm.id}`, { json: { ndaStatus: "signed", ndaDate: "2026-12-02" } });
    assert.equal((await anon.get(`${api}/buyers`)).status, 401);
  });

  let oppId;
  await t.test("a company enters the package funnel as Mapped; a recorded contact makes it Contacted", async () => {
    const funnel = (await seller.post(`${api}/packages/${pumps.id}/buyers`, { json: { companyIds: [rm.id] } })).data;
    assert.equal(funnel.rows.length, 1);
    assert.equal(funnel.rows[0].stage, "mapped");
    assert.equal(funnel.counts.mapped, 1);
    oppId = funnel.rows[0].id;
    // Adicionar de novo não duplica.
    assert.equal((await seller.post(`${api}/packages/${pumps.id}/buyers`, { json: { companyIds: [rm.id] } })).data.rows.length, 1);
    const after = (await seller.post(`${api}/opportunities/${oppId}/contacts`, { json: { text: "Phone call", on: "2026-12-10" } })).data;
    assert.equal(after.stage, "contacted");
    assert.equal(after.lastContactOn, "2026-12-10");
    assert.deepEqual(after.events.map((e) => e.kind), ["stage", "contact", "stage"]);
    assert.equal((await seller.get(`${api}/packages/${pumps.id}`)).data.buyerCount, 1);
  });

  let token;
  await t.test("a company link marks Link sent in each of its packages (creating the row when needed)", async () => {
    const link = await seller.post(`${api}/access-links`, { json: { companyId: rm.id, expiresAt: in30(), packageIds: [pumps.id, pipes.id] } });
    assert.equal(link.status, 201);
    assert.equal(link.data.label, "Recicla Metais");
    assert.equal(link.data.buyerEmail, "joana@recicla.example");
    assert.equal(link.data.company.name, "Recicla Metais");
    token = link.data.url.split("#")[1];
    const pumpsRow = (await seller.get(`${api}/packages/${pumps.id}/buyers`)).data.rows[0];
    assert.equal(pumpsRow.stage, "link_sent");
    assert.equal(pumpsRow.link.latest.state, "valid");
    const pipesRow = (await seller.get(`${api}/packages/${pipes.id}/buyers`)).data.rows[0];
    assert.equal(pipesRow.stage, "link_sent");
    const events = (await seller.get(`${api}/opportunities/${pipesRow.id}`)).data.events;
    assert.equal(events[0].bySystem, true);
    assert.equal((await seller.get(`${api}/access-links?companyId=${rm.id}`)).data.length, 1);
  });

  await t.test("opening the package through the link marks Viewed; a closed row is never touched", async () => {
    const buyer = h.client(server.base);
    assert.equal((await buyer.post("/api/v1/access/redeem", { json: { token } })).status, 204);
    assert.equal((await buyer.get("/api/v1/catalog/packages/21")).status, 200);
    const row = (await seller.get(`${api}/packages/${pumps.id}/buyers`)).data.rows[0];
    assert.equal(row.stage, "viewed");
    assert.equal(row.views.count, 1);

    const pipesRow = (await seller.get(`${api}/packages/${pipes.id}/buyers`)).data.rows[0];
    await seller.patch(`${api}/opportunities/${pipesRow.id}`, { json: { stage: "declined" } });
    await buyer.get("/api/v1/catalog/packages/22");
    assert.equal((await seller.get(`${api}/packages/${pipes.id}/buyers`)).data.rows[0].stage, "declined");
  });

  await t.test("the seller moves the stage; a new link never moves it back; a visit date sets Visited", async () => {
    const visited = (await seller.patch(`${api}/opportunities/${oppId}`, { json: { visitedOn: "2026-12-12" } })).data;
    assert.equal(visited.visited, true);
    assert.equal(visited.stage, "visited");
    await seller.patch(`${api}/opportunities/${oppId}`, { json: { stage: "proposal", nextStep: "Compare offers" } });
    await seller.post(`${api}/access-links`, { json: { companyId: rm.id, expiresAt: in30(), packageIds: [pumps.id] } });
    const row = (await seller.get(`${api}/opportunities/${oppId}`)).data;
    assert.equal(row.stage, "proposal");
    assert.equal(row.nextStep, "Compare offers");
    assert.equal((await seller.patch(`${api}/opportunities/${oppId}`, { json: { stage: "bogus" } })).status, 400);
  });

  await t.test("putting a company on an old link marks Link sent, and Viewed where the link was already used", async () => {
    const other = (await seller.post(`${api}/buyers`, { json: { name: "Ferro Norte" } })).data;
    const old = (await seller.post(`${api}/access-links`, { json: { label: "Old link", expiresAt: in30(), packageIds: [pumps.id, pipes.id] } })).data;
    assert.equal(old.company, null);
    // Antes de ter empresa, o comprador abriu só o pacote 22 (Pipes).
    const buyer = h.client(server.base);
    await buyer.post("/api/v1/access/redeem", { json: { token: old.url.split("#")[1] } });
    await buyer.get("/api/v1/catalog/packages/22");
    await seller.patch(`${api}/access-links/${old.id}`, { json: { companyId: other.id } });
    const stageIn = async (pkgId) => (await seller.get(`${api}/packages/${pkgId}/buyers`)).data.rows.find((r) => r.company.id === other.id);
    assert.equal((await stageIn(pumps.id)).stage, "link_sent");
    const pipesRow = await stageIn(pipes.id);
    assert.equal(pipesRow.stage, "viewed");
    assert.equal(pipesRow.views.count, 1);
  });

  await t.test("sales dashboard: one row per package (on sale or with companies) and one per company in a package", async () => {
    assert.equal((await anon.get(`${api}/sales-dashboard`)).status, 401);
    const draft = await h.packageWithLots(seller, { number: 23, name: "Draft, no buyers", lots: [lots[2]], status: "draft" });
    const d = (await seller.get(`${api}/sales-dashboard`)).data;
    assert.ok(!d.packages.some((p) => p.id === draft.id));
    const pipesRow = d.packages.find((p) => p.id === pipes.id);
    assert.equal(pipesRow.number, 22);
    assert.ok(pipesRow.companies >= 2);
    assert.ok(pipesRow.linked >= 1 && pipesRow.viewed >= 1);
    assert.equal(pipesRow.stages.total, pipesRow.companies);
    const ferro = d.rows.find((r) => r.company.name === "Ferro Norte" && r.package.id === pipes.id);
    assert.equal(ferro.stage, "viewed");
    assert.equal(ferro.hasLink, true);
    assert.equal(ferro.views.count, 1);
    assert.equal(d.totals.packages, d.packages.length);
    assert.equal(d.totals.companies, new Set(d.rows.map((r) => r.company.id)).size);
    assert.ok(d.totals.recentLinks >= 1);
  });

  await t.test("sale plan and exchange rates: the team sees values in the dashboard, the public never does", async () => {
    assert.equal((await seller.get(`${api}/packages/${pumps.id}/sale-plan`)).data.exists, false);
    assert.equal((await anon.get(`${api}/packages/${pumps.id}/sale-plan`)).status, 401);
    assert.equal((await seller.put(`${api}/exchange-rates`, { json: { usdBrl: 0, eurUsd: 1.15 } })).status, 400);
    const rates = (await seller.put(`${api}/exchange-rates`, { json: { usdBrl: 5.6, eurUsd: 1.15 } })).data;
    assert.equal(rates.usdBrl, 5.6);
    assert.ok(rates.updatedBy?.name);
    assert.equal((await seller.put(`${api}/packages/${pumps.id}/sale-plan`, { json: { estimate: { amount: 10, currency: "GBP" } } })).status, 400);
    const plan = (
      await seller.put(`${api}/packages/${pumps.id}/sale-plan`, {
        json: { estimate: { amount: "56000", currency: "BRL" }, replacement: { amount: 20000, currency: "USD" }, plannedOn: "2026-10-09", expectedOn: "2026-12-06", statusNote: "Offers received" }
      })
    ).data;
    assert.equal(plan.exists, true);
    assert.deepEqual(plan.estimate, { amount: 56000, currency: "BRL", usd: 10000 });
    assert.equal(plan.delayDays, 58);
    assert.ok(plan.updatedBy?.name);
    // Só o que veio muda.
    const next = (await seller.put(`${api}/packages/${pumps.id}/sale-plan`, { json: { nextStep: "Visit on Monday" } })).data;
    assert.equal(next.statusNote, "Offers received");
    assert.equal(next.nextStep, "Visit on Monday");

    const d = (await seller.get(`${api}/sales-dashboard`)).data;
    assert.equal(d.rates.usdBrl, 5.6);
    assert.equal(d.packages.find((p) => p.id === pumps.id).plan.estimate.usd, 10000);
    // O público e o comprador nunca recebem valores do plano.
    const pub = JSON.stringify((await anon.get("/api/v1/catalog/packages/21")).data);
    assert.ok(!/56000|estimate|replacement|exchange/i.test(pub));
  });

  await t.test("proposals: versions, total by the reference quantity, best offer and offer over estimate; never public", async () => {
    const plan = (
      await seller.put(`${api}/packages/${pumps.id}/sale-plan`, {
        json: { reference: { quantity: 2, unit: "t" }, asking: { amount: 1000, currency: "EUR" }, options: { complete: { chance: "likely", comment: "By kg" } } }
      })
    ).data;
    assert.deepEqual(plan.reference, { quantity: 2, unit: "t" });
    assert.deepEqual(plan.asking, { amount: 1000, currency: "EUR", usd: 1150 });
    assert.deepEqual(plan.options.complete, { chance: "likely", comment: "By kg" });
    assert.equal(plan.estimate.amount, 56000); // o resto do plano não muda
    assert.equal((await seller.put(`${api}/packages/${pumps.id}/sale-plan`, { json: { options: { complete: { chance: "sure" } } } })).status, 400);

    // Preço por unidade sem unidade, valor fechado com quantidade: recusados.
    assert.equal((await seller.post(`${api}/opportunities/${oppId}/proposals`, { json: { priceType: "unit", amount: 10, currency: "BRL" } })).status, 400);
    assert.equal((await seller.post(`${api}/opportunities/${oppId}/proposals`, { json: { priceType: "lump_sum", amount: "", currency: "BRL" } })).status, 400);

    const v1 = await seller.post(`${api}/opportunities/${oppId}/proposals`, {
      json: { priceType: "unit", amount: "26.5", currency: "BRL", unit: "kg", receivedOn: "2026-12-14", taxesBy: "buyer", terms: "Buyer loads" }
    });
    assert.equal(v1.status, 201);
    assert.equal(v1.data.proposals[0].version, 1);
    assert.deepEqual(v1.data.proposals[0].total, { amount: 53000, currency: "BRL", quantity: 2000, unit: "kg", fromReference: true, usd: 9464.29 });
    assert.equal(v1.data.lastContactOn, "2026-12-14");
    assert.deepEqual(v1.data.reference, { quantity: 2, unit: "t" });
    const v2 = (await seller.post(`${api}/opportunities/${oppId}/proposals`, { json: { priceType: "lump_sum", amount: 84000, currency: "BRL", scope: "partial", scopeNote: "Without lot F-9" } })).data;
    assert.deepEqual(v2.proposals.map((p) => p.version), [2, 1]);
    assert.equal(v2.proposal.version, 2);
    assert.ok(v2.events.some((e) => e.kind === "proposal" && e.text === "v2"));

    // Outra empresa, por tonelada em dólar: entra em "Proposta recebida" e tem a melhor oferta.
    const ferro = (await seller.get(`${api}/packages/${pumps.id}/buyers`)).data.rows.find((r) => r.company.name === "Ferro Norte");
    assert.equal(ferro.stage, "link_sent");
    const fp = (await seller.post(`${api}/opportunities/${ferro.id}/proposals`, { json: { priceType: "unit", amount: 10000, currency: "USD", unit: "t" } })).data;
    assert.equal(fp.stage, "proposal");
    let row = (await seller.get(`${api}/sales-dashboard`)).data.packages.find((p) => p.id === pumps.id);
    assert.equal(row.offers, 2);
    assert.equal(row.bestOffer.company.name, "Ferro Norte");
    assert.equal(row.bestOffer.usd, 20000);
    assert.equal(row.offerRatio, 2);

    // Quem recusou não conta para a melhor oferta.
    await seller.patch(`${api}/opportunities/${ferro.id}`, { json: { stage: "declined" } });
    const d = (await seller.get(`${api}/sales-dashboard`)).data;
    row = d.packages.find((p) => p.id === pumps.id);
    assert.equal(row.bestOffer.company.name, "Recicla Metais");
    assert.equal(row.bestOffer.amount, 84000);
    assert.equal(row.bestOffer.usd, 15000);
    assert.equal(row.offerRatio, 1.5);
    assert.ok(d.totals.bestOffersUsd >= 15000);
    assert.equal(d.rows.find((r) => r.id === oppId).proposal.version, 2);
    const funnelRow = (await seller.get(`${api}/packages/${pumps.id}/buyers`)).data.rows.find((r) => r.id === oppId);
    assert.equal(funnelRow.proposal.total.amount, 84000);
    assert.equal((await seller.get(`${api}/buyers/${rm.id}`)).data.opportunities.find((o) => o.id === oppId).proposal.count, 2);

    // Corrigir e excluir uma versão.
    const p1 = v2.proposals.find((p) => p.version === 1);
    const fixed = (await seller.put(`${api}/proposals/${p1.id}`, { json: { priceType: "unit", amount: 27, currency: "BRL", unit: "kg", quantity: 1000 } })).data;
    assert.equal(fixed.proposals.find((p) => p.version === 1).total.amount, 27000);
    const left = (await seller.del(`${api}/proposals/${fp.proposals[0].id}`)).data;
    assert.equal(left.proposals.length, 0);
    assert.equal((await seller.del(`${api}/proposals/${fp.proposals[0].id}`)).status, 404);

    // Nada disso sai para o público.
    assert.equal((await anon.post(`${api}/opportunities/${oppId}/proposals`, { json: {} })).status, 401);
    const pub = JSON.stringify((await anon.get("/api/v1/catalog/packages/21")).data);
    assert.ok(!/84000|53000|proposal|asking|reference/i.test(pub));
  });

  await t.test("contract draft: sent then agreed, with dates and history; shown with the NDA in the dashboard rows", async () => {
    const start = (await seller.get(`${api}/opportunities/${oppId}`)).data;
    assert.deepEqual(start.contract, { status: "none", sentOn: null, agreedOn: null });
    const sent = (await seller.patch(`${api}/opportunities/${oppId}`, { json: { contract: { status: "sent", sentOn: "2026-12-15" } } })).data;
    assert.deepEqual(sent.contract, { status: "sent", sentOn: "2026-12-15", agreedOn: null });
    assert.equal(sent.events[0].kind, "contract");
    assert.equal(sent.events[0].text, "sent");
    const agreed = (await seller.patch(`${api}/opportunities/${oppId}`, { json: { contract: { status: "agreed", agreedOn: "2026-12-18" } } })).data;
    assert.deepEqual(agreed.contract, { status: "agreed", sentOn: "2026-12-15", agreedOn: "2026-12-18" });
    assert.equal((await seller.patch(`${api}/opportunities/${oppId}`, { json: { contract: { status: "signed" } } })).status, 400);
    const row = (await seller.get(`${api}/sales-dashboard`)).data.rows.find((r) => r.id === oppId);
    assert.equal(row.contract.status, "agreed");
    assert.equal(row.company.ndaStatus, "signed");
    assert.equal(row.company.ndaDate, "2026-12-02");
    assert.equal((await seller.get(`${api}/packages/${pumps.id}/buyers`)).data.rows.find((r) => r.id === oppId).contract.status, "agreed");
    // Voltar a "não enviada" limpa as datas.
    const cleared = (await seller.patch(`${api}/opportunities/${oppId}`, { json: { contract: { status: "none" } } })).data;
    assert.deepEqual(cleared.contract, { status: "none", sentOn: null, agreedOn: null });
    assert.ok(!/contract|agreed/i.test(JSON.stringify((await anon.get("/api/v1/catalog/packages/21")).data)));
  });

  await t.test("proposal documents: kept with the proposal version, only sellers download, removed with it", async () => {
    const pdf = { name: "Proposta Kappa.pdf", buffer: Buffer.from("%PDF-1.4\nvalor 84000\n%%EOF") };
    const v = (await seller.post(`${api}/opportunities/${oppId}/proposals`, { json: { priceType: "lump_sum", amount: 90000, currency: "BRL" } })).data;
    const prop = v.proposals[0];
    assert.deepEqual(prop.documents, []);
    const up = await seller.post(`${api}/proposals/${prop.id}/documents`, { form: h.fileForm({ visibility: "public", kind: "photo" }, [pdf, { name: "email.eml", buffer: Buffer.from("Subject: offer") }]) });
    assert.equal(up.status, 201);
    const docs = up.data.proposals.find((p) => p.id === prop.id).documents;
    assert.equal(docs.length, 2);
    // Sempre interno e com tipo próprio, peça o que pedir.
    assert.ok(docs.every((d) => d.visibility === "internal" && d.kind === "buyer_proposal" && d.proposalId === prop.id && !d.packageId));
    const [doc] = docs;
    // Tipo fora da lista: recusado.
    const bad = await seller.post(`${api}/proposals/${prop.id}/documents`, { form: h.fileForm({}, [{ name: "x.html", buffer: Buffer.from("<b>") }]) });
    assert.equal(bad.data.error.code, "ATTACHMENT_FILE_TYPE");

    // Só o vendedor baixa; o comprador com link do pacote e o público recebem 404.
    assert.equal((await seller.get(doc.url)).status, 200);
    const buyer = h.client(server.base);
    await buyer.post("/api/v1/access/redeem", { json: { token } });
    assert.equal((await buyer.get("/api/v1/catalog/packages/21")).status, 200);
    assert.equal((await buyer.get(doc.url)).status, 404);
    assert.equal((await anon.get(doc.url)).status, 404);
    // Não aparece no pacote (nem para o vendedor, nem pelo link) e não conta nos arquivos dele.
    assert.ok(!JSON.stringify((await buyer.get("/api/v1/catalog/packages/21")).data).includes(doc.id));
    assert.ok(!JSON.stringify((await seller.get(`${api}/packages/${pumps.id}/attachments`)).data).includes(doc.id));
    // Visibilidade e tipo não mudam; o título sim.
    const patched = (await seller.patch(`${api}/attachments/${doc.id}`, { json: { visibility: "public", kind: "datasheet", title: "Signed offer" } })).data;
    assert.deepEqual([patched.visibility, patched.kind, patched.title], ["internal", "buyer_proposal", "Signed offer"]);
    assert.equal((await anon.get(doc.url)).status, 404);

    // Excluir um documento; depois, a versão leva o outro junto, com o arquivo.
    const filesOf = () => h.listFiles(process.env.STORAGE_DIR).filter((k) => k.startsWith(`proposals/${prop.id}/`));
    assert.equal(filesOf().length, 2);
    assert.equal((await seller.del(`${api}/attachments/${doc.id}`)).status, 204);
    assert.equal(filesOf().length, 1);
    const after = (await seller.del(`${api}/proposals/${prop.id}`)).data;
    assert.ok(!after.proposals.some((p) => p.id === prop.id));
    assert.equal(filesOf().length, 0);
    assert.equal((await seller.post(`${api}/proposals/${prop.id}/documents`, { form: h.fileForm({}, [pdf]) })).data.error.code, "PROPOSAL_NOT_FOUND");
  });

  await t.test("a package with a funnel and a company in use cannot be deleted", async () => {
    const res = await seller.del(`${api}/packages/${pumps.id}`);
    assert.equal(res.status, 409);
    assert.equal(res.data.error.code, "PACKAGE_HAS_BUYERS");
    const inUse = await seller.del(`${api}/buyers/${rm.id}`);
    assert.equal(inUse.data.error.code, "COMPANY_IN_USE");
    const spare = (await seller.post(`${api}/buyers`, { json: { name: "Spare Co" } })).data;
    assert.equal((await seller.del(`${api}/buyers/${spare.id}`)).status, 204);
    const company = (await seller.get(`${api}/buyers/${rm.id}`)).data;
    assert.equal(company.opportunities.length, 2);
    assert.equal(company.links.length, 2);
    const list = (await seller.get(`${api}/buyers`)).data.find((c) => c.id === rm.id);
    assert.equal(list.packageCount, 2);
    assert.equal(list.bestStage, undefined); // a etapa é da empresa em cada pacote, não da empresa
  });

  await t.test("sales map import: admin only, preview with divergences, commit once, re-run adds nothing", async () => {
    const file = { field: "file", name: "sales-map.xlsx", buffer: salesMap() };
    assert.equal((await seller.post(`${api}/sales-map-imports`, { form: h.fileForm({}, [file]) })).status, 403);
    const admin = await h.loggedInSeller(server.base, { email: "admin@example.test", role: "admin" });
    const start = await admin.post(`${api}/sales-map-imports`, { form: h.fileForm({}, [file]) });
    assert.equal(start.status, 201);
    const p = start.data;
    assert.equal(p.packages.find((x) => x.name === "Pumps").packageId, pumps.id);
    assert.ok(p.divergences.items.some((d) => d.code === "PACKAGE_UNMAPPED" && d.package === "Unknown block"));
    const same = p.divergences.items.find((d) => d.code === "POSSIBLE_SAME_COMPANY");
    assert.ok(same);

    // Juntar as duas Lambda e mandar o bloco desconhecido para "Pipes".
    const body = { packages: { "unknown block": pipes.id }, sameCompanies: [[same.a.key, same.b.key]] };
    const preview = (await admin.post(`${api}/sales-map-imports/${p.importId}/preview`, { json: body })).data;
    assert.equal(preview.summary.companiesNew, 4);
    assert.ok(preview.divergences.items.some((d) => d.code === "UNIT_PRICES_PER_KG"));
    assert.equal((await admin.post(`${api}/sales-map-imports/${p.importId}/commit`, { json: { ...body, fingerprint: "stale" } })).data.error.code, "IMPORT_STALE");
    const done = await admin.post(`${api}/sales-map-imports/${p.importId}/commit`, { json: { ...body, fingerprint: preview.fingerprint } });
    assert.equal(done.status, 200);
    assert.equal(done.data.summary.opportunitiesNew, 4);
    assert.equal(done.data.summary.plansNew, 1);
    assert.equal(done.data.summary.proposalsNew, 2);
    const pipesPlan = (await seller.get(`${api}/packages/${pipes.id}/sale-plan`)).data;
    assert.deepEqual(pipesPlan.estimate, { amount: 112000, currency: "BRL", usd: 20000 });
    assert.equal(pipesPlan.expectedOn, "2026-12-06");
    assert.equal(pipesPlan.nextStep, "Call buyers");
    // O topo da P3 entra no plano criado pelo resumo.
    assert.deepEqual(pipesPlan.asking, { amount: 200000, currency: "EUR", usd: 230000 });
    assert.deepEqual(pipesPlan.options.components, { chance: "medium", comment: "Valves, fittings" });
    assert.equal(pipesPlan.optionsNote, "Sell by kg");
    // Fase do pacote pela "Category" do Summary (o pacote não tinha fase); só a equipe vê.
    assert.equal((await seller.get(`${api}/packages/${pipes.id}`)).data.phase, 1);
    assert.equal("phase" in (await anon.get("/api/v1/catalog/packages/22")).data, false);

    const funnel = (await seller.get(`${api}/packages/${pumps.id}/buyers`)).data.rows;
    const kappa = funnel.find((r) => r.company.name === "Kappa Metais");
    assert.equal(kappa.stage, "proposal");
    assert.equal(kappa.visited, true);
    assert.equal(kappa.company.ndaStatus, "signed");
    assert.equal(funnel.find((r) => r.company.name.startsWith("Lambda")).stage, "declined");
    assert.equal(kappa.proposal.total.amount, 1000);
    // CT verdadeiro = minuta de contrato de acordo, fora da observação.
    assert.equal(kappa.contract.status, "agreed");
    assert.doesNotMatch(kappa.note || "", /CT/);
    const kappaRow = (await seller.get(`${api}/opportunities/${kappa.id}`)).data;
    assert.equal(kappaRow.events.find((e) => e.kind === "import").text, "P1:2");
    assert.equal(kappaRow.proposals[0].terms, "Offer by kg\nP1:2");
    // Matriz de preços por kg: empresa e linha novas, proposta por kg pela quantidade de referência do pacote (2 t).
    const nu = funnel.find((r) => r.company.name === "Nu Reciclagem");
    assert.equal(nu.stage, "proposal");
    assert.equal(nu.proposal.total.amount, 5000);

    const again = (await admin.post(`${api}/sales-map-imports`, { form: h.fileForm({}, [file]) })).data;
    const again2 = (await admin.post(`${api}/sales-map-imports/${again.importId}/preview`, { json: body })).data;
    assert.equal(again2.summary.opportunitiesNew, 0);
    assert.equal(again2.summary.opportunitiesSkipped, 4);
    assert.equal(again2.summary.plansNew, 0);
    assert.equal(again2.summary.plansSkipped, 1);
    assert.equal(again2.summary.plansFilled, 0);
    assert.equal(again2.summary.proposalsNew, 0);
    assert.equal(again2.summary.proposalsSkipped, 2);
    assert.equal(again2.summary.contractsFilled, 0);
    await admin.del(`${api}/sales-map-imports/${again.importId}`);
  });
});
