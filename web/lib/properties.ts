/**
 * Four properties of a portfolio, on the check-up: diversification, liquidity, cost and fit with the horizon.
 * Each gets ok / watch / act from a public, fixed threshold, so the same holdings always get the same answer.
 * Thresholds are SoiVí's own (see DECISIONS 2026-12-26); runs in the browser.
 */

import { modelGroups, type Checkup, type ModelWeights } from "./checkup.ts";
import { portfolioFee, type ClassFees } from "./fees.ts";
import { longestFit } from "./horizon.ts";
import { portfolioTax, yearlyTax, type Holding as TaxHolding, type TaxTable } from "./tax.ts";

export type Status = "ok" | "watch" | "act";
export type PropertyId = "diversity" | "liquidity" | "cost" | "horizon";

export const THRESHOLDS = {
  diversity: { ok: 3, watch: 2 }, // effective number of groups (1 / HHI)
  liquidity: { ok: 40, watch: 20 }, // percent of everything that can be sold within days (all but property)
  cost: { ok: 15, watch: 25 }, // yearly cost and tax as a percent of the expected return
  horizon: { ok: 5, watch: 15 }, // equity share above the model that fits the horizon, percentage points
} as const;

export type Property =
  | { id: "diversity"; status: Status; effective: number; concentrated: number }
  | { id: "liquidity"; status: Status; liquidShare: number }
  | { id: "cost"; status: Status | null; fee: number; tax: number; expected: number; share: number }
  | { id: "horizon"; status: Status; years: number; equity: number; fitEquity: number; fitName: string };

export type ModelStats = ModelWeights & { expectedReturn: number; volatility: number };

const EQUITY = ["eq_large", "eq_midsmall", "eq_global"] as const;
const grade = (value: number, ok: number, watch: number, higherIsBetter: boolean): Status =>
  higherIsBetter ? (value >= ok ? "ok" : value >= watch ? "watch" : "act") : value <= ok ? "ok" : value <= watch ? "watch" : "act";

/** Expected geometric return of a class mix (percent), from VNCMA class returns; cash at hand earns nothing. */
export function mixReturn(classes: { asset_class: string; percent: number }[], returns: Record<string, number>): number {
  const total = classes.reduce((s, c) => s + c.percent, 0);
  if (total <= 0) return 0;
  return classes.reduce((s, c) => s + c.percent * (returns[c.asset_class] ?? 0), 0) / total;
}

export function properties(
  result: Checkup,
  opts: {
    models: ModelStats[]; // the five Core model portfolios, cautious first
    returns: Record<string, number>; // VNCMA expected return per class, percent
    fees: ClassFees | null;
    taxes: TaxTable | null;
    holding: TaxHolding; // how shares and bonds are held: through open-ended funds, or bought directly
    years: number; // when most of this money will be needed
  },
): Property[] {
  const out: Property[] = [];

  const concentrated = result.warnings.filter((w) => w.kind === "group" || w.kind === "holding").length;
  const diversity = grade(result.effective, THRESHOLDS.diversity.ok, THRESHOLDS.diversity.watch, true);
  out.push({ id: "diversity", status: concentrated && diversity === "ok" ? "watch" : diversity, effective: result.effective, concentrated });

  const liquidShare = result.total ? (100 * result.liquid) / result.total : 0;
  out.push({ id: "liquidity", status: grade(liquidShare, THRESHOLDS.liquidity.ok, THRESHOLDS.liquidity.watch, true), liquidShare });

  const fee = opts.holding === "funds" && opts.fees ? portfolioFee(result.classes, opts.fees) : 0;
  const tax = opts.taxes ? yearlyTax(portfolioTax(result.classes, opts.taxes, opts.holding, opts.years), opts.years) : 0;
  const expected = mixReturn(result.classes, opts.returns);
  const share = expected > 0 ? (100 * (fee + tax)) / expected : 0;
  out.push({
    id: "cost",
    status: expected > 0 ? grade(share, THRESHOLDS.cost.ok, THRESHOLDS.cost.watch, false) : null,
    fee,
    tax,
    expected,
    share,
  });

  if (opts.models.length) {
    const level = longestFit(opts.models, opts.years);
    const fit = opts.models[level - 1];
    const m = modelGroups(fit);
    const fitEquity = EQUITY.reduce((s, g) => s + m[g], 0);
    const equity = EQUITY.reduce((s, g) => s + result.groups[g], 0);
    out.push({
      id: "horizon",
      status: grade(equity - fitEquity, THRESHOLDS.horizon.ok, THRESHOLDS.horizon.watch, false),
      years: opts.years,
      equity,
      fitEquity,
      fitName: fit.name,
    });
  }
  return out;
}
