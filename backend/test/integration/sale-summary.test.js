"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers");

const skip = !h.ENABLED && "needs a test database (npm run test:integration)";

// Indicação à gestão e resumo da venda (2026-12-30). Dados fictícios.
test("recommendation to management and the sales summary", { skip }, async (t) => {
  const server = await h.startServer();
  t.after(async () => {
    await server.close();
    await h.cleanup();
  });
  await h.resetDatabase();
  const seller = await h.loggedInSeller(server.base);
  const anon = h.client(server.base);
  const api = "/api/v1/seller";

  const lots = await h.createLots(["R-1", "R-2"]);
  const pkg = await h.packageWithLots(seller, { number: 31, name: "Rebar", lots, status: "active" });
  const company = async (name) => (await seller.post(`${api}/buyers`, { json: { name, contactName: `Contact of ${name}`, email: `${name.toLowerCase()}@buyer.example`, phone: "+55 11 90000-0000" } })).data;
  const [alpha, beta, gamma] = [await company("Alpha"), await company("Beta"), await company("Gamma")];
  const rows = (await seller.post(`${api}/packages/${pkg.id}/buyers`, { json: { companyIds: [alpha.id, beta.id, gamma.id] } })).data.rows;
  const opp = Object.fromEntries(rows.map((r) => [r.company.name, r.id]));
  const recommend = (name, rank, note) => seller.patch(`${api}/opportunities/${opp[name]}`, { json: { recommendation: rank === null ? null : { rank, note } } });
  const ranks = async () => Object.fromEntries((await seller.get(`${api}/packages/${pkg.id}/buyers`)).data.rows.map((r) => [r.company.name, r.recommendation?.rank ?? null]));

  await t.test("only a company with a proposal can be recommended", async () => {
    const res = await recommend("Alpha", 1);
    assert.equal(res.status, 409);
    assert.equal(res.data.error.code, "RECOMMENDATION_NO_PROPOSAL");
    assert.equal((await seller.patch(`${api}/opportunities/${opp.Alpha}`, { json: { recommendation: { rank: 0 } } })).status, 400);
  });

  let betaProposal;
  await t.test("the order stays 1, 2, 3: inserting moves the others down", async () => {
    await seller.put(`${api}/exchange-rates`, { json: { usdBrl: 5, eurUsd: 1.1 } });
    await seller.put(`${api}/packages/${pkg.id}/sale-plan`, { json: { estimate: { amount: 10000, currency: "USD" } } });
    for (const [name, amount] of [
      ["Alpha", 100000],
      ["Beta", 150000],
      ["Gamma", 900000]
    ]) {
      const r = await seller.post(`${api}/opportunities/${opp[name]}/proposals`, { json: { priceType: "lump_sum", amount, currency: "BRL", receivedOn: "2026-12-10" } });
      assert.equal(r.status, 201);
      if (name === "Beta") betaProposal = r.data.proposals[0].id;
    }
    const first = await recommend("Alpha", 1, "Good terms");
    assert.equal(first.status, 200);
    assert.deepEqual(first.data.recommendation, { rank: 1, note: "Good terms" });
    assert.equal(first.data.recommendedCount, 1);
    assert.equal((await recommend("Beta", 1, "Best price")).status, 200);
    assert.deepEqual(await ranks(), { Alpha: 2, Beta: 1, Gamma: null });
    // Posição além do fim vai para o fim.
    assert.equal((await recommend("Gamma", 9)).data.recommendation.rank, 3);
    const events = (await seller.get(`${api}/opportunities/${opp.Beta}`)).data.events;
    assert.ok(events.some((e) => e.kind === "indicate" && e.text === "1"));
    // A que desceu também registra a posição nova (o histórico não fica dizendo 1ª).
    const alphaEvents = (await seller.get(`${api}/opportunities/${opp.Alpha}`)).data.events.filter((e) => e.kind === "indicate");
    assert.deepEqual(alphaEvents.map((e) => e.text).sort(), ["1", "2"]);
    // O Mapa de Vendas traz a indicação.
    const d = (await seller.get(`${api}/sales-dashboard`)).data;
    assert.deepEqual(d.rows.find((r) => r.company.name === "Beta").recommendation, { rank: 1, note: "Best price" });
  });

  await t.test("a company that leaves, or loses its last proposal, is no longer recommended", async () => {
    await seller.patch(`${api}/opportunities/${opp.Gamma}`, { json: { stage: "declined" } });
    assert.deepEqual(await ranks(), { Alpha: 2, Beta: 1, Gamma: null });
    const again = await recommend("Gamma", 1);
    assert.equal(again.status, 409);
    assert.equal(again.data.error.code, "RECOMMENDATION_CLOSED");
    const removed = await seller.del(`${api}/proposals/${betaProposal}`);
    assert.equal(removed.status, 200);
    assert.equal(removed.data.recommendation, null);
    assert.deepEqual(await ranks(), { Alpha: 1, Beta: null, Gamma: null });
  });

  await t.test("sales summary: everything about the sale, for the team only, without personal contacts", async () => {
    assert.equal((await anon.get(`${api}/packages/${pkg.id}/sale-summary`)).status, 401);
    const res = await seller.get(`${api}/packages/${pkg.id}/sale-summary?lang=pt`);
    assert.equal(res.status, 200);
    const { fileName, markdown } = res.data;
    assert.match(fileName, /^Resumo da venda - #31 Rebar - \d{4}-\d{2}-\d{2}\.md$/);
    assert.match(markdown, /^# Resumo da venda – Pacote #31 · Rebar/);
    assert.match(markdown, /## Indicação à gestão\n\n1\. \*\*Alpha\*\*/);
    assert.match(markdown, /\| 1 \| Alpha \| Proposta recebida \| 1ª \| v1 \|/);
    assert.match(markdown, /Não contam \(a empresa saiu\)[\s\S]*\| Gamma \| Recusou \|/);
    assert.ok(markdown.includes("| R-1 |") && markdown.includes("| R-2 |"));
    assert.ok(!/Contact of|@buyer\.example|90000-0000/.test(markdown), "no personal contacts");
    // Em inglês, pelo idioma pedido.
    assert.match((await seller.get(`${api}/packages/${pkg.id}/sale-summary?lang=en`)).data.markdown, /^# Sales summary – Package #31/);
    // O público continua sem valores.
    assert.ok(!/100000|150000|recommend/i.test(JSON.stringify((await anon.get("/api/v1/catalog/packages/31")).data)));
  });
});
