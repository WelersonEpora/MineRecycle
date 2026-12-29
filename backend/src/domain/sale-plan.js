"use strict";

// Plano de venda do pacote e câmbio (processo de venda, etapa 2a, 2026-12-21). Regras puras.
// Valores só para a equipe: nunca no catálogo, no link do comprador nem na exportação de lotes.

const CURRENCIES = ["BRL", "USD", "EUR"];
const DAY = 24 * 60 * 60 * 1000;
const MAX_AMOUNT = 1e13; // numeric(16,2)

const dayMs = (iso) => Date.parse(`${iso}T00:00:00Z`);

// Atraso em dias: conclusão prevista menos o plano original (negativo = adiantado). Sem as duas datas, null.
function delayDays(plannedOn, expectedOn) {
  if (!plannedOn || !expectedOn) return null;
  return Math.round((dayMs(expectedOn) - dayMs(plannedOn)) / DAY);
}

// Câmbio: quantos reais vale 1 dólar (usdBrl) e quantos dólares vale 1 euro (eurUsd), como no Summary.
function validRates(rates) {
  const ok = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
  return Boolean(rates && ok(rates.usdBrl) && ok(rates.eurUsd));
}

// Valor em dólares pelo câmbio. Sem câmbio (ou sem valor), null; dólar não precisa de câmbio.
function toUsd(amount, currency, rates) {
  if (amount === null || amount === undefined || !CURRENCIES.includes(currency)) return null;
  const n = Number(amount);
  if (!Number.isFinite(n)) return null;
  if (currency === "USD") return n;
  if (!validRates(rates)) return null;
  const usd = currency === "BRL" ? n / rates.usdBrl : n * rates.eurUsd;
  return Math.round(usd * 100) / 100;
}

// Valor com moeda vindo da tela ou da planilha: { amount, currency } ou null (sem valor). Devolve o erro pelo código.
function moneyInput(value) {
  if (value === null || value === undefined || value === "") return { value: null };
  if (typeof value !== "object") return { error: "invalid" };
  const empty = value.amount === null || value.amount === undefined || value.amount === "";
  if (empty) return { value: null };
  const amount = Number(value.amount);
  if (!Number.isFinite(amount) || amount < 0 || amount >= MAX_AMOUNT) return { error: "invalid" };
  if (!CURRENCIES.includes(value.currency)) return { error: "currency" };
  return { value: { amount: Math.round(amount * 100) / 100, currency: value.currency } };
}

module.exports = { CURRENCIES, delayDays, validRates, toUsd, moneyInput };
