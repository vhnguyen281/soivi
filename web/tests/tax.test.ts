import assert from "node:assert/strict";
import { test } from "node:test";

import { dividendYield, portfolioTax, taxTable, yearlyTax } from "../lib/tax.ts";

const classes = [
  { id: "cash_vnd", expected_return: "5.23", formula: "pi 3.90 + r_star 1.34 = 5.23" },
  { id: "gov_bond", expected_return: "4.35", formula: "y0 4.49" },
  { id: "corp_bond", expected_return: "5.35", formula: "E_gov 4.35 + spread 2.00 - loss 1.00 = 5.35" },
  { id: "eq_large", expected_return: "10.12", formula: "VN30: D/P 2.34 + pi 3.90" },
  { id: "eq_midsmall", expected_return: "10.80", formula: "VNMID: D/P 1.88 + pi 3.90; VNSML: D/P 3.92 + pi 3.90" },
  { id: "gold", expected_return: "4.40", formula: "pi_us 2.30" },
];
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test("dividend yield is read from the VNCMA formula, several indices averaged", () => {
  assert.equal(dividendYield("VN30: D/P 2.34 + pi 3.90"), 2.34);
  near(dividendYield("VNMID: D/P 1.88 + x; VNSML: D/P 3.92 + y")!, 2.9);
  assert.equal(dividendYield("pi 3.90"), null);
});

test("deposits and government bonds are exempt; shares pay 5% of dividends", () => {
  const t = taxTable(classes);
  assert.deepEqual(t.cash_vnd, { income: 0, sale: 0, fundExempt: false });
  assert.deepEqual(t.gov_bond, { income: 0, sale: 0, fundExempt: false });
  near(t.eq_large.income, 0.117); // 5% x 2.34
  near(t.corp_bond.income, 0.2675); // 5% x 5.35
  assert.equal(t.gold.sale, 0.1);
});

test("a share class with no dividend yield raises", () => {
  assert.throws(() => taxTable([{ id: "eq_large", expected_return: "10", formula: "pi 3.90" }]), /D\/P/);
});

test("funds held 2 years or more pay nothing; gold still pays on sale", () => {
  const t = taxTable(classes);
  const w = [
    { asset_class: "eq_large", percent: 60 },
    { asset_class: "gold", percent: 10 },
    { asset_class: "cash_vnd", percent: 30 },
  ];
  const funds = portfolioTax(w, t, "funds", 10);
  near(funds.income, 0);
  near(funds.sale, 0.01);
  const short = portfolioTax(w, t, "funds", 1);
  near(short.sale, 0.07);
  const direct = portfolioTax(w, t, "direct", 10);
  near(direct.income, 0.6 * 0.117);
  near(direct.sale, 0.07);
});

test("the sale tax is spread over the horizon", () => {
  near(yearlyTax({ income: 0, sale: 0.1 }, 1), 0.1);
  near(yearlyTax({ income: 0.2, sale: 0 }, 10), 0.2);
  const ten = yearlyTax({ income: 0, sale: 0.1 }, 10);
  assert.ok(ten > 0.0099 && ten < 0.0101);
});
