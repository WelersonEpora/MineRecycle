"use strict";

const path = require("node:path");
const { QueryTypes } = require("sequelize");
const { createHash, randomUUID } = require("node:crypto");
const { sequelize, BuyerCompany, BuyerOpportunity, BuyerOpportunityEvent, PackageSalePlan, Package } = require("../models");
const { NotFoundError, ValidationError, ConflictError } = require("../shared/errors");
const { isUuid } = require("../shared/validate");
const { storage, keys } = require("../storage");
const { readWorkbook } = require("../import/lot-sheet");
const { readSalesMap, readSummary, readUnitPrices, readSellingPlan, buildSalesMapPlan } = require("../import/sales-map");
const proposalService = require("./proposal.service");
const { OPTION_COLUMNS } = require("./sale-plan.service");

// Importação da planilha de acompanhamento das vendas (Sales Map), processo de venda etapa 1 (2026-12-20). Mesmo
// caminho da importação de lotes: o arquivo fica guardado só até o fim (imports/<id>), a prévia não grava nada e a
// confirmação refaz o plano e só grava se nada mudou (impressão digital), numa transação com trava.
// Só cria: empresas que ainda não existem e linhas de funil que ainda não existem. Rodar de novo não duplica.
// Etapa 2a (2026-12-21): a aba de resumo cria o plano de venda dos pacotes que ainda não têm (estimativa, reposição,
// datas, situação e próximo passo). O arquivo não é guardado como anexo.
// Etapa 2b (2026-12-21): as ofertas viram propostas (só em linha sem proposta), a matriz de preços por kg (Support
// Facilities) cria linhas e propostas, e o plano do topo da P3 preenche preço pedido e formas de venda (só campo vazio).

const IMPORT_EXTENSIONS = [".xlsx", ".xlsm", ".xls"];
const LOCK_KEY = 72616002;
const MAX_REPORT_ITEMS = 500;

async function loadFile(importId) {
  if (!isUuid(importId)) throw new NotFoundError("Import not found.", null, "IMPORT_NOT_FOUND");
  let buffer;
  try {
    buffer = await storage.get(keys.importFile(importId.toLowerCase()));
  } catch (_err) {
    throw new NotFoundError("Import not found or already finished. Upload the file again.", null, "IMPORT_NOT_FOUND");
  }
  const workbook = readWorkbook(buffer);
  if (!workbook) throw new ValidationError("Could not read the spreadsheet.", null, "IMPORT_UNREADABLE");
  return { workbook, fileHash: createHash("sha256").update(buffer).digest("hex") };
}

function options(body = {}) {
  const mapping = body.packages && typeof body.packages === "object" && !Array.isArray(body.packages) ? body.packages : {};
  const sameCompanies = Array.isArray(body.sameCompanies) ? body.sameCompanies.filter((p) => Array.isArray(p) && p.length === 2).map((p) => p.map(String)) : [];
  return { mapping, sameCompanies };
}

async function plan(importId, body, transaction) {
  const { workbook, fileHash } = await loadFile(importId);
  const rows = [...readSalesMap(workbook), ...readUnitPrices(workbook)];
  const summaryRows = readSummary(workbook);
  const sellingRows = readSellingPlan(workbook);
  if (!rows.length && !summaryRows.length && !sellingRows.length) throw new ValidationError("No buyer rows found (a header with Package and Company).", null, "SALES_MAP_EMPTY");
  const packages = await sequelize.query(
    `SELECT p.id, p.number, p.name, p.source_value AS "sourceValue", p.status,
            p.phase
       FROM package p ORDER BY p.number`,
    { type: QueryTypes.SELECT, transaction }
  );
  // Campos da P3 já preenchidos em cada plano (a importação só preenche os vazios).
  const plans = (await PackageSalePlan.findAll({ transaction })).map((sp) => ({
    packageId: sp.packageId,
    filled: [
      ...(sp.askingAmount !== null ? ["asking"] : []),
      ...Object.entries(OPTION_COLUMNS)
        .filter(([, [chance, comment]]) => sp[chance] || sp[comment])
        .map(([k]) => k),
      ...(sp.optionsNote ? ["optionsNote"] : [])
    ]
  }));
  const companies = (await BuyerCompany.findAll({ attributes: ["id", "name"], transaction })).map((c) => c.get({ plain: true }));
  const opportunities = await sequelize.query(
    `SELECT o.company_id AS "companyId", o.package_id AS "packageId", EXISTS (SELECT 1 FROM buyer_proposal bp WHERE bp.opportunity_id = o.id) AS "hasProposals",
            o.contract_status AS "contractStatus"
       FROM buyer_opportunity o`,
    { type: QueryTypes.SELECT, transaction }
  );
  const result = buildSalesMapPlan({ rows, summaryRows, sellingRows, packages, companies, opportunities, plans, ...options(body), fileHash });
  return { result, packages };
}

