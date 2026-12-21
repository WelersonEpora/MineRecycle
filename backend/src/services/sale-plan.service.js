"use strict";

const { Package, PackageSalePlan, Setting, User } = require("../models");
const { NotFoundError, ValidationError } = require("../shared/errors");
const { optionalString, uuid } = require("../shared/validate");
const { delayDays, toUsd, moneyInput, validRates } = require("../domain/sale-plan");
const { UNITS, CHANCES, SALE_OPTIONS } = require("../domain/proposal");
const { optionalDate } = require("./buyer.service");

// Plano de venda do pacote e câmbio (processo de venda, etapa 2a, 2026-12-21; preço pedido, quantidade de referência e
// formas de venda na etapa 2b). Só a equipe vê e altera; os valores
// nunca saem para o catálogo, o link do comprador ou a exportação de lotes.

// ---------------------------------------------------------------- câmbio

const RATES_KEY = "exchange_rates";
const MAX_RATE = 100000;

async function getRates() {
  const row = await Setting.findByPk(RATES_KEY, { include: [] });
  if (!row) return null;
  const user = row.updatedBy ? await User.findByPk(row.updatedBy, { attributes: ["id", "name"] }) : null;
  return { usdBrl: row.value.usdBrl, eurUsd: row.value.eurUsd, updatedAt: row.updatedAt, updatedBy: user ? { id: user.id, name: user.name } : null };
}

// Qualquer vendedor atualiza (muda com frequência e é usado só no painel).
async function setRates(body, userId) {
  const rate = (v, field) => {
    const n = typeof v === "string" ? Number(v) : v;
    if (typeof n !== "number" || !Number.isFinite(n) || n <= 0 || n >= MAX_RATE) throw new ValidationError("Invalid exchange rate.", { field, code: "invalid" });
    return Math.round(n * 1e6) / 1e6;
  };
  const value = { usdBrl: rate(body.usdBrl, "usdBrl"), eurUsd: rate(body.eurUsd, "eurUsd") };
  await Setting.upsert({ key: RATES_KEY, value, updatedBy: userId, updatedAt: new Date() });
  return getRates();
}

// ---------------------------------------------------------------- plano

const num = (v) => (v === null || v === undefined ? null : Number(v));
const money = (amount, currency, rates) => (amount === null || amount === undefined ? null : { amount: num(amount), currency, usd: toUsd(num(amount), currency, rates) });

// Colunas de cada forma de venda (pacote completo, por componentes, porteira fechada).
const OPTION_COLUMNS = { complete: ["completeChance", "completeComment"], components: ["componentsChance", "componentsComment"], closedGate: ["closedGateChance", "closedGateComment"] };

function reference(plan) {
  return plan && plan.referenceQuantity !== null && plan.referenceQuantity !== undefined ? { quantity: num(plan.referenceQuantity), unit: plan.referenceUnit } : null;
}

// Formato do plano para a tela e o painel. Sem plano, todos os campos vazios.
function planDto(plan, rates) {
  const options = Object.fromEntries(SALE_OPTIONS.map((k) => [k, { chance: plan?.[OPTION_COLUMNS[k][0]] || null, comment: plan?.[OPTION_COLUMNS[k][1]] || null }]));
  if (!plan) {
    return { exists: false, estimate: null, replacement: null, asking: null, reference: null, options, optionsNote: null, plannedOn: null, expectedOn: null, approvedOn: null, delayDays: null, statusNote: null, nextStep: null, updatedAt: null, updatedBy: null };
  }
  return {
    exists: true,
    estimate: money(plan.estimateAmount, plan.estimateCurrency, rates),
    replacement: money(plan.replacementAmount, plan.replacementCurrency, rates),
    asking: money(plan.askingAmount, plan.askingCurrency, rates),
    reference: reference(plan),
    options,
    optionsNote: plan.optionsNote || null,
    plannedOn: plan.plannedOn || null,
    expectedOn: plan.expectedOn || null,
    approvedOn: plan.approvedOn || null,
    delayDays: delayDays(plan.plannedOn, plan.expectedOn),
    statusNote: plan.statusNote || null,
    nextStep: plan.nextStep || null,
    updatedAt: plan.updatedAt || null,
    updatedBy: plan.updater ? { id: plan.updater.id, name: plan.updater.name } : null
  };
}

