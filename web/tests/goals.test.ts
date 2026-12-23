// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  band,
  futureValue,
  MAX_REQUIRED_RETURN,
  nominalGoal,
  outcome,
  plan,
  quantile,
  requiredReturn,
  rng,
  scenarioShift,
  simulatePaths,
  type GoalInput,
} from "../lib/goals.ts";

const base: GoalInput = {
  goal: 1_000_000_000,
  years: 10,
  savings: 200_000_000,
  monthly: 5_000_000,
  contributionGrowth: 0,
  inTodaysMoney: false,
  inflation: 4,
};

test("seeded generator is repeatable and uniform-ish", () => {
  const a = rng(1);
  const b = rng(1);
  const xs = Array.from({ length: 10000 }, () => a());
  assert.deepEqual(xs.slice(0, 5), Array.from({ length: 5 }, () => b()));
  const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
  assert.ok(Math.abs(mean - 0.5) < 0.01);
});

test("zero volatility gives the textbook future value", () => {
  const sims = simulatePaths(6, 0, 10, 0, 1, 10);
  const monthly = Math.pow(1.06, 1 / 12);
  assert.ok(Math.abs(sims.growth[0] - Math.pow(1.06, 10)) < 1e-9);
  const annuity = (Math.pow(monthly, 120) - 1) / (monthly - 1); // end-of-month payments
  assert.ok(Math.abs(sims.annuity[0] - annuity) < 1e-6);
  const r = outcome({ ...base, goal: 200_000_000 * Math.pow(1.06, 10) + 5_000_000 * annuity - 1 }, sims);
  assert.equal(r.probability, 1);
});

test("the monthly amount for 80% gives about an 80% chance", () => {
  const sims = simulatePaths(8, 12, 10, 0, 7, 4000);
  const first = outcome(base, sims);
  const second = outcome({ ...base, monthly: first.monthlyFor80 }, sims);
  assert.ok(Math.abs(second.probability - 0.8) < 0.01, String(second.probability));
});

test("goal in today's money is inflated; more risk widens the spread", () => {
  assert.ok(Math.abs(nominalGoal({ ...base, inTodaysMoney: true }) - 1e9 * Math.pow(1.04, 10)) < 1);
  const calm = outcome(base, simulatePaths(8, 3, 10, 0, 3));
  const wild = outcome(base, simulatePaths(8, 20, 10, 0, 3));
  assert.ok(calm.median - calm.p10 < wild.median - wild.p10);
});

test("scenarios move the chance the right way, and plans are repeatable", () => {
  const portfolios = [
    { id: "g", name: "Growth", expectedReturn: 9, volatility: 12, scenarioShift: { adverse: -1.2, favourable: 1.2 } },
  ];
  const [r] = plan(base, portfolios);
  assert.ok(r.adverse.probability < r.base.probability && r.base.probability < r.favourable.probability);
  assert.deepEqual(plan(base, portfolios), plan(base, portfolios));
  const shift = scenarioShift(
    [
      { asset_class: "a", percent: 50 },
      { asset_class: "b", percent: 50 },
    ],
    [
      { id: "a", expected_return: "10", scenarios: { adverse: "8", favourable: "12" } },
      { id: "b", expected_return: "5", scenarios: { adverse: "5", favourable: "5" } },
    ],
  );
  assert.deepEqual(shift, { adverse: -1, favourable: 1 });
  assert.equal(quantile([1, 2, 3, 4, 5], 0.5), 3);
});

// ---- Phase 2 (P2-2): P90, yearly band, required return ----

const portfolio = { id: "bal", name: "Cân bằng", expectedReturn: 8, volatility: 9, scenarioShift: { adverse: -1, favourable: 1 } };

test("P90 sits above the median and P10 below", () => {
  const [r] = plan(base, [portfolio]);
  assert.ok(r.base.p10 < r.base.median && r.base.median < r.base.p90);
});

test("the yearly band runs from today to the goal year and ends on the base outcome", () => {
  const [r] = plan(base, [portfolio]);
  assert.equal(r.band.length, base.years + 1);
  assert.deepEqual(r.band[0], { year: 0, p10: base.savings, p50: base.savings, p90: base.savings });
  for (const b of r.band) assert.ok(b.p10 <= b.p50 && b.p50 <= b.p90, `year ${b.year}`);
  // Same base paths, so the last year matches the table exactly.
  const last = r.band[base.years];
  assert.equal(last.p50, r.base.median);
  assert.equal(last.p10, r.base.p10);
  assert.equal(last.p90, r.base.p90);
  // With contributions the middle outcome keeps rising, and the spread widens with time.
  for (let y = 1; y <= base.years; y++) {
    assert.ok(r.band[y].p50 > r.band[y - 1].p50);
    assert.ok(r.band[y].p90 - r.band[y].p10 > r.band[y - 1].p90 - r.band[y - 1].p10);
  }
});

