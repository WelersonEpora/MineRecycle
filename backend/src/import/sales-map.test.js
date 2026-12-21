"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const XLSX = require("xlsx");
const { readSalesMap, readSummary, readUnitPrices, readSellingPlan, buildSalesMapPlan, suggestPackage, rankPackages, similarCompanies, deriveStage } = require("./sales-map");
const { normalizeName } = require("../domain/buyer-funnel");

// Planilha fictícia no formato da de acompanhamento: título, cabeçalho, blocos com o pacote só na primeira linha,
// linha em branco no fim do bloco e uma tabela qualquer depois (que não pode virar funil).
function workbook() {
  const wb = XLSX.utils.book_new();
  const p1 = [
    ["ASSETS - Category 1", "", "", "", "", "", "", 5.5],
    ["Package", "Company", "Contact", "VISIT", "Proposal received", "1st Offer", "Best Offer R$", "OFFER USD", "NDA", "CT", "OBs", "Qty", "Status"],
    ["WIRES", "Alpha Metais Ltda", "Ana", true, true, 1000, 1200, 218, false, false, "Offer by kg", "", ""],
    ["", "Beta Sucatas", "Bruno", true, false, "", "", "", true, false, "NDA sent for review", "", ""],
    ["", "Gama Reciclagem", "", false, false, "", "", "", false, false, "Declined", "", ""],
    ["", "Delta Trading", "delta@example.test", false, false, "", 500, "", false, true, "", "", "Partial offer - not considered"],
    ["", "Alpha Metais", "Ana", true, true, "", 1300, "", false, false, "Updated offer", "", ""],
    ["", "Épsilon", "", false, true, "", 900, "", false, false, "", "", "Buyer declined on 10/29"],
    ["", "Zeta", "", false, false, "", "", "", false, false, "", "", ""],
    [],
    ["Structure", "", "Executed", "To complete"],
    ["Block A", "", 12.5, 3]
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(p1), "P1");
  const p2 = [
    ["Package", "Company", "Contact", "VISIT 2024", "Proposal received", "NDA", "Visit 2026", "CT", "OFFER R$", "OBS", "Last Contact"],
    ["Whole Plant", "Beta Sucatas", "Bruno", false, false, true, false, false, "", "NDA sent for review", "11/10/26"],
    ["Whole Plant", "Eta Ferro", "Eva", false, false, false, true, false, "", "Visit next week", "9/3/26"],
    ["Beta Sucatas", "Bruno", "", false, false, false, false, false, "", "", ""]
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(p2), "P2");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Category", "Package", "# Offers"], [1, "Wires", 3]]), "Summary");
  return XLSX.read(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }), { type: "buffer", cellDates: true });
}

const PACKAGES = [
  { id: "p-wire", number: 8, name: "Wire", sourceValue: "Wires and cables", status: "active" },
  { id: "p-plant", number: 40, name: "Processing plant", sourceValue: null, status: "draft" }
];

test("reads the funnel blocks by header and stops at the first blank row", () => {
  const rows = readSalesMap(workbook());
  assert.equal(rows.filter((r) => r.sheet === "P1").length, 7);
  assert.equal(rows.filter((r) => r.sheet === "P2").length, 3);
  assert.ok(!rows.some((r) => r.company === "Block A"));
  const beta = rows.find((r) => r.sheet === "P1" && r.company === "Beta Sucatas");
  assert.equal(beta.packageName, "WIRES");
  assert.equal(beta.row, 4);
  assert.equal(beta.nda, true);
  assert.equal(beta.visit, true);
  const alpha = rows.find((r) => r.company === "Alpha Metais Ltda");
  assert.equal(alpha.offer, 1200);
  const eta = rows.find((r) => r.company === "Eta Ferro");
  assert.equal(eta.visit, true);
  assert.equal(eta.lastContact, "2026-09-03");
});

test("reads a Last Contact that Excel keeps as a date serial number", () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([["Package", "Company", "Last Contact"], ["Wires", "Kappa Sucatas", 46336], ["Wires", "Lambda Ferro", "not a date"]]);
  XLSX.utils.book_append_sheet(wb, ws, "P9");
  const rows = readSalesMap(wb);
  assert.equal(rows[0].lastContact, "2026-11-10");
  assert.equal(rows[1].lastContact, null);
});

