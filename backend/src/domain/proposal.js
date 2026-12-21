"use strict";

const { toUsd, CURRENCIES } = require("./sale-plan");

// Propostas das empresas (processo de venda, etapa 2b, 2026-12-21). Regras puras.
// Uma proposta é de uma empresa num pacote, em versões: a mais nova vale (a anterior fica no histórico). O preço é por
// unidade (kg, t, peça) × quantidade, ou um valor fechado. Sem quantidade na proposta, vale a quantidade de referência
// do plano de venda do pacote (kg e t se convertem; peça só com peça).
// Valores só para a equipe: nunca no catálogo, no link do comprador nem na exportação de lotes.

const PRICE_TYPES = ["unit", "lump_sum"];
const UNITS = ["kg", "t", "piece"];
const SCOPES = ["whole", "partial"];
const PARTIES = ["buyer", "seller"];
const CHANCES = ["likely", "medium", "hard", "not_applicable"];
const SALE_OPTIONS = ["complete", "components", "closedGate"];

// Linhas que não contam para a melhor oferta: a empresa saiu (recusou, desistiu ou não foi considerada).
const OUT_STAGES = ["declined", "withdrew", "not_considered"];

const KG_PER = { kg: 1, t: 1000 };

// Quantidade numa unidade a partir de outra (kg ↔ t). Unidades que não se convertem: null.
function convertQuantity(quantity, from, to) {
  if (quantity === null || quantity === undefined || !from || !to) return null;
  const n = Number(quantity);
  if (!Number.isFinite(n)) return null;
  if (from === to) return n;
  if (KG_PER[from] && KG_PER[to]) return (n * KG_PER[from]) / KG_PER[to];
  return null;
}

const round2 = (n) => Math.round(n * 100) / 100;

// Total estimado da proposta: { amount, currency, quantity, unit, fromReference } ou null (preço por unidade sem
// quantidade nenhuma). reference: { quantity, unit } do plano, ou null.
function proposalTotal(p, reference) {
  if (!p || !CURRENCIES.includes(p.currency)) return null;
  const amount = Number(p.amount);
  if (!Number.isFinite(amount)) return null;
  if (p.priceType === "lump_sum") return { amount: round2(amount), currency: p.currency, quantity: null, unit: null, fromReference: false };
  if (p.quantity !== null && p.quantity !== undefined) {
    return { amount: round2(amount * Number(p.quantity)), currency: p.currency, quantity: Number(p.quantity), unit: p.unit, fromReference: false };
  }
  const q = reference ? convertQuantity(reference.quantity, reference.unit, p.unit) : null;
  if (q === null) return null;
  return { amount: round2(amount * q), currency: p.currency, quantity: q, unit: p.unit, fromReference: true };
}

// A versão que vale (a de maior número). proposals: [{ version, ... }].
function latest(proposals) {
  if (!proposals || !proposals.length) return null;
  return proposals.reduce((a, b) => (Number(b.version) > Number(a.version) ? b : a));
}

// Melhor oferta do pacote: o maior total (em dólar, pelo câmbio) entre as versões que valem das empresas que não saíram.
// rows: [{ stage, total: { amount, currency } | null, ...extra }]. Sem câmbio, só compara totais na mesma moeda (a do
// maior grupo); devolve { row, usd } ou null.
function bestOffer(rows, rates) {
  const candidates = rows.filter((r) => r.total && !OUT_STAGES.includes(r.stage));
  if (!candidates.length) return null;
  const withUsd = candidates.map((r) => ({ row: r, usd: toUsd(r.total.amount, r.total.currency, rates) }));
  const converted = withUsd.filter((c) => c.usd !== null);
  if (converted.length === withUsd.length) return converted.reduce((a, b) => (b.usd > a.usd ? b : a));
  // Sem câmbio para alguma moeda: compara dentro da moeda mais frequente.
  const byCurrency = new Map();
  for (const c of withUsd) byCurrency.set(c.row.total.currency, [...(byCurrency.get(c.row.total.currency) || []), c]);
  const group = [...byCurrency.values()].sort((a, b) => b.length - a.length)[0];
  return group.reduce((a, b) => (b.row.total.amount > a.row.total.amount ? b : a));
}

// Oferta ÷ estimativa (as duas em dólar), com duas casas. Sem uma delas, null.
function offerRatio(offerUsd, estimateUsd) {
  if (offerUsd === null || offerUsd === undefined || !estimateUsd) return null;
  return Math.round((offerUsd / estimateUsd) * 100) / 100;
}

// Chance de uma forma de venda pelo texto da planilha do cliente ("Likelly", "Medium", "Hard to sell").
function chanceOf(text) {
  const t = String(text ?? "").toLowerCase();
  if (!t.trim()) return null;
  if (/not\s*applic|n\/a|não se aplica/.test(t)) return "not_applicable";
  if (/likel|provável|provavel/.test(t)) return "likely";
  if (/medium|média|media/.test(t)) return "medium";
  if (/hard|difícil|dificil/.test(t)) return "hard";
  return null;
}

module.exports = { PRICE_TYPES, UNITS, SCOPES, PARTIES, CHANCES, SALE_OPTIONS, OUT_STAGES, convertQuantity, proposalTotal, latest, bestOffer, offerRatio, chanceOf };