const cut = (list) => ({ items: list.slice(0, MAX_REPORT_ITEMS), total: list.length });

function report(importId, { result, packages }) {
  return {
    importId,
    summary: result.summary,
    packages: result.packages,
    systemPackages: packages.map((p) => ({ id: p.id, number: p.number, name: p.name, status: p.status })),
    companies: { create: cut(result.companies.create.map(({ key, name, contactName, email, ndaStatus }) => ({ key, name, contactName, email, ndaStatus }))), existing: cut(result.companies.existing) },
    opportunities: {
      create: cut(result.opportunities.create.map(({ company, packageNumber, packageName, stage, visited, lastContactOn, refs }) => ({ company, packageNumber, packageName, stage, visited, lastContactOn, refs }))),
      skip: cut(result.opportunities.skip)
    },
    contracts: { fill: cut(result.contracts.fill.map(({ companyId: _c, packageId: _p, ...x }) => x)) },
    phases: { fill: cut(result.phases.fill.map(({ packageId: _p, ...x }) => x)) },
    plans: { create: cut(result.plans.create.map(({ packageId: _id, ...p }) => p)), fill: cut(result.plans.fill.map(({ packageId: _id, ...p }) => p)), skip: cut(result.plans.skip) },
    proposals: {
      create: cut(result.proposals.create.map(({ company, packageNumber, packageName, existing, versions }) => ({ company, packageNumber, packageName, existing, versions: versions.map(({ terms: _t, ...v }) => v) }))),
      skip: cut(result.proposals.skip)
    },
    divergences: cut(result.divergences),
    fingerprint: result.fingerprint
  };
}

async function start(file) {
  if (!file) throw new ValidationError("No file received.", { field: "file", code: "required" });
  const ext = path.extname(Buffer.from(String(file.originalname || ""), "latin1").toString("utf8")).toLowerCase();
  if (!IMPORT_EXTENSIONS.includes(ext)) throw new ValidationError("Send an Excel file (.xlsx, .xlsm or .xls).", { field: "file" }, "IMPORT_FILE_TYPE");
  if (!readWorkbook(file.buffer)) throw new ValidationError("Could not read the spreadsheet.", null, "IMPORT_UNREADABLE");
  const importId = randomUUID();
  await storage.put(keys.importFile(importId), file.buffer);
  try {
    return report(importId, await plan(importId, {}));
  } catch (err) {
    await cancel(importId);
    throw err;
  }
}

async function preview(importId, body = {}) {
  return report(importId, await plan(importId, body));
}

async function cancel(importId) {
  if (!isUuid(importId)) return;
  await storage.remove(keys.importFile(importId.toLowerCase())).catch(() => {});
}

const refsText = (refs) => refs.map((r) => `${r.sheet}:${r.row}`).join(", ");

// Campos do topo da P3 em colunas do plano.
function sellingColumnsOf(selling = {}) {
  const out = {};
  if (selling.asking) Object.assign(out, { askingAmount: selling.asking.amount, askingCurrency: selling.asking.currency });
  for (const [k, [chance, comment]] of Object.entries(OPTION_COLUMNS)) {
    if (!selling[k]) continue;
    out[chance] = selling[k].chance;
    out[comment] = selling[k].comment;
  }
  if (selling.optionsNote) out.optionsNote = selling.optionsNote;
  return out;
}

