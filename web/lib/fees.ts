/**
 * Investment costs in the goal plan. Without them a plan is optimistic: a 1% a year fee on a 12-year plan
 * takes about a tenth of the end value. The simulation is unchanged; a portfolio's expected return is made
 * net of its yearly cost before it goes in:
 *     net = (1 + G) * (1 - f) - 1
 * (G = expected geometric return, f = yearly cost, both as fractions). Volatility and the scenario shifts stay
 * as they are.
 *
 * Where the yearly cost of each class comes from (route "funds", held through Vietnamese open-ended funds):
 * the median management fee of the funds in the approved fund statistics (bond funds for bonds, equity funds
 * for shares). Deposits, gold and US dollars have no yearly fee: they are held directly. Only the management
 * fee is counted, so the cost is a floor: subscription and redemption fees, the buy-sell spread on gold and tax
 * are not in it.
 */

import type { FundRow } from "./types";
import type { PortfolioInput } from "./goals";

export type FeeRoute = "funds" | "custom" | "none";

/** Median yearly management fee (percent) of each fund group, with how many funds it comes from. */
export type ClassFees = {
  bond: number | null;
  equity: number | null;
  nBond: number;
  nEquity: number;
  asOf: string;
};

/** Which fund group carries each VNCMA class; null = held directly, no yearly fee. */
export const FEE_GROUP: Record<string, "bond" | "equity" | null> = {
  cash_vnd: null,
  gov_bond: "bond",
  corp_bond: "bond",
  eq_large: "equity",
  eq_midsmall: "equity",
  gold: null,
  usd: null,
};

export const DEFAULT_CUSTOM_FEE = 1; // percent a year, the starting value of "my own figure"
export const MAX_FEE = 5; // percent a year

function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Median management fees from the fund statistics (funds without a listed fee are left out). */
export function classFees(funds: Pick<FundRow, "group" | "management_fee">[], asOf: string): ClassFees {
  const fees = (group: FundRow["group"]) =>
    funds.map((f) => (f.group === group ? f.management_fee : null)).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const bond = fees("bond_fund");
  const equity = fees("equity_fund");
  return { bond: median(bond), equity: median(equity), nBond: bond.length, nEquity: equity.length, asOf };
}

/** Weighted yearly cost of a portfolio held through funds (percent). A class with no fund figure counts 0. */
export function portfolioFee(weights: { asset_class: string; percent: number }[], fees: ClassFees): number {
  let total = 0;
  for (const w of weights) {
    const group = FEE_GROUP[w.asset_class];
    const fee = group ? fees[group] : null;
    if (fee !== null && fee !== undefined) total += (w.percent / 100) * fee;
  }
  return total;
}

/** The yearly cost (percent) of a portfolio for the route chosen. */
export function routeFee(
  route: FeeRoute,
  weights: { asset_class: string; percent: number }[],
  fees: ClassFees | null,
  custom: number,
): number {
  if (route === "none") return 0;
  if (route === "custom") return Math.min(MAX_FEE, Math.max(0, custom));
  return fees ? portfolioFee(weights, fees) : 0;
}

/** Expected geometric return (percent) after a yearly cost (percent). */
export function netReturn(expectedReturn: number, fee: number): number {
  return ((1 + expectedReturn / 100) * (1 - fee / 100) - 1) * 100;
}

/** The same portfolio with its expected return net of a yearly cost and, optionally, a yearly tax drag (pp). */
export function netOfFee<T extends PortfolioInput>(p: T, fee: number, tax = 0): T {
  return fee || tax ? { ...p, expectedReturn: netReturn(p.expectedReturn, fee) - tax } : p;
}

/** How the route holds the portfolio, for tax: through funds, or bought directly (own figure or no costs). */
export const holdingOf = (route: FeeRoute) => (route === "funds" ? "funds" : "direct");
