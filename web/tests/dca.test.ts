import assert from "node:assert/strict";
import { test } from "node:test";

import { dcaPlan, maxGap, splitMoney } from "../lib/dca.ts";

const target = { cash: 20, bond: 30, eq: 50 };
const near = (a: number, b: number, e = 1) => assert.ok(Math.abs(a - b) <= e, `${a} != ${b}`);
const total = (a: Record<string, number>) => Object.values(a).reduce((s, v) => s + v, 0);

test("money goes to the shortfalls first, in proportion when it is not enough", () => {
  const s = splitMoney({ cash: 100, bond: 0, eq: 0 }, target, 50);
  // New total 150: bond short 45, eq short 75; 50 shared 45:75.
  near(s.bond, 18.75, 1e-9);
  near(s.eq, 31.25, 1e-9);
  assert.equal(s.cash, 0);
});

test("when money covers every shortfall the rest follows the model", () => {
  const s = splitMoney({ cash: 20, bond: 20, eq: 50 }, target, 10);
  // New total 100: bond short 10, nothing else short.
  near(s.bond, 10, 1e-9);
  near(total(s), 10, 1e-9);
  const t = splitMoney({ cash: 20, bond: 30, eq: 50 }, target, 100);
  near(t.cash, 20, 1e-9);
  near(t.bond, 30, 1e-9);
  near(t.eq, 50, 1e-9);
});

test("already on target needs no months", () => {
  const p = dcaPlan({ cash: 20, bond: 30, eq: 50 }, target, 10, 0);
  assert.equal(p.months, 0);
  assert.equal(p.surplus, 0);
});

test("all in deposits: moving the surplus over 12 months reaches the model by month 12", () => {
  const h = { cash: 1_000_000_000, bond: 0, eq: 0 };
  const p = dcaPlan(h, target, 10_000_000, 12);
  near(p.surplus, 800_000_000);
  near(p.move, 800_000_000 / 12);
  // First month: deposits leave by the moved amount, minus the part of new money that goes to deposits.
  near(total(p.first), 10_000_000);
  assert.ok(p.first.cash < 0);
  assert.ok(p.months !== null && p.months <= 12);
  assert.ok(p.gapAfter <= 5);
});

test("new money alone closes a gap slowly; with nothing moved and no money it never does", () => {
  const h = { cash: 1_000_000_000, bond: 0, eq: 0 };
  const slow = dcaPlan(h, target, 20_000_000, 0);
  assert.ok(slow.months === null || slow.months > 24);
  assert.equal(dcaPlan(h, target, 0, 0).months, null);
  near(maxGap(h, target), 80, 1e-9);
});

test("moved deposits fill every short group against the whole portfolio, not just the largest", () => {
  // 3 bn deposits, 600 m shares: on 3.6 bn, shares (target 50%) are short 1.2 bn, bonds (30%) 1.08 bn.
  const p = dcaPlan({ cash: 3_000_000_000, bond: 0, eq: 600_000_000 }, target, 0, 12);
  assert.ok(p.first.eq > 0.3 * p.move, `shares got ${p.first.eq} of ${p.move}`);
  assert.ok(p.first.bond > 0.3 * p.move);
  near(p.first.eq + p.first.bond, p.move);
});
