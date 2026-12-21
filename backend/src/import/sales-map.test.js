"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const XLSX = require("xlsx");
const { readSalesMap, readSummary, buildSalesMapPlan, suggestPackage, similarCompanies, deriveStage } = require("./sales-map");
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
  assert.match(byCompany("Delta Trading", "p-wire").note, /CT: TRUE/);

  const beta = plan.companies.create.find((c) => c.name === "Beta Sucatas");
  assert.equal(beta.ndaStatus, "sent");
  assert.equal(plan.companies.create.find((c) => c.name === "Delta Trading").email, "delta@example.test");
  assert.equal(plan.summary.offersLater, 4);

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
    { id: "p-wire", number: 8, name: "Wire", sourceValue: "Wires", status: "active", priority: 1 },
    { id: "p-pump", number: 9, name: "Pumps", sourceValue: null, status: "draft", priority: 2 },
    { id: "p-plant", number: 40, name: "Processing plant", sourceValue: null, status: "draft", priority: 2 }
  ];
  const base = { rows: [], summaryRows, packages, companies: [], opportunities: [] };
  const plan = buildSalesMapPlan({ ...base, mapping: { [normalizeName("Whole Plant")]: "p-plant" } });
  // A segunda "Wires" (fase 3) é outra entrada; sugerida para o mesmo pacote, vale a primeira.
  assert.ok(plan.packages.some((p) => p.name === "Wires (fase 3)" && p.inSummary && p.phase === 3));
  assert.ok(plan.divergences.some((d) => d.code === "SUMMARY_SAME_PACKAGE" && d.package === "Wires (fase 3)"));
  assert.deepEqual(plan.plans.create.map((p) => p.packageNumber).sort(), [40, 8, 9].sort());
  const wires = plan.plans.create.find((p) => p.packageId === "p-wire");
  assert.equal(wires.estimate.amount, 150000);
  // Fase do resumo diferente da prioridade dos lotes; previsto antes do planejado.
  assert.ok(plan.divergences.some((d) => d.code === "PLAN_PHASE_DIFFERS" && d.packageNumber === 9 && d.phase === 3 && d.priority === 2));
  assert.ok(plan.divergences.some((d) => d.code === "PLAN_EXPECTED_BEFORE_PLANNED" && d.packageNumber === 40));
  assert.equal(plan.summary.plansNew, 3);

  // Pacote que já tem plano: fica como está.
  const again = buildSalesMapPlan({ ...base, plans: ["p-wire"], mapping: { [normalizeName("Whole Plant")]: "p-plant" } });
  assert.ok(again.plans.skip.some((p) => p.packageNumber === 8));
  assert.ok(!again.plans.create.some((p) => p.packageId === "p-wire"));
  assert.notEqual(again.fingerprint, plan.fingerprint);
});
