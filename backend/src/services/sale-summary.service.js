"use strict";

const { QueryTypes } = require("sequelize");
const { sequelize, Package, BuyerOpportunity, BuyerOpportunityEvent, Attachment, User } = require("../models");
const { NotFoundError } = require("../shared/errors");
const { uuid } = require("../shared/validate");
const { buildSaleSummary, saleSummaryFileName } = require("../export/sale-summary");
const buyers = require("./buyer.service");
const proposals = require("./proposal.service");
const salePlans = require("./sale-plan.service");

// Resumo da venda do pacote (2026-12-30): junta o que o sistema sabe da venda (pacote, lotes, plano, câmbio, empresas,
// propostas, histórico e arquivos) e monta o Markdown (export/sale-summary.js). Só a equipe; nada gravado, nada em log.

async function lotsOf(packageId) {
  return sequelize.query(
    `SELECT pl.position, l.lot_number AS "lotNumber", l.title, l.master_supplier AS "masterSupplier", l.linked_system AS "linkedSystem",
            l.commercial_family AS "commercialFamily", l.site_name AS "siteName", l.storage, l.priority, l.status,
            l.withdrawn_at IS NOT NULL AS withdrawn, l.description,
            (SELECT count(*)::int FROM attachment a WHERE a.lot_id = l.id) AS "fileCount"
       FROM package_lot pl JOIN lot l ON l.id = pl.lot_id
      WHERE pl.package_id = :packageId`,
    { replacements: { packageId }, type: QueryTypes.SELECT }
  );
}

async function rowsOf(packageId, rates) {
  const opps = await BuyerOpportunity.findAll({ where: { packageId }, include: [{ association: "company" }] });
  const facts = await buyers.linkFacts(
    packageId,
    opps.map((o) => o.companyId)
  );
  const events = await BuyerOpportunityEvent.findAll({
    where: { opportunityId: opps.map((o) => o.id) },
    include: [{ association: "user", attributes: ["id", "name"] }],
    order: [
      ["createdAt", "ASC"],
      ["id", "ASC"]
    ]
  });
  const rows = [];
  for (const o of opps) {
    const { proposals: list } = await proposals.listFor(o, rates);
    rows.push({
      stage: o.stage,
      visited: o.visited,
      visitedOn: o.visitedOn,
      lastContactOn: o.lastContactOn,
      nextStep: o.nextStep,
      note: o.note,
      contract: { status: o.contractStatus, sentOn: o.contractSentOn || null, agreedOn: o.contractAgreedOn || null },
      recommendation: buyers.recommendationDto(o),
      // Sem contato pessoal (nome do contato, e-mail, telefone) nem as notas gerais da empresa.
      company: { name: o.company.name, kind: o.company.kind, origin: o.company.origin, ndaStatus: o.company.ndaStatus, ndaDate: o.company.ndaDate },
      link: facts.links.get(o.companyId) || null,
      views: facts.views.get(o.companyId) || null,
      proposals: list,
      events: events
        .filter((e) => e.opportunityId === o.id)
        .map((e) => ({ at: e.createdAt, kind: e.kind, fromStage: e.fromStage, toStage: e.toStage, text: e.text, bySystem: e.bySystem, user: e.user ? { name: e.user.name } : null }))
    });
  }
  return rows;
}

async function build(packageId, { lang = "en", userId } = {}) {
  const pkg = await Package.findByPk(uuid(packageId, "id"), { include: [{ association: "responsible", attributes: ["id", "name"] }] });
  if (!pkg) throw new NotFoundError("Package not found.");
  const rates = await salePlans.getRates();
  const [lots, plan, rows, files, user] = await Promise.all([
    lotsOf(pkg.id),
    salePlans.get(pkg.id),
    rowsOf(pkg.id, rates),
    Attachment.findAll({ where: { packageId: pkg.id }, attributes: ["kind", "visibility", "title", "originalName", "tags", "sortOrder"], order: [["sortOrder", "ASC"]] }),
    userId ? User.findByPk(userId, { attributes: ["name"] }) : null
  ]);
  const data = {
    package: {
      number: pkg.number,
      name: pkg.name,
      description: pkg.description,
      status: pkg.status,
      phase: pkg.phase ?? null,
      category: pkg.category,
      source: pkg.source,
      sourceValue: pkg.sourceValue,
      responsible: pkg.responsible?.name ?? null
    },
    lots,
    plan,
    rates,
    rows,
    files: files.map((f) => f.get({ plain: true })),
    generatedBy: user?.name ?? null
  };
  const now = new Date();
  const language = lang === "pt" ? "pt" : "en";
  return { fileName: saleSummaryFileName(pkg, { lang: language, now }), markdown: buildSaleSummary(data, { lang: language, now }) };
}

module.exports = { build };
