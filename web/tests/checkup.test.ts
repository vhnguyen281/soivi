import assert from "node:assert/strict";
import { test } from "node:test";

import {
  checkup,
  fromBalanceSheet,
  modelGroups,
  scenarioChange,
  type Holding,
  type ModelWeights,
  type StressScenario,
} from "../lib/checkup.ts";

const S2022: StressScenario = {
  id: "2022",
  name: "2022",
  start: "2022-01",
  end: "2022-12",
  method: "data",
  shocks: [
    { asset_class: "cash_vnd", percent: "5.00", estimate: false },
    { asset_class: "corp_bond", percent: "4.00", estimate: false },
    { asset_class: "eq_large", percent: "-35.00", estimate: false },
    { asset_class: "eq_midsmall", percent: "-46.00", estimate: false },
    { asset_class: "gold", percent: null, estimate: false },
    { asset_class: "real_estate", percent: null, estimate: false },
  ],
};
const S2008: StressScenario = { ...S2022, id: "2008", method: "manual", shocks: [{ asset_class: "eq_large", percent: "-66.00", estimate: true }] };

const MODEL: ModelWeights = {
  id: "can-bang",
  name: "Cân bằng",
  weights: [
    { asset_class: "cash_vnd", percent: 20 },
    { asset_class: "gov_bond", percent: 15 },
    { asset_class: "corp_bond", percent: 15 },
    { asset_class: "eq_large", percent: 40 },
    { asset_class: "gold", percent: 10 },
  ],
};

const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test("model weights fold government and corporate bonds, and deposits, into the visitor's groups", () => {
  const g = modelGroups(MODEL);
  assert.equal(g.bond, 30);
  assert.equal(g.cash, 20);
  assert.equal(g.eq_large, 40);
});

test("scenario change weighs known shocks, counts cash as 0% and reports what is not covered", () => {
  const r = scenarioChange(
    [
      { asset_class: "eq_large", percent: 50 },
      { asset_class: "cash", percent: 20 },
      { asset_class: "gold", percent: 30 },
    ],
    S2022,
  );
  near(r.percent, -17.5);
  near(r.covered, 70);
  assert.equal(r.estimate, false);
  assert.equal(scenarioChange([{ asset_class: "eq_large", percent: 100 }], S2008).estimate, true);
});

test("check-up: shares, concentration, drift and stress in VND", () => {
  const holdings: Holding[] = [
    { kind: "deposit", name: "Tiết kiệm", value: 200_000_000 },
    { kind: "stock_large", name: "FPT", value: 600_000_000 },
    { kind: "stock_small", name: "Quỹ nhỏ", value: 200_000_000 },
    { kind: "property", name: "Căn hộ", value: 1_000_000_000 },
  ];
  const c = checkup(holdings, [S2022, S2008], MODEL, 3);
  assert.equal(c.total, 2_000_000_000);
  assert.equal(c.liquid, 1_000_000_000);
  near(c.propertyShare, 50);
  near(c.groups.eq_large, 60);
  near(c.equity, 80);
  near(c.hhi, 0.2 ** 2 + 0.6 ** 2 + 0.2 ** 2);
  near(c.effective, 1 / 0.44);
  assert.deepEqual(
    c.warnings.map((w) => w.kind),
    ["group", "holding"],
  );
  const eq = c.drift?.find((d) => d.group === "eq_large");
  assert.deepEqual(eq, { group: "eq_large", yours: 60, model: 40, gap: 20, flag: true });
  const [y2022, y2008] = c.stress;
  near(y2022.percent, 0.2 * 5 + 0.6 * -35 + 0.2 * -46);
  near(y2022.change, (y2022.percent / 100) * 1_000_000_000, 1e-3);
  near(y2022.covered, 100);
  near(y2022.model!.percent, 20 * 0.05 + 15 * 0.04 + 40 * -0.35);
  near(y2022.model!.covered, 75); // gov_bond and gold have no figure in this fixture
  near(y2008.covered, 60);
  assert.equal(y2008.estimate, true);
});

test("check-up warnings: property-heavy, idle cash at level 3+, nothing liquid", () => {
  const heavy = checkup(
    [
      { kind: "cash", name: "", value: 100 },
      { kind: "property", name: "", value: 900 },
    ],
    [],
    null,
    4,
  );
  assert.deepEqual(
    heavy.warnings.map((w) => w.kind),
    ["property", "cash"],
  );
  assert.equal(heavy.drift, null);
  assert.equal(checkup([{ kind: "cash", name: "", value: 100 }], [], null, 2).warnings.length, 0);
  const empty = checkup([{ kind: "property", name: "", value: 100 }], [S2022], MODEL, 3);
  assert.deepEqual(empty.warnings.map((w) => w.kind), ["empty", "property"]);
  assert.equal(empty.stress.length, 0);
  assert.equal(empty.drift, null);
});

test("balance sheet import maps kinds and skips the home, business and other", () => {
  const r = fromBalanceSheet({
    assets: [
      { kind: "deposit", name: "TK", value: "100000000" },
      { kind: "stock", name: "VN30", value: "50000000" },
      { kind: "home", name: "Nhà", value: "3000000000" },
      { kind: "other", name: "", value: "1" },
      { kind: "gold", name: "", value: "" },
      "junk",
    ],
  });
  assert.deepEqual(r.holdings, [
    { kind: "deposit", name: "TK", value: 100_000_000 },
    { kind: "stock_large", name: "VN30", value: 50_000_000 },
  ]);
  assert.equal(r.skipped, 2);
  assert.deepEqual(fromBalanceSheet(null), { holdings: [], skipped: 0 });
});
