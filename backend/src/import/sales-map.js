"use strict";

const { createHash } = require("node:crypto");
const XLSX = require("xlsx");
const { normalizeName, isClosed } = require("../domain/buyer-funnel");
const { BUYER_HIDDEN_STATUSES } = require("../domain/constants");
const { chanceOf } = require("../domain/proposal");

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
// pacote (a de totais). A coluna Responsible não é lida (o responsável é o do pacote); nº de ofertas e melhor oferta
// também não: o sistema calcula pelas propostas.
//
// Etapa 2b (2026-12-21):
//   - Ofertas: "1st Offer" e "Best Offer R$" (ou "OFFER R$") de cada linha viram propostas de valor fechado da linha
//     empresa × pacote (a 1ª oferta é a versão 1 e a melhor, a 2, quando as duas existem e são diferentes). Moeda pelo
//     formato da célula (R$, €, $), real sem símbolo. A observação da linha vai nas condições da proposta. Só para
//     linha sem nenhuma proposta: rodar de novo não duplica.
//   - Plano de venda no topo da P3 (cabeçalho com Package e Asking Price ou as formas de venda, sem Company): preço
//     pedido, chance de cada forma de venda (Complete package, Components and materials, Closed gate), os subpacotes
//     como comentário de "por componentes" e Comments/Last update como nota. Só preenche campo vazio do plano.
//   - Matriz de preços por unidade (Support Facilities): cabeçalho com a 1ª célula vazia e as empresas nas outras;
//     cada linha é um pacote (Cables Scrap, Tools...) e cada célula com valor é uma proposta por kg da empresa.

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
    else if (h === "1stoffer") cols.firstOffer = i;
    else if (["bestofferr", "offerr", "offer", "bestoffer"].includes(h)) cols.offer.push(i);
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

// Oferta de uma célula: valor e moeda pelo formato mostrado (R$, €, $); sem símbolo, real (as colunas de oferta da
// planilha do cliente são em R$). Zero ou vazio: null.
function offerCell(raw, shown) {
  const n = amount(raw);
  if (n === null || n <= 0) return null;
  const s = String(shown ?? "");
  const currency = /R\$/.test(s) ? "BRL" : /€|EUR/i.test(s) ? "EUR" : /\$|USD/i.test(s) ? "USD" : "BRL";
  return { amount: Math.round(n * 100) / 100, currency };
}

const grids = (ws) => ({
  start: XLSX.utils.decode_range(ws["!ref"]).s.r,
  grid: XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true }).slice(0, MAX_ROWS),
  shown: XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: null, blankrows: true }).slice(0, MAX_ROWS)
});

// Linhas de funil de todas as abas, com aba e nº da linha (como no Excel).
function readSalesMap(workbook) {
  const rows = [];
  for (const sheet of workbook.SheetNames) {
    const ws = workbook.Sheets[sheet];
    if (!ws || !ws["!ref"]) continue;
    const { start, grid, shown } = grids(ws);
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
      const view = (i2) => (i2 === undefined ? null : (shown[i] || [])[i2]);
      pkg = text(at(cols.package)) || pkg;
      const company = text(at(cols.company));
      if (!company || !pkg) return;
      const best = cols.offer.map((c) => offerCell(at(c), view(c))).filter(Boolean).sort((a, b) => b.amount - a.amount)[0] || null;
      const first = cols.firstOffer === undefined ? null : offerCell(at(cols.firstOffer), view(cols.firstOffer));
      const offers = [best, first].filter(Boolean).map((o) => o.amount);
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
        firstOffer: first,
        bestOffer: best,
        unitPrice: null,
        obs: text(at(cols.obs)),
        status: text(at(cols.status)),
        lastContact: dateOf(at(cols.lastContact))
      });
    });
  }
  return rows;
}

