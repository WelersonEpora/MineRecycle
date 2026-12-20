"use strict";

const { QueryTypes } = require("sequelize");
const { sequelize, BuyerCompany, BuyerOpportunity, BuyerOpportunityEvent, AccessLink, Package } = require("../models");
const { NotFoundError, ConflictError } = require("../shared/errors");
const { requiredString, optionalString, oneOf, uuid, fail } = require("../shared/validate");
const { STAGES, NDA_STATUSES, autoAdvance, stageAfterContact, normalizeName, stageCounts, mostAdvanced } = require("../domain/buyer-funnel");
const { linkState } = require("../domain/access-policy");
const logger = require("../shared/logger");

// Processo de venda, etapa 1 (protótipo aprovado em 2026-12-20): cadastro de empresas compradoras e funil por pacote.
// Só a equipe vê. "Link enviado" e "Viu o material" o sistema marca (linkSent e markViewed); o resto, o vendedor.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function optionalDate(value, field) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !DATE_RE.test(value) || Number.isNaN(new Date(`${value}T00:00:00Z`).getTime())) fail(field, "invalid");
  return value;
}

// ---------------------------------------------------------------- empresas

function companyInput(body, partial = false) {
  const out = {};
  const has = (k) => !partial || body[k] !== undefined;
  if (has("name")) out.name = requiredString(body.name, "name", { max: 200 });
  if (has("kind")) out.kind = optionalString(body.kind, "kind", { max: 60 });
  if (has("origin")) out.origin = optionalString(body.origin, "origin", { max: 60 });
  if (has("contactName")) out.contactName = optionalString(body.contactName, "contactName", { max: 200 });
  if (has("email")) out.email = optionalString(body.email, "email", { max: 255 });
  if (has("phone")) out.phone = optionalString(body.phone, "phone", { max: 60 });
  if (has("ndaStatus")) out.ndaStatus = oneOf(body.ndaStatus ?? "none", "ndaStatus", NDA_STATUSES);
  if (has("ndaDate")) out.ndaDate = optionalDate(body.ndaDate, "ndaDate");
  if (has("notes")) out.notes = optionalString(body.notes, "notes", { max: 4000 });
  return out;
}

// Nome igual a outro (sem maiúsculas, acentos e pontuação) é a mesma empresa.
async function assertNameFree(name, exceptId = null, transaction) {
  const key = normalizeName(name);
  const all = await BuyerCompany.findAll({ attributes: ["id", "name"], transaction });
  const clash = all.find((c) => c.id !== exceptId && normalizeName(c.name) === key);
  if (clash) throw new ConflictError("There is already a company with this name.", { field: "name", existing: clash.name }, "COMPANY_NAME_TAKEN");
}

function companyDto(c, extra = {}) {
  return {
    id: c.id,
    name: c.name,
    kind: c.kind,
    origin: c.origin,
    contactName: c.contactName,
    email: c.email,
    phone: c.phone,
    ndaStatus: c.ndaStatus,
    ndaDate: c.ndaDate,
    notes: c.notes,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    ...extra
  };
}

async function listCompanies() {
  const companies = await BuyerCompany.findAll({ order: [["name", "ASC"]] });
  const opps = await sequelize.query(
    `SELECT company_id AS "companyId", stage, last_contact_on AS "lastContactOn" FROM buyer_opportunity`,
    { type: QueryTypes.SELECT }
  );
  const links = await sequelize.query(`SELECT company_id AS "companyId", count(*)::int AS n FROM access_link WHERE company_id IS NOT NULL GROUP BY company_id`, {
    type: QueryTypes.SELECT
  });
  const linkCount = new Map(links.map((l) => [l.companyId, l.n]));
  const byCompany = new Map();
  for (const o of opps) {
    if (!byCompany.has(o.companyId)) byCompany.set(o.companyId, []);
    byCompany.get(o.companyId).push(o);
  }
  return companies.map((c) => {
    const rows = byCompany.get(c.id) || [];
    const last = rows.map((r) => r.lastContactOn).filter(Boolean).sort().pop() || null;
    return companyDto(c, { packageCount: rows.length, bestStage: mostAdvanced(rows.map((r) => r.stage)), lastContactOn: last, linkCount: linkCount.get(c.id) || 0 });
  });
}

async function findCompany(id) {
  const c = await BuyerCompany.findByPk(uuid(id, "id"));
  if (!c) throw new NotFoundError("Company not found.", null, "COMPANY_NOT_FOUND");
  return c;
}

