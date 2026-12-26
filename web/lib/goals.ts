/**
 * Probability of reaching a savings goal with a model portfolio (goals-based planning, Phase B).
 * Runs in the browser: nothing the visitor types leaves the device.
 *
 * Model: monthly log returns are normal with mean ln(1 + G) / 12 and variance sigma^2 / 12, where G is
 * the portfolio's expected geometric return and sigma its volatility (VNCMA). The goal value at the end
 * is linear in the monthly contribution C:
 *     V = A * growth + C * annuity,
 * growth = the path's growth of today's savings A, annuity = the path's value of 1 VND contributed at
 * the end of every month (raised by `contributionGrowth` each year). So one simulation answers both
 * "what is the chance?" and "how much a month for an 80% chance?" (a quantile of (goal - A*growth)/annuity).
 * A seeded generator makes the same inputs give the same answer.
 *
 * Phase 2 (P2-2) adds the 90th percentile, a yearly P10–P50–P90 band from the same base paths (no extra run), and
 * the deterministic return a year the plan needs (`requiredReturn`).
 */

export type PortfolioInput = {
  id: string;
  name: string;
  expectedReturn: number; // geometric, percent a year
  volatility: number; // percent a year
  scenarioShift: { adverse: number; favourable: number }; // pp a year, from the VNCMA scenarios
};

export type GoalInput = {
  goal: number; // VND, in today's money when `inTodaysMoney`
  years: number;
  savings: number; // VND today
  monthly: number; // VND a month
  contributionGrowth: number; // percent a year
  inTodaysMoney: boolean;
  inflation: number; // percent a year (VNCMA pi)
};

export type Outcome = {
  probability: number; // 0..1
  median: number;
  p10: number; // 10th percentile of the final value
  p90: number; // 90th percentile of the final value
  monthlyFor80: number; // monthly contribution for an 80% chance (0 if already met)
};

/** Value at the end of a year, in money of that year: 10th, 50th and 90th percentiles over the paths. */
export type BandPoint = { year: number; p10: number; p50: number; p90: number };

export type PortfolioResult = {
  id: string;
  name: string;
  base: Outcome;
  band: BandPoint[]; // year 0 (today) to the goal year, from the base paths
  adverse: Outcome;
  favourable: Outcome;
};

export const PATHS = 4000;
export const TARGET_PROBABILITY = 0.8;

/** Mulberry32: a small, fast, seeded PRNG. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normals(random: () => number): () => number {
  let spare: number | null = null;
  return () => {
    if (spare !== null) {
      const s = spare;
      spare = null;
      return s;
    }
    let u = 0;
    while (u === 0) u = random();
    const v = random();
    const r = Math.sqrt(-2 * Math.log(u));
    spare = r * Math.sin(2 * Math.PI * v);
    return r * Math.cos(2 * Math.PI * v);
  };
}

export function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/** The goal in money of the final year. */
export function nominalGoal(input: GoalInput): number {
  return input.inTodaysMoney ? input.goal * Math.pow(1 + input.inflation / 100, input.years) : input.goal;
}

/** growth and annuity per path, for an expected geometric return and volatility (percent). */
export function simulatePaths(
  expectedReturn: number,
  volatility: number,
  years: number,
  contributionGrowth: number,
  seed: number,
  paths = PATHS,
  recordYears = false,
): Sims {
  const months = Math.max(1, Math.round(years * 12));
  const mu = Math.log(1 + expectedReturn / 100) / 12;
  const sd = volatility / 100 / Math.sqrt(12);
  const step = 1 + contributionGrowth / 100;
  const z = normals(rng(seed));
  const growth = new Float64Array(paths);
  const annuity = new Float64Array(paths);
  const yearsOut = Math.floor(months / 12);
  const yearly = recordYears
    ? {
        growth: Array.from({ length: yearsOut }, () => new Float64Array(paths)),
        annuity: Array.from({ length: yearsOut }, () => new Float64Array(paths)),
      }
    : undefined;
  for (let p = 0; p < paths; p++) {
    let value = 1; // growth of 1 VND held from today
    let fund = 0; // value of the contributions so far, per 1 VND of first-year contribution
    let contribution = 1;
    for (let m = 0; m < months; m++) {
      if (m > 0 && m % 12 === 0) contribution *= step;
      const factor = Math.exp(mu + sd * z());
      value *= factor;
      fund = fund * factor + contribution;
      if (yearly && (m + 1) % 12 === 0) {
        yearly.growth[(m + 1) / 12 - 1][p] = value;
        yearly.annuity[(m + 1) / 12 - 1][p] = fund;
      }
    }
    growth[p] = value;
    annuity[p] = fund;
  }
  return yearly ? { growth, annuity, yearly } : { growth, annuity };
}

