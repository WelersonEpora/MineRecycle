"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { parseLotFacetQuery, lotFacets } = require("./lot-facets");

const lots = [
  { commercialFamily: "Pumps", siteName: "North" },
  { commercialFamily: "Pumps", siteName: "South" },
  { commercialFamily: "Valves", siteName: "North" },
  { commercialFamily: null, siteName: "North" }
];

test("parseLotFacetQuery: aceita texto, apara e ignora o que não é texto ou é longo demais", () => {
  assert.deepEqual(parseLotFacetQuery({ family: " Pumps ", site: ["x"] }), { family: "Pumps", site: "" });
  assert.deepEqual(parseLotFacetQuery({ family: "x".repeat(201) }), { family: "", site: "" });
  assert.deepEqual(parseLotFacetQuery(), { family: "", site: "" });
});

test("lotFacets: sem filtro, conta todos; lote sem valor vira a opção \"-\", sempre a última", () => {
  const f = lotFacets(lots, { family: "", site: "" });
  assert.deepEqual(f.family, {
    all: 4,
    options: [{ value: "Pumps", count: 2 }, { value: "Valves", count: 1 }, { value: "-", count: 1 }]
  });
  assert.deepEqual(f.site, { all: 4, options: [{ value: "North", count: 3 }, { value: "South", count: 1 }] });
});

test("lotFacets: a contagem de um grupo considera o outro filtro, não o próprio", () => {
  const f = lotFacets(lots, { family: "Pumps", site: "North" });
  // Família: só os do site North (3), todas as famílias.
  assert.deepEqual(f.family, { all: 3, options: [{ value: "Pumps", count: 1 }, { value: "Valves", count: 1 }, { value: "-", count: 1 }] });
  // Site: só as bombas (2), todos os sites.
  assert.deepEqual(f.site, { all: 2, options: [{ value: "North", count: 1 }, { value: "South", count: 1 }] });
});

test("lotFacets: \"-\" filtra os lotes sem valor", () => {
  const f = lotFacets(lots, { family: "-", site: "" });
  assert.deepEqual(f.site, { all: 1, options: [{ value: "North", count: 1 }] });
});