async function getCompany(id) {
  const c = await findCompany(id);
  const opps = await BuyerOpportunity.findAll({
    where: { companyId: c.id },
    include: [{ association: "package", attributes: ["id", "number", "name", "status"] }],
    order: [["updatedAt", "DESC"]]
  });
  const accessLinks = require("./access-link.service");
  const links = await accessLinks.list({ companyId: c.id });
  return companyDto(c, {
    opportunities: opps.map((o) => ({
      id: o.id,
      stage: o.stage,
      visited: o.visited,
      lastContactOn: o.lastContactOn,
      nextStep: o.nextStep,
      updatedAt: o.updatedAt,
      package: { id: o.package.id, number: o.package.number, name: o.package.name, status: o.package.status }
    })),
    links
  });
}

async function createCompany(body, userId) {
  const data = companyInput(body);
  if (data.ndaStatus === "none") data.ndaDate = null;
  await assertNameFree(data.name);
  const c = await BuyerCompany.create({ ...data, createdBy: userId, updatedBy: userId });
  return getCompany(c.id);
}

async function updateCompany(id, body, userId) {
  const c = await findCompany(id);
  const data = companyInput(body, true);
  if (data.name !== undefined) await assertNameFree(data.name, c.id);
  const nda = data.ndaStatus ?? c.ndaStatus;
  if (nda === "none") data.ndaDate = null;
  await c.update({ ...data, updatedBy: userId });
  return getCompany(c.id);
}

// Só empresa sem funil e sem link (ex.: cadastrada por engano). As outras ficam, pelo histórico.
async function removeCompany(id) {
  const c = await findCompany(id);
  const [opps, links] = await Promise.all([BuyerOpportunity.count({ where: { companyId: c.id } }), AccessLink.count({ where: { companyId: c.id } })]);
  if (opps || links) throw new ConflictError("This company is in a funnel or has links.", { opportunities: opps, links }, "COMPANY_IN_USE");
  await c.destroy();
}

// ---------------------------------------------------------------- funil

async function findPackage(id) {
  const p = await Package.findByPk(uuid(id, "id"), { attributes: ["id", "number", "name", "status"] });
  if (!p) throw new NotFoundError("Package not found.");
  return p;
}

const companyBrief = (c) => ({ id: c.id, name: c.name, kind: c.kind, contactName: c.contactName, email: c.email, phone: c.phone, ndaStatus: c.ndaStatus, ndaDate: c.ndaDate });

// Links e acessos de cada empresa neste pacote: o link mais recente que inclui o pacote e as vezes que ela abriu o
// pacote (ou baixou um arquivo dele) por um link dela.
async function linkFacts(packageId, companyIds) {
  if (!companyIds.length) return { links: new Map(), views: new Map() };
  const links = await sequelize.query(
    `SELECT al.id, al.company_id AS "companyId", al.created_at AS "createdAt", al.expires_at AS "expiresAt", al.revoked_at AS "revokedAt"
       FROM access_link al JOIN access_link_package alp ON alp.access_link_id = al.id
      WHERE alp.package_id = :packageId AND al.company_id IN (:companyIds)
      ORDER BY al.created_at DESC`,
    { replacements: { packageId, companyIds }, type: QueryTypes.SELECT }
  );
  const views = await sequelize.query(
    `SELECT al.company_id AS "companyId", count(*)::int AS count, min(lg.created_at) AS first, max(lg.created_at) AS last,
            count(*) FILTER (WHERE lg.action = 'download')::int AS downloads
       FROM access_log lg JOIN access_link al ON al.id = lg.access_link_id
      WHERE lg.package_id = :packageId AND lg.action IN ('view_package','download') AND al.company_id IN (:companyIds)
      GROUP BY al.company_id`,
    { replacements: { packageId, companyIds }, type: QueryTypes.SELECT }
  );
  const byCompany = new Map();
  for (const l of links) {
    if (!byCompany.has(l.companyId)) byCompany.set(l.companyId, { latest: { id: l.id, createdAt: l.createdAt, state: linkState(l) }, count: 0 });
    byCompany.get(l.companyId).count += 1;
  }
  return { links: byCompany, views: new Map(views.map((v) => [v.companyId, { count: v.count, downloads: v.downloads, first: v.first, last: v.last }])) };
}