test("the stage comes from what the sheet says", () => {
  const e = (x) => ({ contact: null, visit: false, proposal: false, offer: null, obs: [], status: [], lastContact: null, ...x });
  assert.equal(deriveStage(e({})), "mapped");
  assert.equal(deriveStage(e({ contact: "Ana" })), "contacted");
  assert.equal(deriveStage(e({ visit: true })), "visited");
  assert.equal(deriveStage(e({ proposal: true, visit: true })), "proposal");
  assert.equal(deriveStage(e({ offer: 10 })), "proposal");
  assert.equal(deriveStage(e({ obs: ["Declined"] })), "declined");
  assert.equal(deriveStage(e({ proposal: true, status: ["Buyer declined on 10/29"] })), "withdrew");
  assert.equal(deriveStage(e({ offer: 5, status: ["Partial offer - not considered"] })), "not_considered");
});

test("recommendations when there is no single suggestion: the most similar packages, best first", () => {
  const list = [
    { id: "a", number: 3, name: "Electrical panels and transformers", sourceValue: null, status: "active" },
    { id: "b", number: 4, name: "Electrical cables", sourceValue: null, status: "draft" },
    { id: "c", number: 5, name: "Office furniture", sourceValue: null, status: "active" },
    { id: "d", number: 6, name: "Pumps", sourceValue: "Process pumps and valves", status: "active" }
  ];
  const ids = (name) => rankPackages(name, list).map((c) => c.id);
  assert.deepEqual(ids("Transformers & Panels"), ["a"]);
  // Duas candidatas: as duas, da mais parecida para a menos.
  assert.deepEqual(ids("Electrical"), ["b", "a"]);
  // Palavra que começa a outra ("valve" / "valves") e o valor de origem também contam.
  assert.deepEqual(ids("Valves"), ["d"]);
  assert.deepEqual(ids("Kitchen"), []);
  assert.equal(rankPackages("Electrical", list)[0].number, 4);
  // No plano: só para nome sem sugestão única, e nada é escolhido sozinho.
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Package", "Company"], ["Electrical", "Kappa"]]), "P1");
  const rows = readSalesMap(wb);
  const plan = buildSalesMapPlan({ rows, packages: list, companies: [], opportunities: [] });
  assert.deepEqual(plan.packages[0].candidates.map((c) => c.id), ["b", "a"]);
  assert.equal(plan.packages[0].packageId, null);
});

test("package suggestions: same name or source value (also plural), or a single partial match", () => {
  assert.equal(suggestPackage("WIRES", PACKAGES).id, "p-wire");
  assert.equal(suggestPackage("Wires and Cables", PACKAGES).id, "p-wire");
  assert.equal(suggestPackage("Plant", PACKAGES).id, "p-plant");
  assert.equal(suggestPackage("Pumps", PACKAGES), null);
});

test("possible duplicate companies", () => {
  const s = (a, b) => similarCompanies(normalizeName(a), normalizeName(b));
  assert.equal(s("Orion Holding + Vega Metais", "Vega Metais/Orion"), true);
  assert.equal(s("Recibras", "Recicbras"), true);
  assert.equal(s("Ferronova S.A", "Ferronova"), true);
  assert.equal(s("Altaferro", "Comercial Altaferro"), true);
  assert.equal(s("Lumen refratários", "Quartzo Refratários"), false);
  assert.equal(s("Alpha Metais", "Beta Sucatas"), false);
});