test("band refuses paths recorded without year ends", () => {
  assert.throws(() => band(base, simulatePaths(8, 9, 5, 0, 1, 10)));
});

test("required return: a textbook case, a contributions case and its round trip", () => {
  // 100 doubling to 200 in 10 years with nothing added: 2^(1/10) - 1.
  const lump: GoalInput = { ...base, goal: 200, savings: 100, monthly: 0 };
  const r = requiredReturn(lump);
  assert.equal(r.status, "ok");
  if (r.status === "ok") assert.ok(Math.abs(r.rate - (Math.pow(2, 0.1) - 1) * 100) < 1e-6);

  const r2 = requiredReturn(base);
  assert.equal(r2.status, "ok");
  if (r2.status === "ok") {
    assert.ok(Math.abs(futureValue(base, r2.rate) - nominalGoal(base)) / nominalGoal(base) < 1e-6);
    // A goal in today's money needs a higher nominal return.
    const r3 = requiredReturn({ ...base, inTodaysMoney: true });
    assert.ok(r3.status === "ok" && r3.rate > r2.rate);
  }
});

test("required return matches the zero-volatility simulation", () => {
  const r = requiredReturn(base);
  assert.equal(r.status, "ok");
  if (r.status !== "ok") return;
  const sims = simulatePaths(r.rate, 0, base.years, 0, 1, 1);
  const value = base.savings * sims.growth[0] + base.monthly * sims.annuity[0];
  assert.ok(Math.abs(value - base.goal) / base.goal < 1e-6);
});

test("required return: already met, unreachable, and the edges", () => {
  assert.deepEqual(requiredReturn({ ...base, goal: 100_000_000 }), { status: "met" });
  // Exactly covered by money put in: met, no return needed.
  assert.deepEqual(requiredReturn({ ...base, goal: 200_000_000 + 5_000_000 * 120 }), { status: "met" });
  assert.deepEqual(requiredReturn({ ...base, goal: 1e15 }), { status: "unreachable" });
  // Just inside the cap is still solvable.
  const edge = { ...base, goal: futureValue(base, MAX_REQUIRED_RETURN - 0.01) };
  const r = requiredReturn(edge);
  assert.ok(r.status === "ok" && Math.abs(r.rate - (MAX_REQUIRED_RETURN - 0.01)) < 1e-6);
  // Nothing saved and nothing added can never reach a positive goal.
  assert.deepEqual(requiredReturn({ ...base, savings: 0, monthly: 0 }), { status: "unreachable" });
});

test("levers: same seed as plan(), saving more and aiming lower always help", async () => {
  const { levers } = await import("../lib/goals.ts");
  const ports = [
    { id: "a", name: "A", expectedReturn: 6, volatility: 3, scenarioShift: { adverse: 0, favourable: 0 } },
    { id: "b", name: "B", expectedReturn: 8.5, volatility: 11, scenarioShift: { adverse: 0, favourable: 0 } },
    { id: "c", name: "C", expectedReturn: 9.1, volatility: 13, scenarioShift: { adverse: 0, favourable: 0 } },
  ];
  const input: GoalInput = { ...base, goal: 2_000_000_000, years: 12, savings: 300_000_000, monthly: 8_000_000, inTodaysMoney: true, inflation: 3.9 };
  const ls = levers(input, ports, 1);
  const by = Object.fromEntries(ls.map((l) => [l.id, l]));
  const now = plan(input, [ports[1]])[0].base.probability;
  assert.equal(ls.length, 5);
  for (const l of ls) assert.ok(Math.abs(l.delta - (l.probability - now) * 100) < 1e-9);
  assert.ok(by.monthly.delta > 0);
  assert.ok(by.smaller.delta > 0);
  assert.ok(by.wait.delta > 0);
  assert.ok(by.riskier.delta > 0 && by.safer.delta < 0);
  assert.equal(by.riskier.portfolio?.id, "c");
  // ends of the scale: no riskier lever at the top, no safer lever at the bottom
  assert.ok(!levers(input, ports, 2).some((l) => l.id === "riskier"));
  assert.ok(!levers(input, ports, 0).some((l) => l.id === "safer"));
  assert.deepEqual(levers(input, ports, 9), []);
});
