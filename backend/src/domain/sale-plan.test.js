"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { delayDays, toUsd, moneyInput, validRates } = require("./sale-plan");

const rates = { usdBrl: 5.6, eurUsd: 1.15 };

test("the delay is the expected completion minus the original plan, in days", () => {
  assert.equal(delayDays("2026-10-09", "2026-12-06"), 58);
  assert.equal(delayDays("2026-08-24", "2026-01-08"), -228);
  assert.equal(delayDays("2027-02-03", "2027-02-03"), 0);
  assert.equal(delayDays(null, "2027-02-03"), null);
  assert.equal(delayDays("2027-02-03", null), null);
});

test("values convert to dollars by the exchange rate; dollars need none", () => {
  assert.equal(toUsd(8500000, "BRL", rates), 1517857.14);
  assert.equal(toUsd(1000, "EUR", rates), 1150);
  assert.equal(toUsd(14828, "USD", null), 14828);
  assert.equal(toUsd(100, "BRL", null), null);
  assert.equal(toUsd(100, "BRL", { usdBrl: 0, eurUsd: 1 }), null);
  assert.equal(toUsd(null, "USD", rates), null);
  assert.equal(validRates(rates), true);
  assert.equal(validRates({ usdBrl: 5.6 }), false);
});

test("a value comes with a currency, never negative, and empty means no value", () => {
  assert.deepEqual(moneyInput({ amount: "1593678.456", currency: "USD" }), { value: { amount: 1593678.46, currency: "USD" } });
  assert.deepEqual(moneyInput({ amount: "", currency: "USD" }), { value: null });
  assert.deepEqual(moneyInput(null), { value: null });
  assert.deepEqual(moneyInput({ amount: 10, currency: "GBP" }), { error: "currency" });
  assert.deepEqual(moneyInput({ amount: -1, currency: "USD" }), { error: "invalid" });
  assert.deepEqual(moneyInput({ amount: "abc", currency: "USD" }), { error: "invalid" });
  assert.deepEqual(moneyInput(12), { error: "invalid" });
});
