/**
 * Minimum holding period for a model portfolio, worked out from its VNCMA expected return and volatility.
 *
 * Same model as the goal simulation: log wealth after T years is normal with mean T * ln(1 + G) and standard
 * deviation sigma * sqrt(T) (G geometric return, sigma volatility). The chance of ending with less money than was
 * put in (a nominal loss, before inflation) is therefore Phi(-sqrt(T) * ln(1 + G) / sigma), and it falls below
 * LOSS_CHANCE once T >= (z * sigma / ln(1 + G))^2, z the (1 - LOSS_CHANCE) normal quantile. Rounded up to
 * whole years, at least one.
 *
 * Normal returns understate crashes, so this is a floor: hold at least this long, longer is safer.
 */

export const LOSS_CHANCE = 0.05; // the published threshold: at most a 5% chance of ending below what was put in
const Z = 1.6448536269514722; // normal quantile at 0.95

/** Standard normal cumulative distribution (Abramowitz and Stegun 26.2.17, error under 1e-7). */
export function normalCdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989422804014327 * Math.exp((-x * x) / 2);
  const tail = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x >= 0 ? 1 - tail : tail;
}

/** Chance (0..1) of ending below the money put in after `years`, for a geometric return and volatility in percent. */
export function lossChance(expectedReturn: number, volatility: number, years: number): number {
  const drift = Math.log(1 + expectedReturn / 100);
  if (volatility <= 0) return drift >= 0 ? 0 : 1;
  return normalCdf((-Math.sqrt(years) * drift) / (volatility / 100));
}

/** Whole years to hold so the chance of a nominal loss is at most LOSS_CHANCE; Infinity if it never gets there. */
export function minYears(expectedReturn: number, volatility: number): number {
  const drift = Math.log(1 + expectedReturn / 100);
  if (drift <= 0) return Infinity;
  const t = Math.pow((Z * volatility) / 100 / drift, 2);
  return Math.max(1, Math.ceil(t - 1e-9));
}

/** The riskiest portfolio (1-based level) whose minimum holding period fits `years`; 1 if none does. */
export function longestFit(portfolios: { expectedReturn: number; volatility: number }[], years: number): number {
  let level = 1;
  portfolios.forEach((p, i) => {
    if (minYears(p.expectedReturn, p.volatility) <= years) level = i + 1;
  });
  return level;
}
