"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { buildSaleSummary, saleSummaryFileName, rankOffers } = require("./sale-summary");

// Dados fictícios.
const rates = { usdBrl: 5, eurUsd: 1.1, updatedAt: "2026-12-20T12:00:00Z", updatedBy: { name: "Ana" } };
const total = (amount, currency, extra = {}) => ({ amount, currency, quantity: null, unit: null, fromReference: false, ...extra });
const proposal = (version, amount, currency, extra = {}) => ({
  version,
  receivedOn: "2026-12-10",
  priceType: "lump_sum",
  amount,
  currency,
  unit: null,
  quantity: null,
  scope: "whole",
  scopeNote: null,
  validUntil: null,
  advanceAmount: null,
  taxesBy: "buyer",
  freightBy: null,
  pickupTerm: null,
  terms: null,
  total: total(amount, currency),
  documents: [],
  ...extra
});
const row = (name, stage, proposals = [], extra = {}) => ({
  stage,
  visited: false,
  visitedOn: null,
  lastContactOn: null,
  nextStep: null,
  note: null,
  contract: { status: "none", sentOn: null, agreedOn: null },
  recommendation: null,
  company: { name, kind: null, origin: null, ndaStatus: "none", ndaDate: null },
  link: null,
  views: null,
  proposals,
  events: [],
  ...extra
});

function sample() {
  return {
    package: { number: 12, name: "Steel bars", description: "Bars | in the yard\nsecond line", status: "under_negotiation", phase: 2, category: "other", source: "family", sourceValue: "Steel", responsible: "Ana" },
    lots: [
      { position: 1, lotNumber: "B-2", title: "Bar 10 mm", masterSupplier: null, linkedSystem: "Civil", commercialFamily: "Steel", siteName: "Site A", storage: "Stock", priority: 2, status: "available", withdrawn: false, description: null, fileCount: 3 },
      { position: 0, lotNumber: "B-1", title: "Bar 8 mm", masterSupplier: "Acme", linkedSystem: "Civil", commercialFamily: "Steel", siteName: "Site A", storage: null, priority: 1, status: "sold", withdrawn: true, description: null, fileCount: 0 }
    ],
    plan: {
      exists: true,
      estimate: { amount: 10000, currency: "USD", usd: 10000 },
      replacement: null,
      asking: { amount: 100000, currency: "BRL", usd: 20000 },
      reference: { quantity: 500, unit: "t" },
      options: { complete: { chance: "likely", comment: null }, components: { chance: null, comment: null }, closedGate: { chance: "hard", comment: "No" } },
      optionsNote: null,
      plannedOn: "2026-11-01",
      expectedOn: "2026-12-01",
      approvedOn: null,
      delayDays: 30,
      statusNote: "Talking",
      nextStep: null,
      updatedAt: "2026-12-01T10:00:00Z",
      updatedBy: { name: "Ana" }
    },
    rates,
    rows: [
      row("Beta Metals", "proposal", [proposal(2, 150000, "BRL"), proposal(1, 120000, "BRL")], { recommendation: { rank: 1, note: "Best terms" } }),
      row("Alpha Scrap", "proposal", [proposal(1, 40000, "USD")]),
      row("Gamma", "declined", [proposal(1, 900000, "BRL")]),
      row("Delta", "proposal", [proposal(1, 2, "BRL", { priceType: "unit", unit: "kg", total: null })]),
      row("Epsilon", "contacted", [], {
        events: [
          { at: "2026-12-01T10:00:00Z", kind: "stage", fromStage: "mapped", toStage: "contacted", text: null, bySystem: false, user: { name: "Ana" } },
          { at: "2026-12-02T10:00:00Z", kind: "contact", fromStage: null, toStage: null, text: "2026-12-02 · Only wants the bars", bySystem: false, user: { name: "Ana" } }
        ]
      })
    ],
    files: [
      { kind: "photo", visibility: "public", title: null, originalName: "p.jpg", tags: [] },
      { kind: "datasheet", visibility: "restricted", title: "Mill certificate", originalName: "c.pdf", tags: ["Steel"] }
    ],
    generatedBy: "Ana"
  };
}

