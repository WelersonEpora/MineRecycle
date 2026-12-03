"use strict";

// Filtros da tabela de lotes da página do pacote (catálogo, link do comprador e vendedor), decisão de 2026-12-03:
// chips de Família comercial e de Site. Regra pura: recebe os lotes do pacote já limitados pelo que o visitante pode
// ver e pela busca, e devolve as opções de cada grupo com a contagem. A contagem de um grupo considera o outro filtro,
// mas não o próprio (como no catálogo). Lote sem valor vira a opção NONE ("-", "Sem família"/"Sem site"), sempre a
// última, como na lista de Lotes do vendedor.
//
// lot = { commercialFamily, siteName }

const MAX_VALUE_LENGTH = 200;
const NONE = "-";

const GROUPS = {
  family: "commercialFamily",
  site: "siteName"
};

function parseLotFacetQuery(query = {}) {
  const out = {};
  for (const key of Object.keys(GROUPS)) {
    const v = typeof query[key] === "string" ? query[key].trim() : "";
    out[key] = v.length <= MAX_VALUE_LENGTH ? v : "";
  }
  return out;
}

const valueOf = (lot, field) => lot[field] || NONE;
const matches = (lot, f, skip) => Object.entries(GROUPS).every(([key, field]) => key === skip || !f[key] || valueOf(lot, field) === f[key]);

const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
const byValue = (a, b) => (a.value === NONE) - (b.value === NONE) || collator.compare(a.value, b.value);

function lotFacets(lots, f) {
  const facets = {};
  for (const [key, field] of Object.entries(GROUPS)) {
    const pool = lots.filter((l) => matches(l, f, key));
    const counts = new Map();
    for (const l of pool) counts.set(valueOf(l, field), (counts.get(valueOf(l, field)) || 0) + 1);
    facets[key] = { all: pool.length, options: [...counts].map(([value, count]) => ({ value, count })).sort(byValue) };
  }
  return facets;
}

module.exports = { parseLotFacetQuery, lotFacets, LOT_FACET_FIELDS: GROUPS, LOT_FACET_NONE: NONE };