async function findPackage(id) {
  const p = await Package.findByPk(uuid(id, "id"), { attributes: ["id"] });
  if (!p) throw new NotFoundError("Package not found.");
  return p;
}

async function get(packageId) {
  const p = await findPackage(packageId);
  const plan = await PackageSalePlan.findByPk(p.id, { include: [{ association: "updater", attributes: ["id", "name"] }] });
  return planDto(plan, await getRates());
}

// Campos que a tela e a importação gravam (ausente = não muda).
function planInput(body) {
  const out = {};
  for (const [field, a, c] of [
    ["estimate", "estimateAmount", "estimateCurrency"],
    ["replacement", "replacementAmount", "replacementCurrency"],
    ["asking", "askingAmount", "askingCurrency"]
  ]) {
    if (body[field] === undefined) continue;
    const m = moneyInput(body[field]);
    if (m.error) throw new ValidationError("Invalid value.", { field, code: m.error });
    out[a] = m.value ? m.value.amount : null;
    out[c] = m.value ? m.value.currency : null;
  }
  for (const field of ["plannedOn", "expectedOn", "approvedOn"]) if (body[field] !== undefined) out[field] = optionalDate(body[field], field);
  if (body.statusNote !== undefined) out.statusNote = optionalString(body.statusNote, "statusNote", { max: 500 });
  if (body.nextStep !== undefined) out.nextStep = optionalString(body.nextStep, "nextStep", { max: 300 });
  if (body.reference !== undefined) {
    const r = body.reference;
    const empty = r === null || r === "" || (typeof r === "object" && (r.quantity === null || r.quantity === undefined || r.quantity === ""));
    if (empty) Object.assign(out, { referenceQuantity: null, referenceUnit: null });
    else {
      const q = Number(r.quantity);
      if (typeof r !== "object" || !Number.isFinite(q) || q <= 0 || q >= 1e13) throw new ValidationError("Invalid quantity.", { field: "reference", code: "invalid" });
      if (!UNITS.includes(r.unit)) throw new ValidationError("Invalid unit.", { field: "reference", code: "unit" });
      Object.assign(out, { referenceQuantity: Math.round(q * 1000) / 1000, referenceUnit: r.unit });
    }
  }
  if (body.options !== undefined) {
    const opts = body.options && typeof body.options === "object" ? body.options : {};
    for (const k of SALE_OPTIONS) {
      if (opts[k] === undefined) continue;
      const [chanceCol, commentCol] = OPTION_COLUMNS[k];
      const chance = opts[k]?.chance ?? null;
      if (chance !== null && chance !== "" && !CHANCES.includes(chance)) throw new ValidationError("Invalid chance.", { field: `options.${k}`, code: "invalid" });
      out[chanceCol] = chance || null;
      out[commentCol] = optionalString(opts[k]?.comment ?? null, `options.${k}`, { max: 300 });
    }
  }
  if (body.optionsNote !== undefined) out.optionsNote = optionalString(body.optionsNote, "optionsNote", { max: 500 });
  return out;
}

async function update(packageId, body = {}, userId) {
  const p = await findPackage(packageId);
  const data = planInput(body);
  const plan = await PackageSalePlan.findByPk(p.id);
  if (plan) await plan.update({ ...data, updatedBy: userId });
  else await PackageSalePlan.create({ packageId: p.id, ...data, updatedBy: userId });
  return get(p.id);
}

module.exports = { getRates, setRates, validRates, planDto, planInput, reference, OPTION_COLUMNS, get, update };
