/**
 * Gradual rebalancing with new money: how to split what is added each month so the portfolio moves towards the
 * model portfolio without selling, and, optionally, how to move a surplus of deposits into the model over a
 * chosen number of months (dollar-cost averaging into the market rather than all at once).
 *
 * Buy-only rule for one month's money M on holdings h (VND per group) and target weights w (percent):
 *   the new total is T = sum(h) + M; each group's shortfall is d = max(0, w * T - h).
 *   If the shortfalls add up to M or less, each gets its shortfall and the rest follows w;
 *   otherwise M is shared in proportion to the shortfalls.
 * Prices are held still: this is a plan for the next months, to be redone at each review, not a forecast.
 * Spreading an entry over months does not raise the expected return; it lowers the regret of investing all of it
 * just before a fall, at the cost of holding cash longer.
 */

export const ON_TARGET = 5; // percentage points: every group within this of the model counts as on target
export const MAX_MONTHS = 120;

export type Amounts = Record<string, number>; // VND per group
export type Weights = Record<string, number>; // percent per group, summing to ~100

const sum = (a: Amounts) => Object.values(a).reduce((s, v) => s + v, 0);

/** One month's money split over the groups, buy-only. */
export function splitMoney(holdings: Amounts, target: Weights, money: number): Amounts {
  const groups = Object.keys(target);
  const out = Object.fromEntries(groups.map((g) => [g, 0])) as Amounts;
  if (money <= 0) return out;
  const total = sum(holdings) + money;
  const short = Object.fromEntries(groups.map((g) => [g, Math.max(0, (target[g] / 100) * total - (holdings[g] ?? 0))])) as Amounts;
  const need = sum(short);
  const weightSum = groups.reduce((s, g) => s + target[g], 0) || 1;
  for (const g of groups) {
    out[g] = need <= money ? short[g] + ((money - need) * target[g]) / weightSum : (money * short[g]) / need;
  }
  return out;
}

/** Deposits moved into the non-cash groups: shortfalls against the whole-portfolio model first, then by weight. */
function placeMoved(after: Amounts, target: Weights, others: Weights, moved: number): Amounts {
  const out = Object.fromEntries(Object.keys(others).map((g) => [g, 0])) as Amounts;
  if (moved <= 0) return out;
  const total = sum(after) + moved; // the moved money is still counted in deposits until it is placed
  const short = Object.fromEntries(Object.keys(others).map((g) => [g, Math.max(0, (target[g] / 100) * total - (after[g] ?? 0))])) as Amounts;
  const need = sum(short);
  const weightSum = Object.values(others).reduce((t, v) => t + v, 0) || 1;
  for (const g of Object.keys(others)) {
    out[g] = need <= moved ? short[g] + ((moved - need) * others[g]) / weightSum : (moved * short[g]) / need;
  }
  return out;
}

/** Largest gap with the model, percentage points. */
export function maxGap(holdings: Amounts, target: Weights): number {
  const total = sum(holdings);
  if (total <= 0) return 100;
  return Math.max(...Object.keys(target).map((g) => Math.abs((100 * (holdings[g] ?? 0)) / total - target[g])));
}

export type DcaPlan = {
  surplus: number; // deposits above the model's cash weight, VND (moved over `spread` months when spread > 0)
  move: number; // deposits moved into the other groups each month, VND
  first: Amounts; // the first month's split of new money plus moved deposits, by group (cash negative when moved)
  months: number | null; // months until every group is within ON_TARGET; 0 already there; null not within MAX_MONTHS
  gapNow: number;
  gapAfter: number; // largest gap after `spread` months, or after 12 when nothing is moved
};

/**
 * The plan: `monthly` VND of new money each month, plus the deposit surplus moved in equal parts over `spread`
 * months (0: leave deposits as they are). `cashGroup` names the deposits group.
 */
export function dcaPlan(holdings: Amounts, target: Weights, monthly: number, spread: number, cashGroup = "cash"): DcaPlan {
  const total = sum(holdings);
  const surplus = Math.max(0, (holdings[cashGroup] ?? 0) - ((target[cashGroup] ?? 0) / 100) * total);
  const move = spread > 0 ? surplus / spread : 0;
  const others = Object.fromEntries(Object.keys(target).filter((g) => g !== cashGroup).map((g) => [g, target[g]])) as Weights;

  const step = (h: Amounts, month: number): { next: Amounts; split: Amounts } => {
    const moved = month <= spread ? Math.min(move, h[cashGroup] ?? 0) : 0;
    const base = { ...h, [cashGroup]: (h[cashGroup] ?? 0) - moved };
    const fresh = splitMoney(base, target, monthly);
    // Moved deposits go only to the other groups, by their shortfall against the model on the whole portfolio.
    const placed = placeMoved(
      Object.fromEntries(Object.keys(target).map((g) => [g, (base[g] ?? 0) + (fresh[g] ?? 0)])) as Amounts,
      target,
      others,
      moved,
    );
    const split = Object.fromEntries(Object.keys(target).map((g) => [g, (fresh[g] ?? 0) + (placed[g] ?? 0) - (g === cashGroup ? moved : 0)])) as Amounts;
    const next = Object.fromEntries(Object.keys(target).map((g) => [g, (h[g] ?? 0) + split[g]])) as Amounts;
    return { next, split };
  };

  const gapNow = maxGap(holdings, target);
  let h = { ...holdings };
  let first: Amounts | null = null;
  let months: number | null = gapNow <= ON_TARGET ? 0 : null;
  let gapAfter = gapNow;
  const horizon = spread > 0 ? spread : 12;
  for (let m = 1; m <= MAX_MONTHS && (months === null || m <= horizon); m++) {
    const { next, split } = step(h, m);
    if (!first) first = split;
    h = next;
    if (months === null && maxGap(h, target) <= ON_TARGET) months = m;
    if (m === horizon) gapAfter = maxGap(h, target);
  }
  return { surplus, move, first: first ?? {}, months, gapNow, gapAfter };
}
