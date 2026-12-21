"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { convertQuantity, proposalTotal, latest, bestOffer, offerRatio, chanceOf } = require("./proposal");

const rates = { usdBrl: 5.6, eurUsd: 1.15 };

test("kilograms and tonnes convert; pieces only with pieces", () => {
  assert.equal(convertQuantity(280, "t", "kg"), 280000);
  assert.equal(convertQuantity(5000, "kg", "t"), 5);
  assert.equal(convertQuantity(12, "piece", "piece"), 12);
  assert.equal(convertQuantity(12, "piece", "kg"), null);
  assert.equal(convertQuantity(null, "t", "kg"), null);
});

test("a lump sum is its own total", () => {
  assert.deepEqual(proposalTotal({ priceType: "lump_sum", amount: "7800000", currency: "BRL" }, null), {
    amount: 7800000,
    currency: "BRL",
    quantity: null,
    unit: null,
    fromReference: false
  });
});

test("a unit price uses its quantity, or the reference quantity of the package", () => {
  const perKg = { priceType: "unit", amount: "26.30", currency: "BRL", unit: "kg" };
  assert.equal(proposalTotal({ ...perKg, quantity: "1000" }, null).amount, 26300);
  const ref = proposalTotal(perKg, { quantity: 280, unit: "t" });
  assert.equal(ref.amount, 7364000);
  assert.equal(ref.quantity, 280000);
  assert.equal(ref.fromReference, true);
  assert.equal(proposalTotal(perKg, null), null);
  assert.equal(proposalTotal({ ...perKg, unit: "piece" }, { quantity: 280, unit: "t" }), null);
});

test("the latest version is the one that counts", () => {
  assert.equal(latest([{ version: 1 }, { version: 3 }, { version: 2 }]).version, 3);
  assert.equal(latest([]), null);
});

test("the best offer is the highest total in dollars, among companies that did not leave", () => {
  const rows = [
    { id: "a", stage: "proposal", total: { amount: 8500000, currency: "BRL" } },
    { id: "b", stage: "withdrew", total: { amount: 8929748, currency: "BRL" } },
    { id: "c", stage: "proposal", total: { amount: 1400000, currency: "USD" } },
    { id: "d", stage: "proposal", total: null }
  ];
  const best = bestOffer(rows, rates);
  assert.equal(best.row.id, "a");
  assert.equal(best.usd, 1517857.14);
  assert.equal(bestOffer([{ stage: "declined", total: { amount: 1, currency: "USD" } }], rates), null);
});

test("without exchange rates the best offer compares within the most common currency", () => {
  const rows = [
    { id: "a", stage: "proposal", total: { amount: 100, currency: "BRL" } },
    { id: "b", stage: "proposal", total: { amount: 300, currency: "BRL" } },
    { id: "c", stage: "proposal", total: { amount: 900, currency: "EUR" } }
  ];
  const best = bestOffer(rows, null);
  assert.equal(best.row.id, "b");
  assert.equal(best.usd, null);
});

test("offer over estimate, with two decimals", () => {
  assert.equal(offerRatio(1517857.14, 1593678), 0.95);
  assert.equal(offerRatio(null, 1593678), null);
  assert.equal(offerRatio(100, 0), null);
});

test("the chance of a way to sell comes from the client's sheet", () => {
  assert.equal(chanceOf("Likelly"), "likely");
  assert.equal(chanceOf("Medium"), "medium");
  assert.equal(chanceOf("Hard to sell"), "hard");
  assert.equal(chanceOf("N/A"), "not_applicable");
  assert.equal(chanceOf(""), null);
  assert.equal(chanceOf("Maybe"), null);
});
