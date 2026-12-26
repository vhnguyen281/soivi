// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";

import { economicBalanceSheet, type Profile } from "../lib/balanceSheet.ts";
import { healthCheck } from "../lib/health.ts";

const rates = { govBond: 4, inflation: 4 };

// Two households with the same 15 billion VND, the same income (120 million a month) and the same essential
// spending (50 million): one saves 50 million a month, the other pays 65 million in debt.
const family = (over: Partial<Profile>): Profile => ({
  age: 36,
  retirementAge: 60,
  lifeExpectancy: 85,
  monthlyIncome: 120_000_000,
  annualBonus: 0,
  incomeGrowth: 0,
  job: "stable",
  monthlySpending: 50_000_000,
  retirementSpending: 35_000_000,
  monthlyPension: 0,
  monthlyDebtPayment: 0,
  assets: [],
  debts: [],
  goals: [],
  ...over,
});

const a = family({
  monthlyDebtPayment: 20_000_000,
  assets: [
    { kind: "deposit", name: "", value: 1_200_000_000 },
    { kind: "stock", name: "", value: 600_000_000 },
    { kind: "home", name: "", value: 7_000_000_000 },
    { kind: "property", name: "", value: 5_000_000_000 },
  ],
  debts: [{ name: "", balance: 1_500_000_000 }],
});
const b = family({
  monthlyDebtPayment: 65_000_000,
  assets: [
    { kind: "deposit", name: "", value: 300_000_000 },
    { kind: "stock", name: "", value: 200_000_000 },
    { kind: "home", name: "", value: 7_000_000_000 },
    { kind: "property", name: "", value: 7_500_000_000 },
  ],
  debts: [{ name: "", balance: 6_000_000_000 }],
});

test("reserve months count debt payments: 1.2 billion over 70 million = 17.1 months", () => {
  const s = economicBalanceSheet(a, rates);
  assert.ok(Math.abs(s.ratios.liquidityMonths - 1_200 / 70) < 1e-9);
  assert.ok(Math.abs(economicBalanceSheet(b, rates).ratios.liquidityMonths - 300 / 115) < 1e-9); // 2.6 months
});

test("same wealth, opposite verdicts: A can optimise, B must build safety first", () => {
  const ha = healthCheck(a, economicBalanceSheet(a, rates), { dependents: true, lifeCover: true, healthCover: true }, null);
  const hb = healthCheck(b, economicBalanceSheet(b, rates), { dependents: true, lifeCover: false, healthCover: true }, null);
  assert.equal(ha.verdict, "optimise");
  assert.equal(hb.verdict, "safety");
  const st = (h: typeof ha, id: string) => h.items.find((i) => i.id === id)!.status;
  assert.equal(st(ha, "debt"), "ok"); // 16.7%
  assert.equal(st(hb, "debt"), "act"); // 54.2%
  assert.equal(st(hb, "reserve"), "act");
  assert.equal(st(hb, "protection"), "act");
  assert.equal(st(hb, "cashflow"), "watch"); // 5 million a month: positive but thin
  // B fixes the reserve first, then debt, then protection; goals not yet quantified come last.
  assert.deepEqual(hb.priorities.slice(0, 3), ["reserve", "debt", "protection"]);
  assert.equal(hb.priorities.at(-1), "goals");
});

test("liquidity: goals due within 3 years must be covered by assets that sell quickly", () => {
  const soon = { ...a, goals: [{ name: "Nhà", amount: 2_000_000_000, years: 2, essential: true }] };
  const h = healthCheck(soon, economicBalanceSheet(soon, rates), { dependents: false, lifeCover: false, healthCover: true }, null);
  assert.equal(h.items.find((i) => i.id === "liquidity")!.status, "act"); // 1.8 billion liquid < 6*70m + 2 billion
  assert.equal(h.verdict, "safety");
});

test("no dependents: no life cover needed; spending above income is always act", () => {
  const short = { ...a, monthlySpending: 110_000_000 };
  const h = healthCheck(short, economicBalanceSheet(short, rates), { dependents: false, lifeCover: false, healthCover: true }, null);
  assert.equal(h.items.find((i) => i.id === "protection")!.status, "ok");
  assert.equal(h.items.find((i) => i.id === "cashflow")!.status, "act");
});