test("the plan merges repeated rows, keeps the existing data and lists the divergences", () => {
  const rows = readSalesMap(workbook());
  const base = { rows, packages: PACKAGES, companies: [], opportunities: [], mapping: { [normalizeName("Whole Plant")]: "p-plant" }, fileHash: "x" };
  const plan = buildSalesMapPlan(base);

  // "Beta Sucatas" na coluna Package (linha deslocada) não tem pacote: fica de fora e é apontada.
  const codes = plan.divergences.map((d) => d.code);
  assert.ok(codes.includes("PACKAGE_UNMAPPED"));
  assert.ok(codes.includes("PACKAGE_LOOKS_LIKE_COMPANY"));
  assert.ok(codes.includes("PACKAGE_NOT_SHAREABLE"));
  assert.ok(codes.includes("NDA_SENT"));
  assert.ok(codes.includes("OFFER_WITHOUT_PROPOSAL"));
  assert.ok(codes.includes("DECLINED_AFTER_PROPOSAL"));
  const same = plan.divergences.find((d) => d.code === "POSSIBLE_SAME_COMPANY");
  assert.deepEqual([same.a.name, same.b.name].sort(), ["Alpha Metais", "Alpha Metais Ltda"]);

  const byCompany = (name, pkg) => plan.opportunities.create.find((o) => o.company === name && o.packageId === pkg);
  assert.equal(byCompany("Gama Reciclagem", "p-wire").stage, "declined");
  assert.equal(byCompany("Delta Trading", "p-wire").stage, "not_considered");
  assert.equal(byCompany("Épsilon", "p-wire").stage, "withdrew");
  assert.equal(byCompany("Zeta", "p-wire").stage, "mapped");
  assert.equal(byCompany("Eta Ferro", "p-plant").stage, "visited");
  assert.equal(byCompany("Eta Ferro", "p-plant").lastContactOn, "2026-09-03");
  // CT verdadeiro = minuta de contrato "de acordo" (não vai mais para a observação).
  assert.equal(byCompany("Delta Trading", "p-wire").contractStatus, "agreed");
  assert.doesNotMatch(byCompany("Delta Trading", "p-wire").note || "", /CT/);
  assert.equal(byCompany("Zeta", "p-wire").contractStatus, "none");

  const beta = plan.companies.create.find((c) => c.name === "Beta Sucatas");
  assert.equal(beta.ndaStatus, "sent");
  assert.equal(plan.companies.create.find((c) => c.name === "Delta Trading").email, "delta@example.test");
  // Ofertas viram propostas: 1ª oferta e melhor oferta, quando diferentes, são as versões 1 e 2.
  assert.equal(plan.summary.proposalRows, 4);
  assert.equal(plan.summary.proposalsNew, 5);
  const alphaLtda = plan.proposals.create.find((x) => x.company === "Alpha Metais Ltda");
  assert.deepEqual(
    alphaLtda.versions.map((v) => [v.priceType, v.amount, v.currency]),
    [
      ["lump_sum", 1000, "BRL"],
      ["lump_sum", 1200, "BRL"]
    ]
  );
  assert.equal(alphaLtda.versions[0].terms, "Offer by kg");
  assert.equal(alphaLtda.existing, false);

  // O vendedor diz que as duas Alpha são a mesma: uma empresa, uma linha (juntada, com divergência de linha repetida).
  const merged = buildSalesMapPlan({ ...base, sameCompanies: [["Alpha Metais Ltda", "Alpha Metais"]] });
  assert.equal(merged.companies.create.filter((c) => c.name.startsWith("Alpha")).length, 1);
  assert.equal(merged.companies.create.find((c) => c.name.startsWith("Alpha")).name, "Alpha Metais Ltda");
  assert.ok(merged.divergences.some((d) => d.code === "DUPLICATE_ROW" && d.company === "Alpha Metais Ltda"));
  assert.notEqual(merged.fingerprint, plan.fingerprint);

  // Não importar um pacote: as linhas dele somem do plano.
  const skipped = buildSalesMapPlan({ ...base, mapping: { [normalizeName("Whole Plant")]: null } });
  assert.ok(!skipped.opportunities.create.some((o) => o.packageId === "p-plant"));

  // Empresa e linha que já existem: a empresa é reaproveitada e a linha fica como está.
  const again = buildSalesMapPlan({ ...base, companies: [{ id: "c-beta", name: "BETA SUCATAS" }], opportunities: [{ companyId: "c-beta", packageId: "p-wire" }] });
  assert.ok(again.companies.existing.some((c) => c.id === "c-beta"));
  assert.ok(again.opportunities.skip.some((o) => o.company === "Beta Sucatas" && o.packageNumber === 8));
  assert.ok(again.opportunities.create.some((o) => o.company === "Beta Sucatas" && o.packageId === "p-plant"));

  // Linha que já existe e ainda não tem proposta ganha as da planilha; com proposta, fica como está.
  const known = { companies: [{ id: "c-eps", name: "Épsilon" }] };
  const noProposal = buildSalesMapPlan({ ...base, ...known, opportunities: [{ companyId: "c-eps", packageId: "p-wire", hasProposals: false }] });
  assert.ok(noProposal.proposals.create.some((x) => x.company === "Épsilon" && x.existing));
  const withProposal = buildSalesMapPlan({ ...base, ...known, opportunities: [{ companyId: "c-eps", packageId: "p-wire", hasProposals: true }] });
  assert.ok(withProposal.proposals.skip.some((x) => x.company === "Épsilon"));
  assert.ok(!withProposal.proposals.create.some((x) => x.company === "Épsilon"));
  assert.notEqual(noProposal.fingerprint, withProposal.fingerprint);

  // CT numa linha que já existe: preenche só se ainda não há minuta marcada na tela.
  const delta = { companies: [{ id: "c-delta", name: "Delta Trading" }] };
  const blank = buildSalesMapPlan({ ...base, ...delta, opportunities: [{ companyId: "c-delta", packageId: "p-wire", contractStatus: "none" }] });
  assert.deepEqual(blank.contracts.fill.map((x) => [x.companyId, x.packageId]), [["c-delta", "p-wire"]]);
  assert.equal(blank.summary.contractsFilled, 1);
  const marked = buildSalesMapPlan({ ...base, ...delta, opportunities: [{ companyId: "c-delta", packageId: "p-wire", contractStatus: "sent" }] });
  assert.equal(marked.contracts.fill.length, 0);
  assert.notEqual(blank.fingerprint, marked.fingerprint);
});