function oppDto(o, facts) {
  return {
    id: o.id,
    stage: o.stage,
    visited: o.visited,
    visitedOn: o.visitedOn,
    lastContactOn: o.lastContactOn,
    nextStep: o.nextStep,
    note: o.note,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    updatedBy: o.updater ? { id: o.updater.id, name: o.updater.name } : null,
    company: companyBrief(o.company),
    link: facts.links.get(o.companyId) || null,
    views: facts.views.get(o.companyId) || null
  };
}

async function packageFunnel(packageId) {
  const pkg = await findPackage(packageId);
  const opps = await BuyerOpportunity.findAll({
    where: { packageId: pkg.id },
    include: [{ association: "company" }, { association: "updater", attributes: ["id", "name"] }]
  });
  const facts = await linkFacts(pkg.id, opps.map((o) => o.companyId));
  const rows = opps.map((o) => oppDto(o, facts)).sort((a, b) => a.company.name.localeCompare(b.company.name));
  return { counts: stageCounts(opps.map((o) => o.stage)), rows };
}

async function event(opportunityId, data, transaction) {
  await BuyerOpportunityEvent.create({ opportunityId, ...data }, { transaction });
}

// Empresas que entram no funil do pacote como "Mapeado". As que já estão ficam como estão.
async function addCompanies(packageId, body, userId) {
  const pkg = await findPackage(packageId);
  if (!Array.isArray(body.companyIds) || !body.companyIds.length) fail("companyIds", "required");
  const ids = [...new Set(body.companyIds.map((v) => uuid(v, "companyIds")))];
  const found = await BuyerCompany.count({ where: { id: ids } });
  if (found !== ids.length) fail("companyIds", "invalid");
  await sequelize.transaction(async (transaction) => {
    const existing = new Set((await BuyerOpportunity.findAll({ where: { packageId: pkg.id, companyId: ids }, attributes: ["companyId"], transaction })).map((o) => o.companyId));
    for (const companyId of ids.filter((id) => !existing.has(id))) {
      const o = await BuyerOpportunity.create({ companyId, packageId: pkg.id, stage: "mapped", createdBy: userId, updatedBy: userId }, { transaction });
      await event(o.id, { kind: "stage", toStage: "mapped", userId }, transaction);
    }
  });
  return packageFunnel(pkg.id);
}

async function findOpportunity(id, transaction) {
  const o = await BuyerOpportunity.findByPk(uuid(id, "id"), {
    include: [{ association: "company" }, { association: "package", attributes: ["id", "number", "name", "status"] }, { association: "updater", attributes: ["id", "name"] }],
    transaction
  });
  if (!o) throw new NotFoundError("Funnel entry not found.", null, "OPPORTUNITY_NOT_FOUND");
  return o;
}

async function getOpportunity(id) {
  const o = await findOpportunity(id);
  const facts = await linkFacts(o.packageId, [o.companyId]);
  const events = await BuyerOpportunityEvent.findAll({
    where: { opportunityId: o.id },
    include: [{ association: "user", attributes: ["id", "name"] }],
    order: [
      ["createdAt", "DESC"],
      ["id", "DESC"]
    ]
  });
  return {
    ...oppDto(o, facts),
    package: { id: o.package.id, number: o.package.number, name: o.package.name, status: o.package.status },
    events: events.map((e) => ({
      id: Number(e.id),
      kind: e.kind,
      fromStage: e.fromStage,
      toStage: e.toStage,
      text: e.text,
      bySystem: e.bySystem,
      at: e.createdAt,
      user: e.user ? { id: e.user.id, name: e.user.name } : null
    }))
  };
}

// O vendedor muda a etapa (inclusive para trás, se precisar corrigir), a visita, o último contato, o próximo passo e
// a nota. Marcar a visita leva a etapa a "Visitou o local", se ela ainda não estava adiante.
async function updateOpportunity(id, body, userId) {
  await sequelize.transaction(async (transaction) => {
    const o = await findOpportunity(id, transaction);
    const patch = { updatedBy: userId };
    if (body.visited !== undefined) patch.visited = Boolean(body.visited);
    if (body.visitedOn !== undefined) {
      patch.visitedOn = optionalDate(body.visitedOn, "visitedOn");
      if (patch.visitedOn) patch.visited = true;
    }
    if (patch.visited === false) patch.visitedOn = null;
    if (body.lastContactOn !== undefined) patch.lastContactOn = optionalDate(body.lastContactOn, "lastContactOn");
    if (body.nextStep !== undefined) patch.nextStep = optionalString(body.nextStep, "nextStep", { max: 300 });
    if (body.note !== undefined) patch.note = optionalString(body.note, "note", { max: 4000 });
    let stage = body.stage !== undefined ? oneOf(body.stage, "stage", STAGES) : o.stage;
    if (body.stage === undefined && patch.visited && !o.visited) stage = autoAdvance(o.stage, "visited") || o.stage;
    if (stage !== o.stage) {
      patch.stage = stage;
      await event(o.id, { kind: "stage", fromStage: o.stage, toStage: stage, userId }, transaction);
    }
    await o.update(patch, { transaction });
  });
  return getOpportunity(id);
}

