/**
 * Portfolio check-up (Phase 2, F2; DECISIONS 2026-12-22). Runs in the browser only: what a
 * visitor types never leaves the page.
 *
 * Steps: map each holding to a VNCMA asset class, fold classes into the groups a person can
 * recognise, measure concentration (HHI), compare with the model portfolio of the chosen risk
 * level, and apply the approved historical stress scenarios. Property is recorded and shown as a
 * share of the total, but it is outside the liquid portfolio and never stressed (no reliable data).
 */

export const HOLDING_KINDS = [
  "deposit",
  "cash",
  "bond",
  "stock_large",
  "stock_small",
  "gold",
  "usd",
  "foreign",
  "property",
] as const;
export type HoldingKind = (typeof HOLDING_KINDS)[number];
export type Holding = { kind: HoldingKind; name: string; value: number };

/** VNCMA asset class of each kind; "cash" is cash at hand or a demand account, a known 0% move. */
export const KIND_CLASS: Record<HoldingKind, string> = {
  deposit: "cash_vnd",
  cash: "cash",
  bond: "corp_bond",
  stock_large: "eq_large",
  stock_small: "eq_midsmall",
  gold: "gold",
  usd: "usd",
  foreign: "eq_global",
  property: "real_estate",
};

/** Groups shown to the visitor; model weights fold into the same groups. */
export const GROUPS = ["cash", "bond", "eq_large", "eq_midsmall", "gold", "usd", "eq_global"] as const;
export type Group = (typeof GROUPS)[number];
const CLASS_GROUP: Record<string, Group> = {
  cash: "cash",
  cash_vnd: "cash",
  gov_bond: "bond",
  corp_bond: "bond",
  eq_large: "eq_large",
  eq_midsmall: "eq_midsmall",
  gold: "gold",
  usd: "usd",
  eq_global: "eq_global",
};
const EQUITY: ReadonlySet<Group> = new Set(["eq_large", "eq_midsmall", "eq_global"]);

// Thresholds (percent of the liquid portfolio unless said otherwise). Public and fixed, so the same
// holdings always get the same warnings.
export const LIMITS = {
  group: 50, // one risky group above this share
  holding: 30, // one single holding above this share
  property: 60, // property above this share of everything
  cash: 50, // cash above this share while the chosen level is 3 or more
  drift: 10, // gap with the model portfolio, percentage points
} as const;

export type ModelWeights = { id: string; name: string; weights: { asset_class: string; percent: number }[] };
export type Shock = { asset_class: string; percent: string | null; estimate: boolean };
export type StressScenario = { id: string; name: string; start: string; end: string; method: string; shocks: Shock[] };

export type Warning =
  | { kind: "group"; group: Group; percent: number }
  | { kind: "holding"; name: string; percent: number }
  | { kind: "property"; percent: number }
  | { kind: "cash"; percent: number }
  | { kind: "empty" };

export type DriftRow = { group: Group; yours: number; model: number; gap: number; flag: boolean };

export type StressResult = {
  id: string;
  name: string;
  start: string;
  end: string;
  estimate: boolean; // any figure used was entered by hand
  change: number; // VND, over the covered part
  percent: number; // of the liquid portfolio
  covered: number; // share of the liquid portfolio with a figure, percent
  model: { percent: number; covered: number } | null; // the model portfolio under the same scenario
};

export type Checkup = {
  total: number; // everything, VND
  liquid: number; // without property, VND
  property: number;
  propertyShare: number; // of total, percent
  groups: Record<Group, number>; // percent of liquid
  classes: { asset_class: string; percent: number }[]; // the same by asset class ("cash" is cash at hand), percent of liquid
  equity: number; // percent of liquid
  hhi: number; // 0..1 over groups
  effective: number; // 1 / HHI: how many equal groups this is worth
  warnings: Warning[];
  drift: DriftRow[] | null;
  stress: StressResult[];
};

const round1 = (x: number) => Math.round(x * 10) / 10;

/** Model weights folded into the visitor's groups, percent. */
export function modelGroups(model: ModelWeights): Record<Group, number> {
  const out = Object.fromEntries(GROUPS.map((g) => [g, 0])) as Record<Group, number>;
  for (const w of model.weights) {
    const g = CLASS_GROUP[w.asset_class];
    if (g) out[g] += w.percent;
  }
  return out;
}

/** Percentage change of a mix of classes (weights in percent, summing to ~100) under one scenario. */
export function scenarioChange(
  weights: { asset_class: string; percent: number }[],
  scenario: StressScenario,
): { percent: number; covered: number; estimate: boolean } {
  const shocks = new Map(scenario.shocks.map((s) => [s.asset_class, s]));
  let change = 0;
  let covered = 0;
  let estimate = false;
  for (const w of weights) {
    if (w.percent <= 0) continue;
    if (w.asset_class === "cash") {
      covered += w.percent; // cash at hand does not move in VND
      continue;
    }
    const s = shocks.get(w.asset_class);
    if (!s || s.percent === null) continue;
    change += (w.percent * Number(s.percent)) / 100;
    covered += w.percent;
    estimate ||= s.estimate;
  }
  const total = weights.reduce((a, w) => a + Math.max(0, w.percent), 0) || 1;
  return { percent: (100 * change) / total, covered: (100 * covered) / total, estimate };
}