// Matriz de preços por unidade (aba Support Facilities): cabeçalho com a 1ª célula vazia e duas ou mais empresas; cada
// linha seguinte, até a primeira em branco, tem o pacote na 1ª célula e o preço por kg de cada empresa (célula com
// símbolo de moeda). Aba com bloco de compradores ou resumo não é matriz.
function readUnitPrices(workbook) {
  const rows = [];
  for (const sheet of workbook.SheetNames) {
    const ws = workbook.Sheets[sheet];
    if (!ws || !ws["!ref"]) continue;
    const { start, grid, shown } = grids(ws);
    const hs = (cells) => (cells || []).map(header);
    if (grid.some((cells) => hs(cells).includes("package"))) continue;
    for (let i = 0; i < grid.length; i++) {
      const cells = grid[i] || [];
      const names = cells.slice(1).map(text);
      if (text(cells[0]) || names.filter(Boolean).length < 2 || cells.slice(1).some((c) => typeof c === "number")) continue;
      for (let j = i + 1; j < grid.length && !isBlank(grid[j]); j++) {
        const line = grid[j] || [];
        const pkg = text(line[0]);
        if (!pkg) continue;
        names.forEach((company, k) => {
          const shownCell = String((shown[j] || [])[k + 1] ?? "");
          if (!company || !/R\$|€|\$/.test(shownCell)) return;
          const price = offerCell(line[k + 1], shownCell);
          if (!price) return;
          rows.push({
            sheet,
            row: start + j + 1,
            packageName: pkg,
            company,
            contact: null,
            visit: false,
            proposal: true,
            nda: false,
            ct: false,
            offer: null,
            firstOffer: null,
            bestOffer: null,
            unitPrice: { ...price, unit: "kg" },
            obs: null,
            status: null,
            lastContact: null
          });
        });
      }
      break;
    }
  }
  return rows;
}

// Plano de venda no topo da P3: cabeçalho com Package e Asking Price (ou as formas de venda), sem Company. Lido até a
// primeira linha sem pacote (a de totais).
function sellingColumns(cells) {
  const cols = { asking: [] };
  cells.forEach((cell, i) => {
    const h = header(cell);
    if (!h) return;
    const set = (k) => cols[k] === undefined && (cols[k] = i);
    if (h === "package") set("package");
    else if (h.startsWith("askingprice")) cols.asking.push({ i, currency: h.includes("eur") ? "EUR" : h.includes("usd") ? "USD" : h.includes("brl") || h.endsWith("r") ? "BRL" : null });
    else if (h.startsWith("completepackage")) set("complete");
    else if (h.startsWith("components")) set("components");
    else if (h.startsWith("closedgate")) set("closedGate");
    else if (h.startsWith("subpackage")) set("subpackages");
    else if (h.startsWith("comment")) set("comments");
    else if (h.startsWith("lastupdate")) set("lastUpdate");
  });
  return cols;
}

function readSellingPlan(workbook) {
  const out = [];
  for (const sheet of workbook.SheetNames) {
    const ws = workbook.Sheets[sheet];
    if (!ws || !ws["!ref"]) continue;
    const { start, grid, shown } = grids(ws);
    const at = grid.findIndex((cells) => {
      const hs = (cells || []).map(header);
      return hs.includes("package") && !hs.includes("company") && !hs.includes("category") && hs.some((h) => h.startsWith("askingprice") || h.startsWith("completepackage") || h.startsWith("closedgate"));
    });
    if (at < 0) continue;
    const cols = sellingColumns(grid[at]);
    // A moeda da coluna em euro vale primeiro (é o preço original; a de dólar é conta da planilha).
    cols.asking.sort((a, b) => (a.currency === "EUR" ? -1 : 0) - (b.currency === "EUR" ? -1 : 0));
    for (let i = at + 1; i < grid.length; i++) {
      const cells = grid[i] || [];
      const name = text(cells[cols.package]);
      if (!name) break;
      const cell = (k) => (cols[k] === undefined ? null : cells[cols[k]]);
      let asking = null;
      for (const a of cols.asking) {
        const m = moneyCell(cells[a.i], (shown[i] || [])[a.i]);
        if (m) {
          asking = { amount: m.amount, currency: a.currency || m.currency };
          break;
        }
      }
      const option = (k, comment = null) => ({ chance: chanceOf(text(cell(k))), comment: comment?.slice(0, 300) || null });
      const note = [text(cell("comments")), text(cell("lastUpdate"))].filter(Boolean).join(" · ");
      out.push({
        sheet,
        row: start + i + 1,
        name,
        asking,
        options: { complete: option("complete"), components: option("components", text(cell("subpackages"))), closedGate: option("closedGate") },
        optionsNote: note.slice(0, 500) || null
      });
    }
  }
  return out;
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

// Recomendações (2026-12-22) para o nome da planilha que não teve sugestão única: os pacotes mais parecidos, pelas
// palavras em comum (sem plural nem palavras de ligação; palavra que começa a outra, com 4 letras ou mais, também
// conta), até 3, do mais parecido para o menos. Não escolhem sozinhas: o admin confirma na prévia.
const STOP_WORDS = new Set(["and", "e", "de", "do", "da", "dos", "das", "of", "the", "for", "para", "com", "with", "em", "in", "a", "o"]);
const tokensOf = (text) => [...new Set(singular(normalizeName(text)).split(" ").filter((w) => w && !STOP_WORDS.has(w)))];
const sameWord = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));