/** Per-path growth of 1 VND held and value of 1 VND contributed monthly; optionally at every year end. */
export type Sims = {
  growth: Float64Array;
  annuity: Float64Array;
  yearly?: { growth: Float64Array[]; annuity: Float64Array[] }; // index y-1 = end of year y
};

/** P10–P50–P90 of the plan's value at each year end, from recorded paths. Year 0 is today's savings. */
export function band(input: Pick<GoalInput, "savings" | "monthly">, sims: Sims): BandPoint[] {
  if (!sims.yearly) throw new Error("band needs paths recorded with recordYears");
  const points: BandPoint[] = [{ year: 0, p10: input.savings, p50: input.savings, p90: input.savings }];
  sims.yearly.growth.forEach((g, i) => {
    const a = sims.yearly!.annuity[i];
    const values = Array.from(g, (gp, p) => input.savings * gp + input.monthly * a[p]).sort((x, y) => x - y);
    points.push({ year: i + 1, p10: quantile(values, 0.1), p50: quantile(values, 0.5), p90: quantile(values, 0.9) });
  });
  return points;
}

export type RequiredReturn =
  | { status: "ok"; rate: number } // percent a year
  | { status: "met" } // the savings and contributions reach the goal with no return at all
  | { status: "unreachable" }; // would need more than MAX_REQUIRED_RETURN a year

export const MAX_REQUIRED_RETURN = 50; // percent a year: beyond this the answer is "not reachable"

/** Value at the goal date with a steady return of `rate` percent a year (monthly compounding). */
export function futureValue(input: Omit<GoalInput, "goal" | "inTodaysMoney" | "inflation">, rate: number): number {
  const months = Math.max(1, Math.round(input.years * 12));
  const factor = Math.pow(1 + rate / 100, 1 / 12);
  const step = 1 + input.contributionGrowth / 100;
  let value = input.savings;
  let contribution = input.monthly;
  for (let m = 0; m < months; m++) {
    if (m > 0 && m % 12 === 0) contribution *= step;
    value = value * factor + contribution;
  }
  return value;
}

/**
 * The steady return a year that makes the plan land exactly on the goal (in goal-year money), by bisection.
 * The value grows with the rate, so the root is unique. No randomness: this is the bar a portfolio's expected
 * return has to clear, not a chance.
 */
export function requiredReturn(input: GoalInput): RequiredReturn {
  const goal = nominalGoal(input);
  if (futureValue(input, 0) >= goal) return { status: "met" };
  if (futureValue(input, MAX_REQUIRED_RETURN) < goal) return { status: "unreachable" };
  let lo = 0;
  let hi = MAX_REQUIRED_RETURN;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (futureValue(input, mid) >= goal) hi = mid;
    else lo = mid;
  }
  return { status: "ok", rate: (lo + hi) / 2 };
}

export function outcome(input: GoalInput, sims: Sims): Outcome {
  const goal = nominalGoal(input);
  const finals: number[] = [];
  const needed: number[] = [];
  let hits = 0;
  for (let p = 0; p < sims.growth.length; p++) {
    const v = input.savings * sims.growth[p] + input.monthly * sims.annuity[p];
    finals.push(v);
    if (v >= goal) hits++;
    needed.push(Math.max(0, (goal - input.savings * sims.growth[p]) / sims.annuity[p]));
  }
  finals.sort((a, b) => a - b);
  needed.sort((a, b) => a - b);
  return {
    probability: hits / sims.growth.length,
    median: quantile(finals, 0.5),
    p10: quantile(finals, 0.1),
    p90: quantile(finals, 0.9),
    monthlyFor80: quantile(needed, TARGET_PROBABILITY),
  };
}

