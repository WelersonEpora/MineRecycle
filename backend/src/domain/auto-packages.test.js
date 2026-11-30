"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { planAutoPackages, cleanGroupValue, groupKey, compareLotNumbers } = require("./auto-packages");

const lot = (lotNumber, linkedSystem, commercialFamily = null, subfamily = null, withdrawn = false) => ({
  lotNumber,
  linkedSystem,
  commercialFamily,
  subfamily,
  withdrawn
});

test("group values: trimmed, single spaces, case-insensitive key", () => {
  assert.equal(cleanGroupValue("  Rotary   Kiln "), "Rotary Kiln");
  assert.equal(cleanGroupValue("   "), null);
  assert.equal(groupKey("Motors"), groupKey(" motors "));
});

test("lot numbers sort naturally", () => {
  assert.deepEqual(["10", "2", "10A", "1"].sort(compareLotNumbers), ["1", "2", "10", "10A"]);
});

test("first import creates one package per value of each level", () => {
  const plan = planAutoPackages(
    [lot("3", "Kiln", "Motors"), lot("1", "Kiln", "Valves"), lot("2", "Conveyor", "motors "), lot("4", "Conveyor", null, "Small motors")],
    []
  );
  assert.deepEqual(
    plan.create.map((c) => [c.source, c.sourceValue, c.lotNumbers]),
    [
      ["linked_system", "Conveyor", ["2", "4"]],
      ["linked_system", "Kiln", ["1", "3"]],
      // "motors " e "Motors" são o mesmo grupo; o nome vem do primeiro lote na ordem natural.
      ["family", "motors", ["2", "3"]],
      ["family", "Valves", ["1"]],
      ["subfamily", "Small motors", ["4"]]
    ]
  );
  assert.equal(plan.existing, 0);
});

test("re-import only creates packages for new values, matching existing ones case-insensitively", () => {
  const plan = planAutoPackages(
    [lot("1", "Kiln", "Motors"), lot("2", "Kiln", null), lot("3", "Dryer", "Motors")],
    [
      { source: "linked_system", sourceValue: "KILN" },
      { source: "family", sourceValue: "Motors" },
      { source: "family", sourceValue: "Cables" }
    ]
  );
  // Kiln e Motors já têm pacote (os lotes deles são do vendedor); Cables saiu da planilha e nada acontece com ele.
  assert.deepEqual(plan.create.map((c) => [c.sourceValue, c.lotNumbers]), [["Dryer", ["3"]]]);
  assert.equal(plan.existing, 2);
});

test("withdrawn lots do not form packages", () => {
  const plan = planAutoPackages([lot("1", "Kiln"), lot("2", "Dryer", null, null, true)], []);
  assert.deepEqual(plan.create.map((c) => c.sourceValue), ["Kiln"]);
});

test("the same value on two levels makes two packages", () => {
  const plan = planAutoPackages([lot("1", "Steel Structure", "Steel Structure")], []);
  assert.deepEqual(plan.create.map((c) => c.source), ["linked_system", "family"]);
});
