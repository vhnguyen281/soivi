import assert from "node:assert/strict";
import { test } from "node:test";

import { checkup, type Holding } from "../lib/checkup.ts";
import { mixReturn, properties, type ModelStats } from "../lib/properties.ts";
import { taxTable } from "../lib/tax.ts";

const w = (cash: number, bond: number, large: number, small: number, gold: number) => [
  { asset_class: "cash_vnd", percent: cash },
  { asset_class: "corp_bond", percent: bond },
  { asset_class: "eq_large", percent: large },
  { asset_class: "eq_midsmall", percent: small },
  { asset_class: "gold", percent: gold },
];
// Cautious first; return and volatility give minimum holds of 1, 2, 4, 5, 7 years.
const models: ModelStats[] = [
  { id: "1", name: "L1", weights: w(80, 10, 5, 0, 5), expectedReturn: 5.98, volatility: 2.63 },
  { id: "2", name: "L2", weights: w(60, 15, 15, 5, 5), expectedReturn: 6.92, volatility: 5.39 },
  { id: "3", name: "L3", weights: w(40, 15, 30, 10, 5), expectedReturn: 7.74, volatility: 8.11 },
  { id: "4", name: "L4", weights: w(25, 10, 40, 20, 5), expectedReturn: 8.48, volatility: 10.8 },
  { id: "5", name: "L5", weights: w(10, 10, 50, 25, 5), expectedReturn: 9.1, volatility: 12.99 },
];
const returns = { cash_vnd: 5.23, corp_bond: 5.35, eq_large: 10.12, eq_midsmall: 10.8, gold: 4.4 };
const taxes = taxTable([
  { id: "cash_vnd", expected_return: "5.23", formula: "" },
  { id: "corp_bond", expected_return: "5.35", formula: "" },
  { id: "eq_large", expected_return: "10.12", formula: "D/P 2.34" },
  { id: "eq_midsmall", expected_return: "10.80", formula: "D/P 2.9" },
  { id: "gold", expected_return: "4.40", formula: "" },
]);
const fees = { bond: 1.2, equity: 1.75, nBond: 5, nEquity: 11, asOf: "2026-10-31" };
const run = (h: Holding[], years: number, holding: "funds" | "direct" = "funds") =>
  Object.fromEntries(properties(checkup(h, [], null, 3), { models, returns, fees, taxes, holding, years }).map((p) => [p.id, p]));

test("one share, mostly property: concentrated and illiquid", () => {
  const p = run(
    [
      { kind: "stock_large", name: "A", value: 200 },
      { kind: "property", name: "", value: 900 },
    ],
    10,
  );
  assert.equal(p.diversity.status, "act");
  assert.equal(p.liquidity.status, "act");
});

test("a spread portfolio held through funds for 10 years is fine on all four", () => {
  const p = run(
    [
      { kind: "deposit", name: "", value: 250 },
      { kind: "bond", name: "", value: 150 },
      { kind: "stock_large", name: "Quỹ A", value: 200 },
      { kind: "stock_large", name: "Quỹ B", value: 150 },
      { kind: "stock_small", name: "", value: 150 },
      { kind: "gold", name: "", value: 100 },
    ],
    10,
  );
  for (const id of ["diversity", "liquidity", "cost", "horizon"]) assert.equal(p[id].status, "ok", id);
});

test("all in equity funds: costs take a large share of the return", () => {
  const p = run([{ kind: "stock_large", name: "", value: 100 }, { kind: "stock_small", name: "", value: 100 }], 10);
  assert.ok(p.cost.id === "cost" && p.cost.fee > 1.7);
  assert.equal(p.cost.status, "watch");
  const direct = run([{ kind: "stock_large", name: "", value: 100 }, { kind: "stock_small", name: "", value: 100 }], 10, "direct");
  assert.equal(direct.cost.status, "ok");
});

test("70% shares for money needed in 3 years is too much equity", () => {
  const p = run(
    [
      { kind: "deposit", name: "", value: 300 },
      { kind: "stock_large", name: "", value: 700 },
    ],
    3,
  );
  // 3 years fits level 2 (20% equity): 70% is 50 points above.
  assert.ok(p.horizon.id === "horizon" && p.horizon.fitName === "L2");
  assert.equal(p.horizon.status, "act");
});

test("mixed return ignores cash at hand", () => {
  assert.equal(mixReturn([{ asset_class: "cash", percent: 50 }, { asset_class: "eq_large", percent: 50 }], returns), 5.06);
});
