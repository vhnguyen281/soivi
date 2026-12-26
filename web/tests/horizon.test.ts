import assert from "node:assert/strict";
import { test } from "node:test";

import { LOSS_CHANCE, longestFit, lossChance, minYears, normalCdf } from "../lib/horizon.ts";

// The approved 2027Q1 model portfolios (geometric return, volatility).
const models = [
  { expectedReturn: 5.98, volatility: 2.63 },
  { expectedReturn: 6.92, volatility: 5.39 },
  { expectedReturn: 7.74, volatility: 8.11 },
  { expectedReturn: 8.48, volatility: 10.8 },
  { expectedReturn: 9.1, volatility: 12.99 },
];

test("normal cdf", () => {
  assert.ok(Math.abs(normalCdf(0) - 0.5) < 1e-7);
  assert.ok(Math.abs(normalCdf(1.6448536) - 0.95) < 1e-6);
  assert.ok(Math.abs(normalCdf(-1.96) - 0.025) < 1e-5);
});

test("minimum years for the model portfolios: 1, 2, 4, 5, 7", () => {
  assert.deepEqual(models.map((m) => minYears(m.expectedReturn, m.volatility)), [1, 2, 4, 5, 7]);
});

test("at the minimum the chance of a loss is at most the threshold, a year earlier it is above", () => {
  for (const m of models.slice(1)) {
    const n = minYears(m.expectedReturn, m.volatility);
    assert.ok(lossChance(m.expectedReturn, m.volatility, n) <= LOSS_CHANCE);
    assert.ok(lossChance(m.expectedReturn, m.volatility, n - 1) > LOSS_CHANCE);
  }
});

test("no positive return never gets there; no volatility is one year", () => {
  assert.equal(minYears(0, 10), Infinity);
  assert.equal(minYears(-1, 10), Infinity);
  assert.equal(minYears(5, 0), 1);
});

test("the riskiest portfolio that fits a horizon", () => {
  assert.equal(longestFit(models, 1), 1);
  assert.equal(longestFit(models, 3), 2);
  assert.equal(longestFit(models, 5), 4);
  assert.equal(longestFit(models, 20), 5);
});
