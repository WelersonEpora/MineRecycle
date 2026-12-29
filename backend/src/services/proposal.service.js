"use strict";

const { QueryTypes } = require("sequelize");
const { sequelize, BuyerOpportunity, BuyerOpportunityEvent, BuyerProposal, PackageSalePlan, Attachment } = require("../models");
const { storage, keys } = require("../storage");
const logger = require("../shared/logger");
const { attachmentDto } = require("./dto");
const { NotFoundError } = require("../shared/errors");
const { optionalString, oneOf, uuid, fail } = require("../shared/validate");
const { CURRENCIES, toUsd } = require("../domain/sale-plan");
const { PRICE_TYPES, UNITS, SCOPES, PARTIES, proposalTotal, latest } = require("../domain/proposal");
const { autoAdvance } = require("../domain/buyer-funnel");
const { optionalDate } = require("./buyer.service");
const salePlans = require("./sale-plan.service");

// Propostas das empresas (processo de venda, etapa 2b, 2026-12-21): de uma linha empresa × pacote, em versões. Registrar
// uma proposta leva a linha a "Proposta recebida" (se ela ainda não estava adiante nem encerrada) e entra no histórico.
// Só a equipe vê; os valores nunca vão para o catálogo, o link do comprador ou log.

const MAX_AMOUNT = 1e13;

const num = (v) => (v === null || v === undefined ? null : Number(v));

function decimal(value, field, { positive = false, max = MAX_AMOUNT } = {}) {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "string" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || (positive && n === 0) || n >= max) fail(field, "invalid");
  return n;
}

// Campos da tela (ou da importação). Preço e moeda obrigatórios; unidade só no preço por unidade.
function proposalInput(body) {
  const priceType = oneOf(body.priceType, "priceType", PRICE_TYPES);
  const amount = decimal(body.amount, "amount");
  if (amount === null) fail("amount", "required");
  const out = {
    priceType,
    amount: Math.round(amount * 10000) / 10000,
    currency: oneOf(body.currency, "currency", CURRENCIES),
    unit: null,
    quantity: null,
    receivedOn: optionalDate(body.receivedOn, "receivedOn"),
    scope: oneOf(body.scope ?? "whole", "scope", SCOPES),
    scopeNote: optionalString(body.scopeNote, "scopeNote", { max: 500 }),
    validUntil: optionalDate(body.validUntil, "validUntil"),
    advanceAmount: decimal(body.advanceAmount, "advanceAmount"),
    taxesBy: body.taxesBy ? oneOf(body.taxesBy, "taxesBy", PARTIES) : null,
    freightBy: body.freightBy ? oneOf(body.freightBy, "freightBy", PARTIES) : null,
    pickupTerm: optionalString(body.pickupTerm, "pickupTerm", { max: 120 }),
    terms: optionalString(body.terms, "terms", { max: 4000 })
  };
  if (out.advanceAmount !== null) out.advanceAmount = Math.round(out.advanceAmount * 100) / 100;
  if (priceType === "unit") {
    out.unit = oneOf(body.unit, "unit", UNITS);
    const q = decimal(body.quantity, "quantity", { positive: true });
    out.quantity = q === null ? null : Math.round(q * 1000) / 1000;
  }
  return out;
}

// Proposta para a tela, com o total estimado (e em dólar).
function proposalDto(p, reference, rates) {
  const plain = { priceType: p.priceType, amount: num(p.amount), currency: p.currency, unit: p.unit || null, quantity: num(p.quantity) };
  const total = proposalTotal(plain, reference);
  return {
    id: p.id,
    version: p.version,
    receivedOn: p.receivedOn || null,
    ...plain,
    scope: p.scope,
    scopeNote: p.scopeNote || null,
    validUntil: p.validUntil || null,
    advanceAmount: num(p.advanceAmount),
    taxesBy: p.taxesBy || null,
    freightBy: p.freightBy || null,
    pickupTerm: p.pickupTerm || null,
    terms: p.terms || null,
    total: total ? { ...total, usd: toUsd(total.amount, total.currency, rates) } : null,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    updatedBy: p.updater ? { id: p.updater.id, name: p.updater.name } : null,
    // Documentos da proposta (2026-12-22): o arquivo que a empresa mandou; só a equipe.
    documents: (p.documents || []).sort((a, b) => a.sortOrder - b.sortOrder).map((a) => attachmentDto(a, { full: true }))
  };
}

async function referenceOf(packageId, transaction) {
  return salePlans.reference(await PackageSalePlan.findByPk(packageId, { attributes: ["packageId", "referenceQuantity", "referenceUnit"], transaction }));
}

// Propostas de uma linha (a mais nova primeiro), com a quantidade de referência usada no total.
async function listFor(opportunity, rates) {
  const reference = await referenceOf(opportunity.packageId);
  const list = await BuyerProposal.findAll({
    where: { opportunityId: opportunity.id },
    include: [{ association: "updater", attributes: ["id", "name"] }, { association: "documents" }],
    order: [["version", "DESC"]]
  });
  return { reference, proposals: list.map((p) => proposalDto(p, reference, rates)) };
}

