"use strict";

const { createHash } = require("node:crypto");
const XLSX = require("xlsx");
const { normalizeName, isClosed } = require("../domain/buyer-funnel");
const { BUYER_HIDDEN_STATUSES } = require("../domain/constants");

// Importação da planilha de acompanhamento das vendas do cliente (Sales Map), processo de venda etapa 1 (2026-12-20).
// Regra pura: lê os blocos de funil (empresa × pacote) e monta o plano da carga, com as divergências.
//
// Um bloco começa numa linha de cabeçalho com "Package" e "Company" (em qualquer aba) e vai até a primeira linha em
// branco. Pacote em branco repete o de cima. Colunas lidas pelo nome do cabeçalho: Package, Company, Contact (pessoa),
// VISIT (ou "Visit 2024", "Visit 2026"), Proposal received, NDA, CT, as de oferta em R$ (só para dizer se houve
// oferta: os valores entram na etapa 2b), OBs/OBS, Status e Last Contact.
//
// Etapa 2a (2026-12-21): a aba de resumo (cabeçalho com Category e Package, a "Summary") vira o plano de venda de cada
// pacote: estimativa (avaliação) e reposição, com a moeda (R$ no formato da célula; senão, dólar, como diz o cabeçalho),
// aprovação da recomendação, conclusão prevista, plano original, Status e Next Steps. Lida até a primeira linha sem
// pacote (a de totais). Ficam para a etapa 2b: nº de ofertas, melhor oferta, o plano no topo da P3 e a matriz de
// Support Facilities. A coluna Responsible não é lida (o responsável é o do pacote).

const MAX_ROWS = 5000;

const header = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

function columnsOf(cells) {
  const cols = { visit: [], offer: [] };
  cells.forEach((cell, i) => {
    const h = header(cell);
    if (!h) return;
    if (h === "package") cols.package = i;
    else if (h === "company") cols.company = i;
    else if (h === "contact") cols.contact = i;
    else if (h.startsWith("visit")) cols.visit.push(i);
    else if (h.startsWith("proposalreceived")) cols.proposal = i;
    else if (h === "nda") cols.nda = i;
    else if (h === "ct") cols.ct = i;
    else if (["bestofferr", "offerr", "offer", "1stoffer"].includes(h)) cols.offer.push(i);
    else if (h === "obs" || h === "observations") cols.obs = i;
    else if (h === "status") cols.status = i;
    else if (h === "lastcontact") cols.lastContact = i;
  });
  return cols;
}

const isHeaderRow = (cells) => {
  const hs = cells.map(header);
  return hs.includes("package") && hs.includes("company");
};
const isBlank = (cells) => !cells || cells.every((c) => c === null || c === undefined || String(c).trim() === "");

function text(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const t = String(value).replace(/\s+/g, " ").trim();
  return t || null;
}

function bool(value) {
  if (value === true) return true;
  if (typeof value === "number") return value !== 0;
  return ["true", "yes", "sim", "x", "verdadeiro"].includes(String(value ?? "").trim().toLowerCase());
}

