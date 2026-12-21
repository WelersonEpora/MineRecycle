"use strict";

// Acompanhamento da venda: a etapa de cada empresa em cada pacote (processo de venda, etapa 1, 2026-12-20). Regras puras.
//
// A etapa diz até onde a empresa chegou naquele pacote: sempre a mais avançada. "link_sent" (ao gerar um link da
// empresa com o pacote) e "viewed" (quando ela abre o pacote pelo link) o sistema marca; as outras o vendedor marca.
// O sistema nunca faz a etapa voltar nem mexe numa linha encerrada.

const OPEN_STAGES = ["mapped", "contacted", "link_sent", "viewed", "visited", "proposal"];
const CLOSED_STAGES = ["declined", "withdrew", "not_considered", "winner"];
const STAGES = [...OPEN_STAGES, ...CLOSED_STAGES];
const AUTO_STAGES = ["link_sent", "viewed"];

// NDA (acordo de confidencialidade) é da empresa: vale para todos os pacotes.
const NDA_STATUSES = ["none", "sent", "signed"];

const isClosed = (stage) => CLOSED_STAGES.includes(stage);
const rank = (stage) => OPEN_STAGES.indexOf(stage);

// Avanço automático: devolve a etapa nova, ou null quando não muda nada (já está igual ou adiante, ou encerrada).
function autoAdvance(current, target) {
  if (!OPEN_STAGES.includes(target)) return null;
  if (current == null) return target;
  if (isClosed(current)) return null;
  return rank(target) > rank(current) ? target : null;
}

// Registrar um contato tira a empresa de "Mapeado" (só de lá).
function stageAfterContact(current) {
  return current === "mapped" ? "contacted" : null;
}

// Nome da empresa para comparar: sem maiúsculas, acentos, pontuação nem espaços repetidos.
function normalizeName(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Contagem por etapa (chips da aba Compradores): cada etapa aberta, "closed" para as encerradas e o total.
function stageCounts(stages) {
  const counts = Object.fromEntries(STAGES.map((s) => [s, 0]));
  for (const s of stages) if (s in counts) counts[s] += 1;
  counts.closed = CLOSED_STAGES.reduce((n, s) => n + counts[s], 0);
  counts.total = stages.length;
  return counts;
}

// Painel de vendas, por pacote: até onde as empresas chegaram. Cada contagem é de empresas que chegaram àquele ponto,
// mesmo que já tenham passado dele ou encerrado: "com link" conta também quem viu o material ou mandou proposta. Para as
// encerradas, só os fatos contam (link dela com o pacote, acesso pelo link, visita marcada), mais a vencedora, que
// mandou proposta. Cada linha: { stage, hasLink, hasViewed, visited }.
function packageProgress(rows) {
  const reached = (r, stage) => !isClosed(r.stage) && rank(r.stage) >= rank(stage);
  const out = { companies: rows.length, open: 0, closed: 0, linked: 0, viewed: 0, visited: 0, proposals: 0, winner: false };
  for (const r of rows) {
    const winner = r.stage === "winner";
    if (isClosed(r.stage)) out.closed += 1;
    else out.open += 1;
    if (winner) out.winner = true;
    if (winner || r.hasLink || r.hasViewed || r.visited || reached(r, "link_sent")) out.linked += 1;
    if (winner || r.hasViewed || reached(r, "viewed")) out.viewed += 1;
    if (r.visited || reached(r, "visited")) out.visited += 1;
    if (winner || r.stage === "proposal") out.proposals += 1;
  }
  return out;
}

module.exports = { OPEN_STAGES, CLOSED_STAGES, STAGES, AUTO_STAGES, NDA_STATUSES, isClosed, rank, autoAdvance, stageAfterContact, normalizeName, stageCounts, packageProgress };