async function apply(result, userId, transaction) {
  const idByKey = new Map(result.companies.existing.map((c) => [c.key, c.id]));
  const oppIds = new Map();
  for (const c of result.companies.create) {
    const created = await BuyerCompany.create(
      { name: c.name, contactName: c.contactName, email: c.email, ndaStatus: c.ndaStatus, createdBy: userId, updatedBy: userId },
      { transaction }
    );
    idByKey.set(c.key, created.id);
  }
  for (const o of result.opportunities.create) {
    const created = await BuyerOpportunity.create(
      {
        companyId: idByKey.get(o.companyKey),
        packageId: o.packageId,
        stage: o.stage,
        visited: o.visited,
        lastContactOn: o.lastContactOn,
        note: o.note,
        contractStatus: o.contractStatus,
        createdBy: userId,
        updatedBy: userId
      },
      { transaction }
    );
    await BuyerOpportunityEvent.create({ opportunityId: created.id, kind: "import", toStage: o.stage, text: refsText(o.refs), userId }, { transaction });
    oppIds.set(`${o.companyKey}|${o.packageId}`, created.id);
  }
  // CT verdadeiro numa linha que já existe e ainda não tinha minuta: "de acordo", com o registro no histórico. A linha
  // "CT: TRUE" que a importação antiga punha na observação sai.
  for (const x of result.contracts.fill) {
    const o = await BuyerOpportunity.findOne({ where: { companyId: x.companyId, packageId: x.packageId, contractStatus: "none" }, transaction });
    if (!o) continue;
    const note = (o.note || "").split("\n").filter((l) => l.trim() !== "CT: TRUE").join("\n").trim() || null;
    await o.update({ contractStatus: "agreed", note, updatedBy: userId }, { transaction });
    await BuyerOpportunityEvent.create({ opportunityId: o.id, kind: "contract", text: "agreed", bySystem: true, userId }, { transaction });
  }
  // Fase do pacote pela "Category" do Summary, só onde ainda não há fase.
  for (const x of result.phases.fill) {
    await Package.update({ phase: x.phase, updatedBy: userId }, { where: { id: x.packageId, phase: null }, transaction });
  }
  for (const p of result.plans.create) {
    await PackageSalePlan.create(
      {
        packageId: p.packageId,
        estimateAmount: p.estimate?.amount ?? null,
        estimateCurrency: p.estimate?.currency ?? null,
        replacementAmount: p.replacement?.amount ?? null,
        replacementCurrency: p.replacement?.currency ?? null,
        plannedOn: p.plannedOn,
        expectedOn: p.expectedOn,
        approvedOn: p.approvedOn,
        statusNote: p.statusNote,
        nextStep: p.nextStep,
        ...sellingColumnsOf(p.selling),
        updatedBy: userId
      },
      { transaction }
    );
  }
  for (const p of result.plans.fill) {
    await PackageSalePlan.update({ ...sellingColumnsOf(p.selling), updatedBy: userId }, { where: { packageId: p.packageId }, transaction });
  }
  // Propostas: versões na ordem da planilha; a observação da linha vai nas condições, com a aba e a linha.
  for (const x of result.proposals.create) {
    let oppId = oppIds.get(`${x.companyKey}|${x.packageId}`);
    if (!oppId) {
      const companyId = idByKey.get(x.companyKey);
      const o = await BuyerOpportunity.findOne({ where: { companyId, packageId: x.packageId }, attributes: ["id"], transaction });
      oppId = o.id;
    }
    for (const v of x.versions) {
      const terms = [v.terms, `${v.ref.sheet}:${v.ref.row}`].filter(Boolean).join("\n");
      await proposalService.create(oppId, { priceType: v.priceType, amount: v.amount, currency: v.currency, unit: v.unit, terms }, userId, { transaction });
    }
  }
}

async function commit(importId, body, userId) {
  const summary = await sequelize.transaction(async (transaction) => {
    await sequelize.query(`SELECT pg_advisory_xact_lock(${LOCK_KEY})`, { transaction });
    const { result } = await plan(importId, body, transaction);
    if (result.fingerprint !== body?.fingerprint) {
      throw new ConflictError("The data changed since the preview. Review the import again.", null, "IMPORT_STALE");
    }
    await apply(result, userId, transaction);
    return result.summary;
  });
  await cancel(importId);
  return { summary };
}

module.exports = { start, preview, commit, cancel };
