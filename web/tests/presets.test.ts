// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";

import { economicBalanceSheet, type Profile } from "../lib/balanceSheet.ts";
import { checkup, fromBalanceSheet } from "../lib/checkup.ts";
import { healthCheck } from "../lib/health.ts";
import { preset, PRESETS, type PresetForm, type PresetId } from "../lib/presets.ts";

const rates = { govBond: 4, inflation: 4 };
const profile = (f: PresetForm): Profile => ({
  age: Number(f.age),
  retirementAge: Number(f.retirementAge),
  lifeExpectancy: Number(f.lifeExpectancy),
  monthlyIncome: Number(f.monthlyIncome),
  annualBonus: Number(f.annualBonus),
  incomeGrowth: Number(f.incomeGrowth),
  job: f.job,
  monthlySpending: Number(f.monthlySpending),
  retirementSpending: Number(f.retirementSpending),
  monthlyPension: Number(f.monthlyPension),
  monthlyDebtPayment: Number(f.monthlyDebtPayment),
  assets: f.assets.map((a) => ({ kind: a.kind, name: a.name, value: Number(a.value) })),
  debts: f.debts.map((d) => ({ name: d.name, balance: Number(d.balance) })),
  goals: f.goals.map((g) => ({ name: g.name, amount: Number(g.amount), years: Number(g.years), essential: g.essential })),
});
const health = (id: PresetId) => {
  const f = preset(id, "vi");
  const p = profile(f);
  const h = healthCheck(p, economicBalanceSheet(p, rates), { dependents: f.dependents, lifeCover: f.lifeCover, healthCover: f.healthCover }, null);
  return { verdict: h.verdict, status: Object.fromEntries(h.items.map((i) => [i.id, i.status])) };
};

test("every preset is complete in both languages", () => {
  for (const id of PRESETS) {
    for (const lang of ["vi", "en"] as const) {
      const f = preset(id, lang);
      assert.ok(f.assets.length && f.goals.length, id);
      for (const v of [f.monthlyIncome, f.monthlySpending, ...f.assets.map((a) => a.value)]) assert.match(v, /^\d+$/);
    }
  }
});

test("the young family and the executive have their foundations in place", () => {
  assert.equal(health("family").verdict, "optimise");
  assert.equal(health("executive").verdict, "optimise");
});

test("the property-heavy household: debt payments too high, little cash, no life cover", () => {
  const h = health("property");
  assert.equal(h.verdict, "safety");
  assert.equal(h.status.debt, "act");
  assert.equal(h.status.protection, "act");
});

test("the business owner: dependents without life cover", () => {
  const h = health("owner");
  assert.equal(h.verdict, "safety");
  assert.equal(h.status.protection, "act");
});

test("the executive's employer shares show as a concentration on the check-up", () => {
  const { holdings } = fromBalanceSheet({ assets: preset("executive", "vi").assets });
  const c = checkup(holdings, [], null, 4);
  assert.ok(c.warnings.some((w) => w.kind === "holding"));
});