export function checkup(
  holdings: Holding[],
  scenarios: StressScenario[],
  model: ModelWeights | null,
  level: number,
): Checkup {
  const rows = holdings.filter((h) => Number.isFinite(h.value) && h.value > 0);
  const total = rows.reduce((a, h) => a + h.value, 0);
  const property = rows.filter((h) => h.kind === "property").reduce((a, h) => a + h.value, 0);
  const liquidRows = rows.filter((h) => h.kind !== "property");
  const liquid = total - property;

  const groups = Object.fromEntries(GROUPS.map((g) => [g, 0])) as Record<Group, number>;
  const byClass = new Map<string, number>();
  for (const h of liquidRows) {
    const cls = KIND_CLASS[h.kind];
    groups[CLASS_GROUP[cls]] += liquid ? (100 * h.value) / liquid : 0;
    byClass.set(cls, (byClass.get(cls) ?? 0) + h.value);
  }
  const shares = GROUPS.map((g) => groups[g] / 100);
  const hhi = liquid ? shares.reduce((a, s) => a + s * s, 0) : 0;
  const equity = [...EQUITY].reduce((a, g) => a + groups[g], 0);
  const propertyShare = total ? (100 * property) / total : 0;

  const warnings: Warning[] = [];
  if (!liquid) warnings.push({ kind: "empty" });
  for (const g of GROUPS) {
    if (g !== "cash" && groups[g] > LIMITS.group) warnings.push({ kind: "group", group: g, percent: round1(groups[g]) });
  }
  for (const h of liquidRows) {
    const share = (100 * h.value) / liquid;
    // A deposit spread over one bank is still a deposit: single-holding risk is for market assets.
    if (h.kind !== "deposit" && h.kind !== "cash" && share > LIMITS.holding && liquidRows.length > 1) {
      warnings.push({ kind: "holding", name: h.name, percent: round1(share) });
    }
  }
  if (propertyShare > LIMITS.property) warnings.push({ kind: "property", percent: round1(propertyShare) });
  if (liquid && level >= 3 && groups.cash > LIMITS.cash) warnings.push({ kind: "cash", percent: round1(groups.cash) });

  let drift: DriftRow[] | null = null;
  let modelMix: { asset_class: string; percent: number }[] | null = null;
  if (model && liquid) {
    const m = modelGroups(model);
    drift = GROUPS.map((g) => {
      const gap = groups[g] - m[g];
      return { group: g, yours: round1(groups[g]), model: round1(m[g]), gap: round1(gap), flag: Math.abs(gap) >= LIMITS.drift };
    });
    modelMix = model.weights;
  }

  const mix = [...byClass].map(([asset_class, v]) => ({ asset_class, percent: liquid ? (100 * v) / liquid : 0 }));
  const stress: StressResult[] = liquid
    ? scenarios.map((s) => {
        const r = scenarioChange(mix, s);
        const m = modelMix ? scenarioChange(modelMix, s) : null;
        return {
          id: s.id,
          name: s.name,
          start: s.start,
          end: s.end,
          estimate: r.estimate,
          change: (r.percent / 100) * liquid,
          percent: r.percent,
          covered: r.covered,
          model: m ? { percent: m.percent, covered: m.covered } : null,
        };
      })
    : [];

  return {
    total,
    liquid,
    property,
    propertyShare,
    groups,
    classes: mix,
    equity,
    hhi,
    effective: hhi ? 1 / hhi : 0,
    warnings,
    drift,
    stress,
  };
}

/** Holdings from the balance sheet the visitor saved on /bang-can-doi ("soivi.balance.v1").
 * Listed stocks are taken as large caps; the home, a business stake and "other" are left out. */
export function fromBalanceSheet(raw: unknown): { holdings: Holding[]; skipped: number } {
  const map: Record<string, HoldingKind | null> = {
    deposit: "deposit",
    bond: "bond",
    stock: "stock_large",
    gold: "gold",
    usd: "usd",
    property: "property",
    home: null,
    business: null,
    other: null,
  };
  const assets = raw && typeof raw === "object" ? (raw as { assets?: unknown }).assets : null;
  if (!Array.isArray(assets)) return { holdings: [], skipped: 0 };
  const holdings: Holding[] = [];
  let skipped = 0;
  for (const a of assets.slice(0, 20)) {
    if (!a || typeof a !== "object") continue;
    const o = a as Record<string, unknown>;
    const value = Number(String(o.value ?? "").replace(/\D/g, ""));
    if (!value) continue;
    const kind = map[String(o.kind)];
    if (!kind) {
      skipped += 1;
      continue;
    }
    holdings.push({ kind, name: String(o.name ?? "").slice(0, 40), value });
  }
  return { holdings, skipped };
}