// Matriz de preços por kg, como a aba Support Facilities: 1ª célula vazia, empresas no cabeçalho, valores em R$.
function unitPriceWorkbook() {
  const ws = XLSX.utils.aoa_to_sheet([
    ["", "Alpha Metais", "Kappa Sucatas", "3 Irmãos"],
    ["Scrap Cables", "", 5.5, 26.3],
    ["Tools", 1, 0.35, ""],
    [],
    ["Other", 99, 99, 99]
  ]);
  for (const a of ["C2", "D2", "B3", "C3", "B5", "C5", "D5"]) ws[a].z = '"R$" #,##0.00';
  const other = XLSX.utils.aoa_to_sheet([["EUR"], ["Pumps", 2500]]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Support Facilities");
  XLSX.utils.book_append_sheet(wb, other, "Notes");
  return XLSX.read(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }), { type: "buffer" });
}

test("reads the per-kg price matrix: one proposal per company and package, until the first blank row", () => {
  const rows = readUnitPrices(unitPriceWorkbook());
  assert.equal(rows.length, 4);
  assert.ok(rows.every((r) => r.sheet === "Support Facilities" && r.proposal));
  const kappa = rows.find((r) => r.company === "Kappa Sucatas" && r.packageName === "Scrap Cables");
  assert.deepEqual(kappa.unitPrice, { amount: 5.5, currency: "BRL", unit: "kg" });
  assert.equal(kappa.row, 2);
  assert.ok(rows.some((r) => r.company === "3 Irmãos"));
  assert.ok(!rows.some((r) => r.packageName === "Other"));

  const plan = buildSalesMapPlan({ rows, packages: [{ id: "p-tools", number: 15, name: "Tools", sourceValue: null, status: "active" }], companies: [], opportunities: [] });
  assert.ok(plan.divergences.some((d) => d.code === "UNIT_PRICES_PER_KG"));
  const tools = plan.proposals.create.filter((x) => x.packageId === "p-tools");
  assert.equal(tools.length, 2);
  assert.deepEqual(tools.find((x) => x.company === "Kappa Sucatas").versions.map((v) => [v.priceType, v.amount, v.unit]), [["unit", 0.35, "kg"]]);
  assert.equal(plan.opportunities.create.find((o) => o.company === "Kappa Sucatas").stage, "proposal");
});