// Proposta que vale (a última versão) de cada linha, para as listas e o painel: Map(opportunityId → dto, com count).
async function latestByOpportunity(opportunityIds, rates) {
  if (!opportunityIds.length) return new Map();
  const rows = await sequelize.query(
    `SELECT bp.*, o.package_id AS "packageId", sp.reference_quantity AS "referenceQuantity", sp.reference_unit AS "referenceUnit"
       FROM buyer_proposal bp JOIN buyer_opportunity o ON o.id = bp.opportunity_id
       LEFT JOIN package_sale_plan sp ON sp.package_id = o.package_id
      WHERE bp.opportunity_id IN (:ids)`,
    { replacements: { ids: opportunityIds }, type: QueryTypes.SELECT }
  );
  const byOpp = new Map();
  for (const r of rows) {
    if (!byOpp.has(r.opportunity_id)) byOpp.set(r.opportunity_id, []);
    byOpp.get(r.opportunity_id).push(r);
  }
  const out = new Map();
  for (const [oppId, list] of byOpp) {
    const p = latest(list);
    const reference = p.referenceQuantity === null ? null : { quantity: Number(p.referenceQuantity), unit: p.referenceUnit };
    const dto = proposalDto(
      { id: p.id, version: p.version, receivedOn: p.received_on, priceType: p.price_type, amount: p.amount, currency: p.currency, unit: p.unit, quantity: p.quantity, scope: p.scope, scopeNote: p.scope_note, validUntil: p.valid_until },
      reference,
      rates
    );
    out.set(oppId, { id: dto.id, version: dto.version, priceType: dto.priceType, amount: dto.amount, currency: dto.currency, unit: dto.unit, quantity: dto.quantity, scope: dto.scope, receivedOn: dto.receivedOn, total: dto.total, count: list.length });
  }
  return out;
}

async function findOpportunity(id, transaction) {
  const o = await BuyerOpportunity.findByPk(uuid(id, "id"), { transaction });
  if (!o) throw new NotFoundError("Funnel entry not found.", null, "OPPORTUNITY_NOT_FOUND");
  return o;
}

async function findProposal(id, transaction) {
  const p = await BuyerProposal.findByPk(uuid(id, "id"), { transaction });
  if (!p) throw new NotFoundError("Proposal not found.", null, "PROPOSAL_NOT_FOUND");
  return p;
}

const event = (opportunityId, data, transaction) => BuyerOpportunityEvent.create({ opportunityId, ...data }, { transaction });

// Texto do histórico: "v2 · R$ 26,30/kg" (sem formatação de idioma: a tela mostra o valor pela proposta).
const eventText = (p) => `v${p.version}`;

// Nova versão: a seguinte à maior da linha. A linha vai a "Proposta recebida" e o último contato vira a data de
// recebimento, se for mais recente.
async function create(opportunityId, body, userId, { transaction: outer, bySystem = false, eventKind = "proposal" } = {}) {
  const data = proposalInput(body);
  const run = async (transaction) => {
    const o = await findOpportunity(opportunityId, transaction);
    await sequelize.query(`SELECT id FROM buyer_opportunity WHERE id = :id FOR UPDATE`, { replacements: { id: o.id }, transaction });
    const max = (await BuyerProposal.max("version", { where: { opportunityId: o.id }, transaction })) || 0;
    const p = await BuyerProposal.create({ ...data, opportunityId: o.id, version: max + 1, createdBy: userId, updatedBy: userId }, { transaction });
    if (eventKind) await event(o.id, { kind: eventKind, text: eventText(p), userId, bySystem }, transaction);
    const patch = {};
    const next = autoAdvance(o.stage, "proposal");
    if (next) {
      patch.stage = next;
      await event(o.id, { kind: "stage", fromStage: o.stage, toStage: next, userId, bySystem }, transaction);
    }
    if (data.receivedOn && (!o.lastContactOn || data.receivedOn > o.lastContactOn)) patch.lastContactOn = data.receivedOn;
    if (Object.keys(patch).length) await o.update({ ...patch, updatedBy: userId }, { transaction });
    return p;
  };
  return outer ? run(outer) : sequelize.transaction(run);
}

// Corrige uma versão (não cria outra).
async function update(id, body, userId) {
  const p = await findProposal(id);
  await p.update({ ...proposalInput(body), updatedBy: userId });
  return p;
}

// Os registros dos documentos saem com a proposta (CASCADE); os arquivos, depois, aqui.
async function removeDocumentFiles(proposalIds) {
  for (const id of proposalIds) {
    try {
      await storage.removePrefix(keys.proposalPrefix(id));
    } catch (err) {
      // O arquivo que sobrar vira órfão (npm run files:orphans); a exclusão vale.
      logger.error({ err: { message: err.message } }, "Proposal: could not remove stored documents");
    }
  }
}

async function remove(id) {
  const p = await findProposal(id);
  const hasDocuments = (await Attachment.count({ where: { proposalId: p.id } })) > 0;
  await p.destroy();
  if (hasDocuments) await removeDocumentFiles([p.id]);
  return p;
}

module.exports = { find: (id) => findProposal(id), proposalInput, proposalDto, listFor, latestByOpportunity, create, update, remove, removeDocumentFiles };