test("offers ranking: current version, highest USD first, companies that left apart", () => {
  const { ranked, out, noTotal } = rankOffers(sample().rows, rates);
  assert.deepEqual(
    ranked.map((e) => [e.row.company.name, e.proposal.version, e.usd]),
    [
      ["Alpha Scrap", 1, 40000],
      ["Beta Metals", 2, 30000]
    ]
  );
  assert.deepEqual(
    out.map((e) => e.row.company.name),
    ["Gamma"]
  );
  assert.deepEqual(
    noTotal.map((e) => e.row.company.name),
    ["Delta"]
  );
});

test("summary in English: sections, computed numbers, gaps as a dash and safe table cells", () => {
  const md = buildSaleSummary(sample(), { lang: "en", now: new Date("2026-12-30T15:00:00Z") });
  assert.match(md, /^# Sales summary – Package #12 · Steel bars/);
  for (const h of ["## About this document", "## Package", "## Sale plan", "## Exchange rate", "## Recommended proposals", "## Offers ranking", "## Companies in this package (5)", "## Lots in this package (2)", "## Files"]) {
    assert.ok(md.includes(h), h);
  }
  // Ordem e comparação calculadas pelo sistema.
  assert.match(md, /\| 1 \| Alpha Scrap \| Proposal received \| — \| v1 \| 2026-12-10 \| USD 40,000.00 \(lump sum\) \| — \| USD 40,000.00 \| USD 40,000.00 \| 4.00x \| 0.0% \|/);
  assert.match(md, /\| 2 \| Beta Metals \| Proposal received \| 1st \| v2 .* \| BRL 150,000.00 \| USD 30,000.00 \| 3.00x \| -25.0% \|/);
  assert.match(md, /1\. \*\*Beta Metals\*\* .*\n {3}Justification: Best terms/);
  // Propostas e contatos recuados como itens da empresa; rótulos sempre em negrito.
  assert.match(md, /\n- \*\*Proposals:\*\*\n {2}- \*\*v2 \(current\)\*\*\n {4}- \*\*Received:\*\* /);
  assert.match(md, /Not counted \(the company left\)/);
  assert.match(md, /1 USD = 5\.0000 BRL; 1 EUR = 1\.1000 USD\. Set by Ana on 2026-12-20\./);
  // Do histórico, só os contatos registrados.
  assert.match(md, /\n- \*\*Recorded contacts:\*\*\n {2}- 2026-12-02 · Only wants the bars/);
  assert.ok(!md.includes("Stage: Mapped") && !md.includes("#### History"));
  // Descrição do pacote fora de tabela; a barra vertical dentro da tabela é escapada.
  assert.ok(md.includes("**Description:** Bars | in the yard\nsecond line"));
  // Lotes na ordem do pacote; retirado marcado.
  assert.ok(md.indexOf("| B-1 |") < md.indexOf("| B-2 |"));
  assert.match(md, /Sold \(withdrawn from the spreadsheet\)/);
  assert.match(md, /2 \(1 available, 0 sold, 0 unavailable, 1 withdrawn from the spreadsheet\)/);
  assert.match(md, /\| Mill certificate \| Datasheet \| Restricted \| Steel \|/);
  // Sem contatos pessoais: o modelo nem os recebe, e campo vazio vira "—".
  assert.match(md, /- \*\*Next step:\*\* —/);
});

test("summary in Portuguese, without plan, rates or companies", () => {
  const d = { ...sample(), plan: { exists: false }, rates: null, rows: [], files: [] };
  const md = buildSaleSummary(d, { lang: "pt", now: new Date("2026-12-30T15:00:00Z") });
  assert.match(md, /^# Resumo da venda – Pacote #12/);
  assert.ok(md.includes("Nenhum plano de venda registrado."));
  assert.ok(md.includes("Nenhum câmbio registrado"));
  assert.ok(md.includes("Nenhuma proposta foi indicada ainda."));
  assert.ok(md.includes("Nenhuma proposta registrada."));
  assert.ok(md.includes("Nenhuma empresa foi incluída neste pacote."));
  assert.ok(md.includes("Nenhum documento no pacote."));
});

test("file name: Brazil date and no characters Windows refuses", () => {
  const now = new Date("2026-12-31T01:00:00Z"); // ainda dia 30 em São Paulo
  assert.equal(saleSummaryFileName({ number: 7, name: 'Pipes / "A" : B?' }, { lang: "pt", now }), "Resumo da venda - #7 Pipes A B - 2026-12-30.md");
  assert.equal(saleSummaryFileName({ number: 7, name: "X" }, { lang: "en", now }), "Sales summary - #7 X - 2026-12-30.md");
});