// Plano de venda no topo da P3: preço pedido em euro (e a conta em dólar), formas de venda e a linha de totais.
function sellingWorkbook() {
  const ws = XLSX.utils.aoa_to_sheet([
    ["", "", "", 1.15],
    ["", "", "", "", "", "", "Selling Option"],
    ["", "Package", "Asking Price EUR", "Asking Price USD", "Main Supplier", "Location", "Complete package", "Components and materials", "Closed gate", "Subpackages", "Comments", "Last update"],
    ["", "Pumps", 363000, 417450, "Supplier A", "Site 1", "Likelly", "Medium", "Hard to sell", "Pumps, floating structures", "Sell as a package", "Meeting on 09/29"],
    ["", "Wires", 0, 0, "", "", "", "Likelly", "", "", "", ""],
    ["", "", 363000, 417450]
  ]);
  ws.C4.z = '"€" #,##0';
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "P3");
  return XLSX.read(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }), { type: "buffer" });
}

test("reads the selling plan at the top of P3 and fills only the empty fields of the sale plan", () => {
  const sellingRows = readSellingPlan(sellingWorkbook());
  assert.equal(sellingRows.length, 2);
  const [pumps, wires] = sellingRows;
  assert.deepEqual(pumps.asking, { amount: 363000, currency: "EUR" });
  assert.deepEqual(pumps.options.complete, { chance: "likely", comment: null });
  assert.deepEqual(pumps.options.components, { chance: "medium", comment: "Pumps, floating structures" });
  assert.equal(pumps.options.closedGate.chance, "hard");
  assert.equal(pumps.optionsNote, "Sell as a package · Meeting on 09/29");
  assert.equal(wires.asking, null);

  const packages = [
    { id: "p-pump", number: 9, name: "Pumps", sourceValue: null, status: "active" },
    { id: "p-wire", number: 8, name: "Wires", sourceValue: null, status: "active" }
  ];
  const base = { rows: [], sellingRows, packages, companies: [], opportunities: [] };
  const plan = buildSalesMapPlan(base);
  assert.equal(plan.plans.create.length, 2);
  assert.deepEqual(plan.plans.create.find((p) => p.packageId === "p-pump").selling.asking, { amount: 363000, currency: "EUR" });
  assert.ok(plan.packages.find((p) => p.name === "Pumps").inSellingPlan);

  // Plano que já existe: só o que está vazio; tudo preenchido, nada a fazer.
  const again = buildSalesMapPlan({ ...base, plans: [{ packageId: "p-pump", filled: ["asking", "complete"] }, { packageId: "p-wire", filled: ["components"] }] });
  const fill = again.plans.fill.find((p) => p.packageId === "p-pump");
  assert.deepEqual(fill.fields.sort(), ["closedGate", "components", "optionsNote"]);
  assert.ok(!again.plans.fill.some((p) => p.packageId === "p-wire"));
  assert.equal(again.plans.create.length, 0);
});

// Aba de resumo fictícia, como a Summary do cliente: valores em dólar ou em reais (pelo formato da célula), datas do
// Excel ou em texto, e a linha de totais sem pacote no fim.
function summaryWorkbook() {
  const ws = XLSX.utils.aoa_to_sheet([
    ["", "", 5.6],
    ["Category", "Package", "# Offers", "Estimate USD", "Replacement Value USD *", "Approval of Recommendation", "Estimated completion of sale", "Original Sales Plan", "Status", "Next Steps", "Responsible"],
    [1, "Wires", 3, 150000, 200000, 46309, 46362, 46304, "Offers received", "Prepare recommendation", "Team A"],
    [3, "Pumps", 0, 47500, 0, "", "3-Feb-27", "3-Feb-27", "", "", "Team A"],
    [3, "Wires", 0, 1000, "", "", "", "", "", "", ""],
    [2, "Whole Plant", 1, "", 70000, "", 46030, 46258, "On hold", "", ""],
    ["", "", "", 198500, 270000]
  ]);
  ws.D4.z = '"R$" #,##0';
  XLSX.utils.book_append_sheet((summaryWorkbook.wb = XLSX.utils.book_new()), ws, "Summary");
  return XLSX.read(XLSX.write(summaryWorkbook.wb, { type: "buffer", bookType: "xlsx" }), { type: "buffer" });
}