// Contato registrado (telefone, e-mail, reunião...): vai para o histórico, atualiza o último contato e tira a empresa
// de "Mapeado".
async function addContact(id, body, userId) {
  const text = requiredString(body.text, "text", { max: 2000 });
  const on = optionalDate(body.on, "on") || new Date().toISOString().slice(0, 10);
  await sequelize.transaction(async (transaction) => {
    const o = await findOpportunity(id, transaction);
    await event(o.id, { kind: "contact", text: `${on} · ${text}`, userId }, transaction);
    const patch = { updatedBy: userId };
    if (!o.lastContactOn || on > o.lastContactOn) patch.lastContactOn = on;
    const next = stageAfterContact(o.stage);
    if (next) {
      patch.stage = next;
      await event(o.id, { kind: "stage", fromStage: o.stage, toStage: next, userId }, transaction);
    }
    await o.update(patch, { transaction });
  });
  return getOpportunity(id);
}

async function removeOpportunity(id) {
  const o = await findOpportunity(id);
  await o.destroy();
}

// ---------------------------------------------------------------- marcas do sistema

// Avanço automático de uma linha (cria a linha se a empresa ainda não estava no funil do pacote).
async function advance(companyId, packageId, target, userId, transaction) {
  const o = await BuyerOpportunity.findOne({ where: { companyId, packageId }, transaction });
  if (!o) {
    const created = await BuyerOpportunity.create({ companyId, packageId, stage: target, createdBy: userId, updatedBy: userId }, { transaction });
    await event(created.id, { kind: "stage", toStage: target, bySystem: true }, transaction);
    return;
  }
  const next = autoAdvance(o.stage, target);
  if (!next) return;
  await event(o.id, { kind: "stage", fromStage: o.stage, toStage: next, bySystem: true }, transaction);
  await o.update({ stage: next }, { transaction });
}

// Link gerado (ou alterado) para uma empresa: "Link enviado" em cada pacote do link.
async function linkSent(companyId, packageIds, userId, transaction) {
  for (const packageId of packageIds) await advance(companyId, packageId, "link_sent", userId, transaction);
}

// Link antigo que ganha uma empresa: os pacotes que já foram abertos por ele (ou que tiveram arquivo baixado) vão para
// "Viu o material", como se o acesso fosse de agora. Sem isso, a etapa ficaria em "Link enviado" com acessos na conta.
async function viewedThroughLink(accessLinkId, companyId, packageIds, transaction) {
  if (!packageIds.length) return;
  const rows = await sequelize.query(
    `SELECT DISTINCT package_id AS "packageId" FROM access_log
      WHERE access_link_id = :accessLinkId AND action IN ('view_package','download') AND package_id IN (:packageIds)`,
    { replacements: { accessLinkId, packageIds }, type: QueryTypes.SELECT, transaction }
  );
  for (const r of rows) await advance(companyId, r.packageId, "viewed", null, transaction);
}

// A empresa abriu o pacote (ou baixou um arquivo dele) pelo link: "Viu o material". Nunca derruba o que o comprador
// está fazendo.
async function markViewed(accessLinkId, packageId) {
  try {
    const link = await AccessLink.findByPk(accessLinkId, { attributes: ["id", "companyId"] });
    if (!link?.companyId) return;
    await sequelize.transaction((transaction) => advance(link.companyId, packageId, "viewed", null, transaction));
  } catch (err) {
    logger.warn({ err: { message: err.message } }, "Could not update the buyer funnel");
  }
}

module.exports = {
  optionalDate,
  listCompanies,
  getCompany,
  createCompany,
  updateCompany,
  removeCompany,
  packageFunnel,
  addCompanies,
  getOpportunity,
  updateOpportunity,
  addContact,
  removeOpportunity,
  linkSent,
  viewedThroughLink,
  markViewed
};