function amount(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const digits = value.replace(/[^0-9.,-]/g, "");
  if (!/[0-9]/.test(digits)) return null;
  // "5,100,000.00" (formato da planilha, em inglês).
  const n = Number(digits.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const isoDay = (y, m, d) => (m < 1 || m > 12 || d < 1 || d > 31 ? null : `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);

// Data da célula: data do Excel, texto m/d/aa ou d-Mon-aa (a planilha é em inglês).
function dateOf(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  // Data de verdade no Excel vem como número de série (dias desde 30/12/1899); aceita de 2000 a 2099.
  if (typeof value === "number" && Number.isFinite(value) && value >= 36526 && value < 73051) {
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000).toISOString().slice(0, 10);
  }
  const named = /^(\d{1,2})-([a-z]{3})-(\d{2}|\d{4})$/i.exec(String(value ?? "").trim());
  if (named) {
    const month = MONTHS.indexOf(named[2].toLowerCase()) + 1;
    if (!month) return null;
    return isoDay(named[3].length === 2 ? 2000 + Number(named[3]) : Number(named[3]), month, Number(named[1]));
  }
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(String(value ?? "").trim());
  if (!m) return null;
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const month = Number(m[1]);
  const day = Number(m[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// Linhas de funil de todas as abas, com aba e nº da linha (como no Excel).
function readSalesMap(workbook) {
  const rows = [];
  for (const sheet of workbook.SheetNames) {
    const ws = workbook.Sheets[sheet];
    if (!ws || !ws["!ref"]) continue;
    const start = XLSX.utils.decode_range(ws["!ref"]).s.r;
    const grid = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true }).slice(0, MAX_ROWS);
    let cols = null;
    let pkg = null;
    let seen = false;
    grid.forEach((cells, i) => {
      if (isHeaderRow(cells || [])) {
        cols = columnsOf(cells);
        pkg = null;
        seen = false;
        return;
      }
      if (!cols) return;
      if (isBlank(cells)) {
        // Fim do bloco (a primeira linha em branco depois de alguma linha de dados).
        if (seen) cols = null;
        return;
      }
      seen = true;
      const at = (i2) => (i2 === undefined ? null : cells[i2]);
      pkg = text(at(cols.package)) || pkg;
      const company = text(at(cols.company));
      if (!company || !pkg) return;
      const offers = cols.offer.map((c) => amount(at(c))).filter((n) => n !== null && n > 0);
      rows.push({
        sheet,
        row: start + i + 1,
        packageName: pkg,
        company,
        contact: text(at(cols.contact)),
        visit: cols.visit.some((c) => bool(at(c))),
        proposal: bool(at(cols.proposal)),
        nda: bool(at(cols.nda)),
        ct: bool(at(cols.ct)),
        offer: offers.length ? Math.max(...offers) : null,
        obs: text(at(cols.obs)),
        status: text(at(cols.status)),
        lastContact: dateOf(at(cols.lastContact))
      });
    });
  }
  return rows;
}

// ---------------------------------------------------------------- aba de resumo (Summary)

function summaryColumns(cells) {
  const cols = {};
  cells.forEach((cell, i) => {
    const h = header(cell);
    if (!h) return;
    const set = (k) => cols[k] === undefined && (cols[k] = i);
    if (h === "category") set("category");
    else if (h === "package") set("package");
    else if (h.startsWith("estimatedcompletion")) set("expected");
    else if (h.startsWith("estimate")) set("estimate");
    else if (h.startsWith("replacement")) set("replacement");
    else if (h.startsWith("approval")) set("approval");
    else if (h.startsWith("originalsalesplan")) set("planned");
    else if (h === "status") set("status");
    else if (h.startsWith("nextstep")) set("nextStep");
  });
  return cols;
}

// Valor de uma célula de dinheiro: o número, e a moeda pelo formato mostrado. Zero ("$ -") = sem valor.
function moneyCell(raw, shown) {
  const n = amount(raw);
  if (n === null || n <= 0) return null;
  const s = String(shown ?? "");
  const currency = /R\$/.test(s) ? "BRL" : /€|EUR/i.test(s) ? "EUR" : "USD";
  return { amount: Math.round(n * 100) / 100, currency };
}

// Linhas do resumo, uma por venda, com aba e nº da linha.
function readSummary(workbook) {
  const out = [];
  for (const sheet of workbook.SheetNames) {
    const ws = workbook.Sheets[sheet];
    if (!ws || !ws["!ref"]) continue;
    const start = XLSX.utils.decode_range(ws["!ref"]).s.r;
    const grid = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true }).slice(0, MAX_ROWS);
    const at = grid.findIndex((cells) => {
      const hs = (cells || []).map(header);
      return hs.includes("category") && hs.includes("package") && !hs.includes("company");
    });
    if (at < 0) continue;
    const shown = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: null, blankrows: true }).slice(0, MAX_ROWS);
    const cols = summaryColumns(grid[at]);
    for (let i = at + 1; i < grid.length; i++) {
      const cells = grid[i] || [];
      const name = text(cells[cols.package]);
      if (!name) break;
      const cell = (k) => (cols[k] === undefined ? null : cells[cols[k]]);
      const view = (k) => (cols[k] === undefined ? null : (shown[i] || [])[cols[k]]);
      const category = Number(cell("category"));
      out.push({
        sheet,
        row: start + i + 1,
        name,
        category: Number.isInteger(category) && category > 0 ? category : null,
        estimate: moneyCell(cell("estimate"), view("estimate")),
        replacement: moneyCell(cell("replacement"), view("replacement")),
        approvedOn: dateOf(cell("approval")),
        expectedOn: dateOf(cell("expected")),
        plannedOn: dateOf(cell("planned")),
        statusNote: text(cell("status"))?.slice(0, 500) || null,
        nextStep: text(cell("nextStep"))?.slice(0, 300) || null
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------- plano

const STOPWORDS = new Set(["ltda", "sa", "s", "a", "me", "eireli", "de", "da", "do", "e", "inc", "the"]);
const tokens = (key) => key.split(" ").filter((t) => t && !STOPWORDS.has(t));

function distance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

// Duas empresas que talvez sejam a mesma (grafias diferentes na planilha): mesmas palavras sem "Ltda", "S.A." etc.,
// as palavras de uma contidas na outra, uma letra ou duas de diferença, ou a primeira palavra quase igual.
function similarCompanies(a, b) {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.length || !tb.length) return false;
  const sa = new Set(ta);
  const sb = new Set(tb);
  const [small, big] = sa.size <= sb.size ? [sa, sb] : [sb, sa];
  if ([...small].every((t) => big.has(t)) && [...small].some((t) => t.length >= 3)) return true;
  const ja = ta.join("");
  const jb = tb.join("");
  if (Math.min(ja.length, jb.length) >= 6 && distance(ja, jb) <= 2) return true;
  return ta[0].length >= 4 && tb[0].length >= 4 && distance(ta[0], tb[0]) <= 1;
}

const singular = (key) =>
  key
    .split(" ")
    .map((t) => (t.length > 3 && t.endsWith("s") ? t.slice(0, -1) : t))
    .join(" ");

// Pacote do sistema sugerido para um nome da planilha: nome ou valor de origem iguais (com plural), ou um único pacote
// cujo nome contém o da planilha (ou o contrário).
function suggestPackage(name, packages) {
  const key = normalizeName(name);
  if (!key) return null;
  const keys = (p) => [normalizeName(p.name), normalizeName(p.sourceValue)].filter(Boolean);
  const exact = packages.filter((p) => keys(p).includes(key));
  if (exact.length === 1) return { id: exact[0].id, by: "name" };
  const plural = packages.filter((p) => keys(p).some((k) => singular(k) === singular(key)));
  if (plural.length === 1) return { id: plural[0].id, by: "name" };
  const wrap = (s) => ` ${s} `;
  const partial = packages.filter((p) => keys(p).some((k) => wrap(k).includes(wrap(key)) || wrap(key).includes(wrap(k))));
  if (partial.length === 1) return { id: partial[0].id, by: "partial" };
  return null;
}

// Etapa da linha pelo que a planilha diz. Recusa depois de proposta = desistiu.
function deriveStage(e) {
  const words = `${e.obs.join(" ")} ${e.status.join(" ")}`.toLowerCase();
  const proposed = e.proposal || e.offer !== null;
  if (/not considered/.test(words)) return "not_considered";
  if (/declin/.test(words)) return proposed ? "withdrew" : "declined";
  if (proposed) return "proposal";
  if (e.visit) return "visited";
  if (e.contact || e.obs.length || e.status.length || e.lastContact) return "contacted";
  return "mapped";
}

const NDA_SENT_RE = /nda[^.]*\b(sent|review|comments)\b/i;
const addUnique = (list, value) => {
  if (value && !list.includes(value)) list.push(value);
};

// rows: readSalesMap. summaryRows: readSummary. packages: [{ id, number, name, sourceValue, status, priority }].
// companies: [{ id, name }] já cadastradas. opportunities: [{ companyId, packageId }] já existentes. plans: ids dos
// pacotes que já têm plano de venda. mapping: { chave do pacote da planilha: packageId ou null (não importar) }; chave
// ausente = sugestão. sameCompanies: [[chaveA, chaveB]] que o vendedor disse serem a mesma.
function buildSalesMapPlan({ rows, summaryRows = [], packages, companies, opportunities, plans = [], mapping = {}, sameCompanies = [], fileHash = "" }) {
  const divergences = [];
  const packageById = new Map(packages.map((p) => [p.id, p]));

  // Pacotes da planilha e a correspondência.
  const sheetPackages = new Map();
  for (const r of rows) {
    const key = normalizeName(r.packageName);
    if (!sheetPackages.has(key)) sheetPackages.set(key, { key, name: r.packageName, rows: 0, sheets: [] });
    const sp = sheetPackages.get(key);
    sp.rows += 1;
    addUnique(sp.sheets, r.sheet);
  }
  // Vendas do resumo: mesmo nome de um pacote das abas de compradores = o mesmo pacote (mesma correspondência). Nome
  // repetido no próprio resumo (ex.: a mesma família em duas fases) vira outra entrada, com a fase no nome.
  const summaryKeys = new Set();
  for (const s of summaryRows) {
    let key = normalizeName(s.name);
    let name = s.name;
    if (summaryKeys.has(key)) {
      name = `${s.name} (${s.category ? `fase ${s.category}` : `${s.sheet}:${s.row}`})`;
      key = normalizeName(name);
    }
    summaryKeys.add(key);
    if (!sheetPackages.has(key)) sheetPackages.set(key, { key, name, rows: 0, sheets: [] });
    const sp = sheetPackages.get(key);
    addUnique(sp.sheets, s.sheet);
    sp.summary = s;
  }
  const companyKeys = new Set(rows.map((r) => normalizeName(r.company)));
  for (const sp of sheetPackages.values()) {
    sp.suggestion = suggestPackage(sp.name, packages);
    if (Object.prototype.hasOwnProperty.call(mapping, sp.key)) {
      const chosen = mapping[sp.key];
      sp.packageId = chosen && packageById.has(chosen) ? chosen : null;
      sp.chosen = true;
    } else {
      sp.packageId = sp.suggestion?.id ?? null;
      sp.chosen = false;
    }
    if (!sp.packageId) divergences.push({ code: "PACKAGE_UNMAPPED", package: sp.name, rows: sp.rows, skipped: sp.chosen });
    else if (BUYER_HIDDEN_STATUSES.includes(packageById.get(sp.packageId).status)) {
      const p = packageById.get(sp.packageId);
      divergences.push({ code: "PACKAGE_NOT_SHAREABLE", package: sp.name, packageNumber: p.number, packageName: p.name, status: p.status });
    }
    if (companyKeys.has(sp.key)) divergences.push({ code: "PACKAGE_LOOKS_LIKE_COMPANY", package: sp.name, sheets: sp.sheets });
  }

  // Empresas: as que o vendedor juntou viram uma só (a primeira do par dá o nome).
  const parent = new Map();
  const find = (k) => {
    while (parent.has(k) && parent.get(k) !== k) k = parent.get(k);
    return k;
  };
  for (const pair of Array.isArray(sameCompanies) ? sameCompanies : []) {
    if (!Array.isArray(pair) || pair.length !== 2) continue;
    const [a, b] = pair.map((k) => find(normalizeName(k)));
    if (a && b && a !== b) parent.set(b, a);
  }
  const existingByKey = new Map(companies.map((c) => [normalizeName(c.name), c]));
  const existingOpp = new Set(opportunities.map((o) => `${o.companyId}|${o.packageId}`));

  // Linhas dos pacotes com correspondência, juntadas por empresa e pacote.
  const entries = new Map();
  const companyAgg = new Map();
  for (const r of rows) {
    const sp = sheetPackages.get(normalizeName(r.packageName));
    if (!sp.packageId) continue;
    const ck = find(normalizeName(r.company));
    if (!companyAgg.has(ck)) companyAgg.set(ck, { key: ck, name: null, contact: null, email: null, nda: false, ndaSent: false, refs: [] });
    const c = companyAgg.get(ck);
    // Nome: o da primeira linha; numa junção, o da empresa que ficou (a primeira do par).
    if (!c.name || (normalizeName(c.name) !== ck && normalizeName(r.company) === ck)) c.name = r.company;
    if (r.contact && r.contact.includes("@")) c.email = c.email || r.contact.slice(0, 255);
    else if (r.contact) c.contact = c.contact || r.contact.slice(0, 200);
    if (r.nda) c.nda = true;
    if (r.obs && NDA_SENT_RE.test(r.obs)) c.ndaSent = true;
    c.refs.push({ sheet: r.sheet, row: r.row });

    const ek = `${ck}|${sp.packageId}`;
    if (!entries.has(ek)) {
      entries.set(ek, { companyKey: ck, packageId: sp.packageId, refs: [], contact: null, visit: false, proposal: false, offer: null, ct: false, obs: [], status: [], lastContact: null });
    }
    const e = entries.get(ek);
    e.refs.push({ sheet: r.sheet, row: r.row });
    e.contact = e.contact || r.contact;
    e.visit = e.visit || r.visit;
    e.proposal = e.proposal || r.proposal;
    e.ct = e.ct || r.ct;
    if (r.offer !== null) e.offer = Math.max(e.offer ?? 0, r.offer);
    addUnique(e.obs, r.obs);
    addUnique(e.status, r.status);
    if (r.lastContact && (!e.lastContact || r.lastContact > e.lastContact)) e.lastContact = r.lastContact;
  }

  // Empresas novas e as que já existem.
  const companyPlan = { create: [], existing: [] };
  for (const c of companyAgg.values()) {
    const existing = existingByKey.get(c.key);
    if (existing) {
      c.id = existing.id;
      companyPlan.existing.push({ key: c.key, id: existing.id, name: existing.name });
      continue;
    }
    const ndaStatus = c.nda ? (c.ndaSent ? "sent" : "signed") : "none";
    if (c.nda && c.ndaSent) divergences.push({ code: "NDA_SENT", company: c.name, refs: c.refs.slice(0, 5) });
    companyPlan.create.push({ key: c.key, name: c.name.slice(0, 200), contactName: c.contact, email: c.email, ndaStatus, refs: c.refs.slice(0, 5) });
  }

  // Possíveis duplicatas entre as empresas da carga (e as já cadastradas que ela usa).
  const names = [...companyAgg.values()].map((c) => ({ key: c.key, name: existingByKey.get(c.key)?.name || c.name }));
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      if (similarCompanies(names[i].key, names[j].key)) divergences.push({ code: "POSSIBLE_SAME_COMPANY", a: names[i], b: names[j] });
    }
  }

  // Linhas do funil.
  const oppPlan = { create: [], skip: [] };
  for (const e of entries.values()) {
    const c = companyAgg.get(e.companyKey);
    const p = packageById.get(e.packageId);
    const sheets = [...new Set(e.refs.map((r) => r.sheet))];
    if (e.refs.length > 1) {
      divergences.push({ code: sheets.length > 1 ? "REPEATED_IN_SHEETS" : "DUPLICATE_ROW", company: c.name, packageNumber: p.number, packageName: p.name, refs: e.refs });
    }
    if (c.id && existingOpp.has(`${c.id}|${e.packageId}`)) {
      oppPlan.skip.push({ company: c.name, packageNumber: p.number, packageName: p.name });
      continue;
    }
    const stage = deriveStage(e);
    if (e.offer !== null && !e.proposal) divergences.push({ code: "OFFER_WITHOUT_PROPOSAL", company: c.name, packageNumber: p.number, refs: e.refs });
    if (stage === "withdrew") divergences.push({ code: "DECLINED_AFTER_PROPOSAL", company: c.name, packageNumber: p.number, refs: e.refs });
    const note = [...e.obs, ...e.status.map((s) => `Status: ${s}`), ...(e.ct ? ["CT: TRUE"] : [])].join("\n") || null;
    oppPlan.create.push({
      companyKey: e.companyKey,
      company: c.name,
      packageId: e.packageId,
      packageNumber: p.number,
      packageName: p.name,
      stage,
      visited: e.visit,
      lastContactOn: e.lastContact,
      note,
      hasOffer: e.offer !== null,
      refs: e.refs
    });
  }

  // Planos de venda (resumo): só para pacote que ainda não tem plano; dois do resumo no mesmo pacote, vale o primeiro.
  const existingPlans = new Set(plans);
  const planPlan = { create: [], skip: [] };
  const planned = new Set();
  for (const sp of sheetPackages.values()) {
    const s = sp.summary;
    if (!s || !sp.packageId) continue;
    const p = packageById.get(sp.packageId);
    const ref = { sheet: s.sheet, row: s.row };
    if (planned.has(p.id)) {
      divergences.push({ code: "SUMMARY_SAME_PACKAGE", package: sp.name, packageNumber: p.number, packageName: p.name, refs: [ref] });
      continue;
    }
    planned.add(p.id);
    if (existingPlans.has(p.id)) {
      planPlan.skip.push({ sale: sp.name, packageNumber: p.number, packageName: p.name });
      continue;
    }
    if (s.category && p.priority != null && s.category !== p.priority) {
      divergences.push({ code: "PLAN_PHASE_DIFFERS", package: sp.name, packageNumber: p.number, phase: s.category, priority: p.priority, refs: [ref] });
    }
    if (s.plannedOn && s.expectedOn && s.expectedOn < s.plannedOn) {
      divergences.push({ code: "PLAN_EXPECTED_BEFORE_PLANNED", package: sp.name, packageNumber: p.number, plannedOn: s.plannedOn, expectedOn: s.expectedOn, refs: [ref] });
    }
    planPlan.create.push({
      sale: sp.name,
      packageId: p.id,
      packageNumber: p.number,
      packageName: p.name,
      estimate: s.estimate,
      replacement: s.replacement,
      plannedOn: s.plannedOn,
      expectedOn: s.expectedOn,
      approvedOn: s.approvedOn,
      statusNote: s.statusNote,
      nextStep: s.nextStep,
      refs: [ref]
    });
  }

  const byStage = {};
  for (const o of oppPlan.create) byStage[o.stage] = (byStage[o.stage] || 0) + 1;
  const summary = {
    rows: rows.length,
    sheetPackages: sheetPackages.size,
    mappedPackages: [...sheetPackages.values()].filter((s) => s.packageId).length,
    companiesNew: companyPlan.create.length,
    companiesExisting: companyPlan.existing.length,
    opportunitiesNew: oppPlan.create.length,
    opportunitiesSkipped: oppPlan.skip.length,
    closed: oppPlan.create.filter((o) => isClosed(o.stage)).length,
    offersLater: oppPlan.create.filter((o) => o.hasOffer).length,
    byStage,
    summaryRows: summaryRows.length,
    plansNew: planPlan.create.length,
    plansSkipped: planPlan.skip.length
  };

  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify({
        fileHash,
        map: [...sheetPackages.values()].map((s) => [s.key, s.packageId]),
        merge: [...parent.entries()].sort(),
        companies: companies.map((c) => [c.id, c.name]).sort(),
        opps: [...existingOpp].sort(),
        packages: packages.map((p) => [p.id, p.status, p.priority ?? null]).sort(),
        plans: [...existingPlans].sort()
      })
    )
    .digest("hex");

  return {
    packages: [...sheetPackages.values()].map(({ key, name, rows: n, sheets, suggestion, packageId, chosen, summary: s }) => ({
      key,
      name,
      rows: n,
      sheets,
      suggestion,
      packageId,
      chosen,
      phase: s?.category ?? null,
      inSummary: Boolean(s)
    })),
    companies: companyPlan,
    opportunities: oppPlan,
    plans: planPlan,
    divergences,
    summary,
    fingerprint
  };
}

module.exports = { readSalesMap, readSummary, buildSalesMapPlan, suggestPackage, similarCompanies, deriveStage };