test("reads the summary sheet: one sale per row, currency by the cell format, until the totals row", () => {
  const rows = readSummary(summaryWorkbook());
  assert.equal(rows.length, 4);
  const [wires, pumps, , plant] = rows;
  assert.deepEqual(wires.estimate, { amount: 150000, currency: "USD" });
  assert.equal(wires.approvedOn, "2026-10-14");
  assert.equal(wires.expectedOn, "2026-12-06");
  assert.equal(wires.plannedOn, "2026-10-09");
  assert.equal(wires.statusNote, "Offers received");
  assert.equal(wires.nextStep, "Prepare recommendation");
  assert.equal(wires.category, 1);
  assert.deepEqual(pumps.estimate, { amount: 47500, currency: "BRL" });
  assert.equal(pumps.replacement, null); // zero = sem valor
  assert.equal(pumps.expectedOn, "2027-02-03");
  assert.equal(plant.estimate, null);
  assert.equal(plant.row, 6);
});

test("the summary becomes the sale plan of the mapped package, only where there is none yet", () => {
  const summaryRows = readSummary(summaryWorkbook());
  const packages = [
    { id: "p-wire", number: 8, name: "Wire", sourceValue: "Wires", status: "active", phase: 1 },
    { id: "p-pump", number: 9, name: "Pumps", sourceValue: null, status: "draft", phase: 2 },
    { id: "p-plant", number: 40, name: "Processing plant", sourceValue: null, status: "draft", phase: null }
  ];
  const base = { rows: [], summaryRows, packages, companies: [], opportunities: [] };
  const plan = buildSalesMapPlan({ ...base, mapping: { [normalizeName("Whole Plant")]: "p-plant" } });
  // A segunda "Wires" (fase 3) é outra entrada; sugerida para o mesmo pacote, vale a primeira.
  assert.ok(plan.packages.some((p) => p.name === "Wires (fase 3)" && p.inSummary && p.phase === 3));
  assert.ok(plan.divergences.some((d) => d.code === "SUMMARY_SAME_PACKAGE" && d.package === "Wires (fase 3)"));
  assert.deepEqual(plan.plans.create.map((p) => p.packageNumber).sort(), [40, 8, 9].sort());
  const wires = plan.plans.create.find((p) => p.packageId === "p-wire");
  assert.equal(wires.estimate.amount, 150000);
  // Fase do pacote (2026-12-22): a "Category" preenche só o pacote sem fase; diferente da que ele tem, divergência.
  assert.deepEqual(plan.phases.fill.map((x) => [x.packageId, x.phase]), [["p-plant", 2]]);
  assert.equal(plan.summary.phasesFilled, 1);
  assert.ok(plan.divergences.some((d) => d.code === "PLAN_PHASE_DIFFERS" && d.packageNumber === 9 && d.phase === 3 && d.packagePhase === 2));
  // Previsto antes do planejado.
  assert.ok(plan.divergences.some((d) => d.code === "PLAN_EXPECTED_BEFORE_PLANNED" && d.packageNumber === 40));
  assert.equal(plan.summary.plansNew, 3);

  // Pacote que já tem plano: fica como está.
  const again = buildSalesMapPlan({ ...base, plans: ["p-wire"], mapping: { [normalizeName("Whole Plant")]: "p-plant" } });
  assert.ok(again.plans.skip.some((p) => p.packageNumber === 8));
  assert.ok(!again.plans.create.some((p) => p.packageId === "p-wire"));
  // A fase não depende do plano: preenche mesmo em pacote que já tem plano.
  const planned = buildSalesMapPlan({ ...base, plans: ["p-plant"], mapping: { [normalizeName("Whole Plant")]: "p-plant" } });
  assert.deepEqual(planned.phases.fill.map((x) => x.packageId), ["p-plant"]);
  assert.notEqual(again.fingerprint, plan.fingerprint);
});