export function plan(input: GoalInput, portfolios: PortfolioInput[], seed = 2027): PortfolioResult[] {
  return portfolios.map((p, i) => {
    const sims = (shift: number, k: number, record = false) =>
      simulatePaths(p.expectedReturn + shift, p.volatility, input.years, input.contributionGrowth, seed + 97 * i + k, PATHS, record);
    const run = (shift: number, k: number) => outcome(input, sims(shift, k));
    const base = sims(0, 0, true); // the base run also records year ends, for the band
    return {
      id: p.id,
      name: p.name,
      base: outcome(input, base),
      band: band(input, base),
      adverse: run(p.scenarioShift.adverse, 1),
      favourable: run(p.scenarioShift.favourable, 2),
    };
  });
}

/** Portfolio scenario shift = weighted shift of its classes (pp a year). */
export function scenarioShift(
  weights: { asset_class: string; percent: number }[],
  classes: { id: string; expected_return: string; scenarios: { adverse: string; favourable: string } }[],
): { adverse: number; favourable: number } {
  const by = new Map(classes.map((c) => [c.id, c]));
  let adverse = 0;
  let favourable = 0;
  for (const w of weights) {
    const c = by.get(w.asset_class);
    if (!c) continue;
    adverse += (w.percent / 100) * (Number(c.scenarios.adverse) - Number(c.expected_return));
    favourable += (w.percent / 100) * (Number(c.scenarios.favourable) - Number(c.expected_return));
  }
  return { adverse, favourable };
}

export type LeverId = "monthly" | "wait" | "smaller" | "riskier" | "safer" | "cheaper"; // "cheaper": added by the report when costs are counted
export type Lever = {
  id: LeverId;
  probability: number; // 0..1, with the lever pulled
  delta: number; // percentage points against the plan as it stands
  portfolio?: PortfolioInput; // for riskier/safer: the portfolio moved to
};

export const LEVER_MONTHLY = 1_000_000; // VND a month more
export const LEVER_YEARS = 2; // years later
export const LEVER_GOAL = 0.1; // goal 10% smaller

/**
 * Plan levers: how the chance of reaching the goal moves when the person pulls one lever at a time: save
 * 1 million VND more a month, wait 2 more years, aim 10% lower, or move one risk level up or down. Each run
 * uses the same seed as `plan()` for one portfolio, so a lever's delta comes from the lever, not from noise:
 * monthly and goal levers even reuse the very same paths.
 */
export function levers(input: GoalInput, portfolios: PortfolioInput[], index: number, seed = 2027): Lever[] {
  const p = portfolios[index];
  if (!p) return [];
  const sims = (q: PortfolioInput, years: number) =>
    simulatePaths(q.expectedReturn, q.volatility, years, input.contributionGrowth, seed, PATHS);
  const own = sims(p, input.years);
  const base = outcome(input, own).probability;
  const out: Lever[] = [];
  const add = (id: LeverId, probability: number, portfolio?: PortfolioInput) =>
    out.push({ id, probability, delta: (probability - base) * 100, ...(portfolio ? { portfolio } : {}) });
  add("monthly", outcome({ ...input, monthly: input.monthly + LEVER_MONTHLY }, own).probability);
  const later = { ...input, years: input.years + LEVER_YEARS };
  add("wait", outcome(later, sims(p, later.years)).probability);
  add("smaller", outcome({ ...input, goal: input.goal * (1 - LEVER_GOAL) }, own).probability);
  const up = portfolios[index + 1];
  if (up) add("riskier", outcome(input, sims(up, input.years)).probability, up);
  const down = portfolios[index - 1];
  if (down) add("safer", outcome(input, sims(down, input.years)).probability, down);
  return out;
}