function similarity(a, b) {
  if (!a.length || !b.length) return 0;
  const matches = a.filter((w) => b.some((x) => sameWord(w, x))).length;
  return matches / (a.length + b.length - matches);
}

function rankPackages(name, packages, { limit = 3, min = 0.25 } = {}) {
  const words = tokensOf(name);
  return packages
    .map((p) => ({ p, score: Math.max(similarity(words, tokensOf(p.name)), similarity(words, tokensOf(p.sourceValue || ""))) }))
    .filter((x) => x.score >= min)
    .sort((x, y) => y.score - x.score || x.p.number - y.p.number)
    .slice(0, limit)
    .map(({ p, score }) => ({ id: p.id, number: p.number, name: p.name, status: p.status, score: Math.round(score * 100) / 100 }));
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


// Versões de proposta de uma linha da planilha: 1ª oferta e melhor oferta (as duas, se diferentes), ou o preço por kg.
function offersOf(r) {
  const ref = { sheet: r.sheet, row: r.row };
  const terms = r.obs ? r.obs.slice(0, 4000) : null;
  const lump = (o) => ({ priceType: "lump_sum", amount: o.amount, currency: o.currency, unit: null, terms, ref });
  if (r.unitPrice) return [{ priceType: "unit", amount: r.unitPrice.amount, currency: r.unitPrice.currency, unit: r.unitPrice.unit, terms, ref }];
  if (r.firstOffer && r.bestOffer && r.firstOffer.amount !== r.bestOffer.amount) return [lump(r.firstOffer), lump(r.bestOffer)];
  const one = r.bestOffer || r.firstOffer;
  return one ? [lump(one)] : [];
}

// rows: readSalesMap e readUnitPrices. summaryRows: readSummary. sellingRows: readSellingPlan. packages: [{ id, number,
// name, sourceValue, status, phase }]. companies: [{ id, name }] já cadastradas. opportunities: [{ companyId,
// packageId, hasProposals }] já existentes. plans: planos que já existem, [{ packageId, filled: [campos da P3 já
// preenchidos] }] (ou só o id). mapping: { chave do pacote da planilha: packageId ou null (não importar) }; chave
// ausente = sugestão. sameCompanies: [[chaveA, chaveB]] que o vendedor disse serem a mesma.
function buildSalesMapPlan({ rows, summaryRows = [], sellingRows = [], packages, companies, opportunities, plans = [], mapping = {}, sameCompanies = [], fileHash = "" }) {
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
  // Plano do topo da P3: mesma regra do resumo (nome igual = mesmo pacote).
  const sellingKeys = new Set();
  for (const s of sellingRows) {
    let key = normalizeName(s.name);
    let name = s.name;
    if (sellingKeys.has(key)) {
      name = `${s.name} (${s.sheet}:${s.row})`;
      key = normalizeName(name);
    }
    sellingKeys.add(key);
    if (!sheetPackages.has(key)) sheetPackages.set(key, { key, name, rows: 0, sheets: [] });
    const sp = sheetPackages.get(key);
    addUnique(sp.sheets, s.sheet);
    sp.selling = s;
  }
  const companyKeys = new Set(rows.map((r) => normalizeName(r.company)));
  // A matriz de preços não diz a unidade: o sistema lê como preço por kg (o que as observações da planilha dizem).
  const unitSheets = [...new Set(rows.filter((r) => r.unitPrice).map((r) => r.sheet))];
  if (unitSheets.length) divergences.push({ code: "UNIT_PRICES_PER_KG", sheets: unitSheets, rows: rows.filter((r) => r.unitPrice).length });
  for (const sp of sheetPackages.values()) {
    sp.suggestion = suggestPackage(sp.name, packages);
    sp.candidates = sp.suggestion ? [] : rankPackages(sp.name, packages);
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
  const withProposals = new Set(opportunities.filter((o) => o.hasProposals).map((o) => `${o.companyId}|${o.packageId}`));
  // Minuta de contrato (CT, 2026-12-22): linha que já existe só ganha "de acordo" se ainda não tem minuta marcada.
  const withContract = new Set(opportunities.filter((o) => o.contractStatus && o.contractStatus !== "none").map((o) => `${o.companyId}|${o.packageId}`));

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
      entries.set(ek, { companyKey: ck, packageId: sp.packageId, refs: [], contact: null, visit: false, proposal: false, offer: null, offers: [], ct: false, obs: [], status: [], lastContact: null });
    }
    const e = entries.get(ek);
    e.refs.push({ sheet: r.sheet, row: r.row });
    e.contact = e.contact || r.contact;
    e.visit = e.visit || r.visit;
    e.proposal = e.proposal || r.proposal;
    e.ct = e.ct || r.ct;
    if (r.offer !== null) e.offer = Math.max(e.offer ?? 0, r.offer);
    e.offers.push(...offersOf(r));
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

  // Linhas do funil e as propostas (só para linha sem nenhuma proposta).
  const oppPlan = { create: [], skip: [] };
  // CT verdadeiro = minuta "de acordo" (sem data: a planilha não diz quando).
  const contractPlan = { fill: [] };
  const proposalPlan = { create: [], skip: [] };
  for (const e of entries.values()) {
    const c = companyAgg.get(e.companyKey);
    const p = packageById.get(e.packageId);
    const sheets = [...new Set(e.refs.map((r) => r.sheet))];
    if (e.refs.length > 1) {
      divergences.push({ code: sheets.length > 1 ? "REPEATED_IN_SHEETS" : "DUPLICATE_ROW", company: c.name, packageNumber: p.number, packageName: p.name, refs: e.refs });
    }
    const exists = Boolean(c.id && existingOpp.has(`${c.id}|${e.packageId}`));
    if (e.offers.length) {
      const brief = { companyKey: e.companyKey, company: c.name, packageId: e.packageId, packageNumber: p.number, packageName: p.name };
      if (exists && withProposals.has(`${c.id}|${e.packageId}`)) proposalPlan.skip.push({ company: c.name, packageNumber: p.number, packageName: p.name });
      else proposalPlan.create.push({ ...brief, existing: exists, versions: e.offers });
    }
    if (exists) {
      oppPlan.skip.push({ company: c.name, packageNumber: p.number, packageName: p.name });
      if (e.ct && !withContract.has(`${c.id}|${e.packageId}`)) contractPlan.fill.push({ companyId: c.id, company: c.name, packageId: e.packageId, packageNumber: p.number, packageName: p.name });
      continue;
    }
    const stage = deriveStage(e);
    if (e.offer !== null && !e.proposal) divergences.push({ code: "OFFER_WITHOUT_PROPOSAL", company: c.name, packageNumber: p.number, refs: e.refs });
    if (stage === "withdrew") divergences.push({ code: "DECLINED_AFTER_PROPOSAL", company: c.name, packageNumber: p.number, refs: e.refs });
    const note = [...e.obs, ...e.status.map((s) => `Status: ${s}`)].join("\n") || null;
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
      contractStatus: e.ct ? "agreed" : "none",
      hasOffer: e.offer !== null,
      refs: e.refs
    });
  }

  // Planos de venda. Resumo: só para pacote que ainda não tem plano; dois do resumo no mesmo pacote, vale o primeiro.
  // Topo da P3: preenche só os campos vazios (num plano novo ou num que já existe).
  const planInfo = new Map(plans.map((x) => (typeof x === "string" ? [x, { packageId: x, filled: [] }] : [x.packageId, { packageId: x.packageId, filled: x.filled || [] }])));
  const existingPlans = new Set(planInfo.keys());
  const planPlan = { create: [], fill: [], skip: [] };
  const createdPlans = new Map();
  const sellingOf = (sel, filled) => {
    if (!sel) return {};
    const out = {};
    if (sel.asking && !filled.includes("asking")) out.asking = sel.asking;
    for (const k of ["complete", "components", "closedGate"]) if ((sel.options[k].chance || sel.options[k].comment) && !filled.includes(k)) out[k] = sel.options[k];
    if (sel.optionsNote && !filled.includes("optionsNote")) out.optionsNote = sel.optionsNote;
    return out;
  };
  const planned = new Set();
  const phasePlan = { fill: [] };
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
    // Fase do pacote (2026-12-22): a "Category" do Summary preenche a fase do pacote que ainda não tem; com fase
    // diferente, fica a do pacote e a divergência aparece.
    if (s.category && s.category <= 99) {
      if (p.phase == null) phasePlan.fill.push({ packageId: p.id, packageNumber: p.number, packageName: p.name, sale: sp.name, phase: s.category });
      else if (s.category !== p.phase) {
        divergences.push({ code: "PLAN_PHASE_DIFFERS", package: sp.name, packageNumber: p.number, phase: s.category, packagePhase: p.phase, refs: [ref] });
      }
    }
    if (existingPlans.has(p.id)) {
      planPlan.skip.push({ sale: sp.name, packageNumber: p.number, packageName: p.name });
      continue;
    }
    if (s.plannedOn && s.expectedOn && s.expectedOn < s.plannedOn) {
      divergences.push({ code: "PLAN_EXPECTED_BEFORE_PLANNED", package: sp.name, packageNumber: p.number, plannedOn: s.plannedOn, expectedOn: s.expectedOn, refs: [ref] });
    }
    const created = {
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
      selling: {},
      refs: [ref]
    };
    planPlan.create.push(created);
    createdPlans.set(p.id, created);
  }
  const sold = new Set();
  for (const sp of sheetPackages.values()) {
    const sel = sp.selling;
    if (!sel || !sp.packageId || sold.has(sp.packageId)) continue;
    sold.add(sp.packageId);
    const p = packageById.get(sp.packageId);
    const ref = { sheet: sel.sheet, row: sel.row };
    if (createdPlans.has(p.id)) {
      const c = createdPlans.get(p.id);
      c.selling = sellingOf(sel, []);
      c.refs.push(ref);
      continue;
    }
    const fields = sellingOf(sel, planInfo.get(p.id)?.filled || []);
    if (!Object.keys(fields).length) continue;
    if (existingPlans.has(p.id)) planPlan.fill.push({ sale: sp.name, packageId: p.id, packageNumber: p.number, packageName: p.name, selling: fields, fields: Object.keys(fields), refs: [ref] });
    else {
      const c = { sale: sp.name, packageId: p.id, packageNumber: p.number, packageName: p.name, estimate: null, replacement: null, plannedOn: null, expectedOn: null, approvedOn: null, statusNote: null, nextStep: null, selling: fields, refs: [ref] };
      planPlan.create.push(c);
      createdPlans.set(p.id, c);
    }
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
    contractsAgreed: oppPlan.create.filter((o) => o.contractStatus === "agreed").length + contractPlan.fill.length,
    contractsFilled: contractPlan.fill.length,
    phasesFilled: phasePlan.fill.length,
    closed: oppPlan.create.filter((o) => isClosed(o.stage)).length,
    byStage,
    summaryRows: summaryRows.length,
    sellingRows: sellingRows.length,
    plansNew: planPlan.create.length,
    plansFilled: planPlan.fill.length,
    plansSkipped: planPlan.skip.length,
    proposalsNew: proposalPlan.create.reduce((n, x) => n + x.versions.length, 0),
    proposalRows: proposalPlan.create.length,
    proposalsSkipped: proposalPlan.skip.length,
    unitPrices: rows.filter((r) => r.unitPrice).length
  };

  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify({
        fileHash,
        map: [...sheetPackages.values()].map((s) => [s.key, s.packageId]),
        merge: [...parent.entries()].sort(),
        companies: companies.map((c) => [c.id, c.name]).sort(),
        opps: [...existingOpp].sort(),
        withProposals: [...withProposals].sort(),
        withContract: [...withContract].sort(),
        packages: packages.map((p) => [p.id, p.status, p.phase ?? null]).sort(),
        plans: [...planInfo.values()].map((x) => [x.packageId, [...x.filled].sort()]).sort()
      })
    )
    .digest("hex");

  return {
    packages: [...sheetPackages.values()].map(({ key, name, rows: n, sheets, suggestion, candidates, packageId, chosen, summary: s, selling }) => ({
      key,
      name,
      rows: n,
      sheets,
      suggestion,
      candidates,
      packageId,
      chosen,
      phase: s?.category ?? null,
      inSummary: Boolean(s),
      inSellingPlan: Boolean(selling)
    })),
    companies: companyPlan,
    opportunities: oppPlan,
    contracts: contractPlan,
    phases: phasePlan,
    proposals: proposalPlan,
    plans: planPlan,
    divergences,
    summary,
    fingerprint
  };
}

module.exports = { readSalesMap, readSummary, readUnitPrices, readSellingPlan, buildSalesMapPlan, suggestPackage, rankPackages, similarCompanies, deriveStage };
