// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";

import { classFees, MAX_FEE, netOfFee, netReturn, portfolioFee, routeFee } from "../lib/fees.ts";
import { plan, type GoalInput, type PortfolioInput } from "../lib/goals.ts";

const funds = [
  { group: "equity_fund" as const, management_fee: 1.5 },
  { group: "equity_fund" as const, management_fee: 2 },
  { group: "equity_fund" as const, management_fee: null },
  { group: "bond_fund" as const, management_fee: 1.2 },
  { group: "etf" as const, management_fee: 0.6 },
];

test("classFees: median per group, funds without a fee left out", () => {
  const f = classFees(funds, "2026-10-31");
  assert.equal(f.equity, 1.75);
  assert.equal(f.bond, 1.2);
  assert.equal(f.nEquity, 2);
  assert.equal(f.nBond, 1);
  assert.equal(classFees([], "x").equity, null);
});

test("portfolioFee: weights the fund fee of bonds and shares; deposits, gold, dollars pay none", () => {
  const f = classFees(funds, "x");
  const weights = [
    { asset_class: "cash_vnd", percent: 21 },
    { asset_class: "gov_bond", percent: 10 },
    { asset_class: "corp_bond", percent: 8 },
    { asset_class: "eq_large", percent: 39 },
    { asset_class: "eq_midsmall", percent: 13 },
    { asset_class: "gold", percent: 9 },
  ];
  assert.ok(Math.abs(portfolioFee(weights, f) - (0.18 * 1.2 + 0.52 * 1.75)) < 1e-12);
  assert.equal(portfolioFee([{ asset_class: "cash_vnd", percent: 100 }], f), 0);
  assert.equal(portfolioFee([{ asset_class: "unknown", percent: 100 }], f), 0);
});

test("routeFee: none is zero, custom is clamped, funds needs the statistics", () => {
  const w = [{ asset_class: "eq_large", percent: 100 }];
  const f = classFees(funds, "x");
  assert.equal(routeFee("none", w, f, 3), 0);
  assert.equal(routeFee("custom", w, f, 9), MAX_FEE);
  assert.equal(routeFee("custom", w, f, -1), 0);
  assert.equal(routeFee("funds", w, f, 0), 1.75);
  assert.equal(routeFee("funds", w, null, 0), 0);
});

test("netReturn compounds the cost: (1 + G)(1 - f) - 1", () => {
  assert.ok(Math.abs(netReturn(8, 1) - 6.92) < 1e-9);
  assert.ok(Math.abs(netReturn(8, 0) - 8) < 1e-9);
});

test("a fee lowers the chance and the middle outcome, on the same paths", () => {
  const input: GoalInput = {
    goal: 2_000_000_000,
    years: 12,
    savings: 300_000_000,
    monthly: 8_000_000,
    contributionGrowth: 0,
    inTodaysMoney: true,
    inflation: 3.9,
  };
  const p: PortfolioInput = { id: "g", name: "G", expectedReturn: 8.48, volatility: 10.8, scenarioShift: { adverse: -2, favourable: 1 } };
  const gross = plan(input, [p])[0];
  const net = plan(input, [netOfFee(p, 1.1)])[0];
  assert.ok(net.base.probability < gross.base.probability);
  assert.ok(net.base.median < gross.base.median);
  assert.ok(net.base.monthlyFor80 > gross.base.monthlyFor80);
  assert.equal(netOfFee(p, 0), p);
  assert.deepEqual(netOfFee(p, 1.1).scenarioShift, p.scenarioShift);
});
