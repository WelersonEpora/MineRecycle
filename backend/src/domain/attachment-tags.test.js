"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeTag, parseTags, tagSuggestions, MAX_TAGS } = require("./attachment-tags");

test("normalizeTag ignores case, accents and repeated spaces", () => {
  assert.equal(normalizeTag("  Válvulas   de Ação "), "valvulas de acao");
  assert.equal(normalizeTag("CABOS"), normalizeTag("cabos"));
  assert.equal(normalizeTag(null), "");
});

test("parseTags accepts an array or its JSON, cleans and dedupes by the normalized form", () => {
  assert.deepEqual(parseTags(["Cabos", " cabos ", "Motor  elétrico", "motor eletrico", ""]), { tags: ["Cabos", "Motor elétrico"] });
  assert.deepEqual(parseTags('["Site A","site a"]'), { tags: ["Site A"] });
  assert.deepEqual(parseTags(undefined), { tags: [] });
  assert.deepEqual(parseTags(""), { tags: [] });
});

test("parseTags rejects bad input", () => {
  assert.deepEqual(parseTags("not json"), { error: "invalid" });
  assert.deepEqual(parseTags([1]), { error: "invalid" });
  assert.deepEqual(parseTags({ a: 1 }), { error: "invalid" });
  assert.deepEqual(parseTags(["x".repeat(61)]), { error: "too_long" });
  assert.deepEqual(parseTags(Array.from({ length: MAX_TAGS + 1 }, (_, i) => `t${i}`)), { error: "too_many" });
});

test("tagSuggestions lists expected values first, then used tags, without repeats", () => {
  assert.deepEqual(tagSuggestions(["Pumps", "Cables", "-", null, "cables"], ["Gerador", "CABLES", "Bombas"]), ["Cables", "Pumps", "Bombas", "Gerador"]);
});
