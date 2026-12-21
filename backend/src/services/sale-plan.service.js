"use strict";

const { Package, PackageSalePlan, Setting, User } = require("../models");
const { NotFoundError, ValidationError } = require("../shared/errors");
const { optionalString, uuid } = require("../shared/validate");
const { delayDays, toUsd, moneyInput, validRates } = require("../domain/sale-plan");
const { optionalDate } = require("./buyer.service");

// Plano de venda do pacote e câmbio (processo de venda, etapa 2a, 2026-12-21). Só a equipe vê e altera; os valores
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

// Formato do plano para a tela e o painel. Sem plano, todos os campos vazios.
function planDto(plan, rates) {
  if (!plan) return { exists: false, estimate: null, replacement: null, plannedOn: null, expectedOn: null, approvedOn: null, delayDays: null, statusNote: null, nextStep: null, updatedAt: null, updatedBy: null };
  return {
    exists: true,
    estimate: money(plan.estimateAmount, plan.estimateCurrency, rates),
    replacement: money(plan.replacementAmount, plan.replacementCurrency, rates),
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
    ["replacement", "replacementAmount", "replacementCurrency"]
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

module.exports = { getRates, setRates, validRates, planDto, planInput, get, update };
