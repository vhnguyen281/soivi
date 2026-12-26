/**
 * Financial health check (step 2–3 of the six-step planning process, ISO 22222 / FPSB). Runs in the browser.
 *
 * Six groups, after the common ground of G20/GPFI, CGAP (2026) and the FPSB/CFP Board practice standards:
 *   cashflow   - is there a surplus after spending and debt payments? (CGAP 1)
 *   debt       - debt payments over income, DSTI (CGAP 7)
 *   reserve    - months the deposits cover spending and debt payments if income stops (CGAP 8, 9)
 *   liquidity  - do assets that sell within weeks cover what falls due in the next 3 years?
 *   protection - is the main earner insured when someone depends on the income? (CGAP 10)
 *   goals      - are the goals quantified, and does the monthly surplus cover what they need? (CGAP 11–13)
 * Each group is "ok", "watch" or "act". If any foundation group (cashflow, debt, reserve, liquidity, protection)
 * is "act", the verdict is "safety": build the foundation before investing more. Otherwise "optimise".
 * Wealth alone does not decide it: two families with the same assets can land on opposite sides.
 */

import { LIQUID, type BalanceSheet, type GoalPlan, type Profile } from "./balanceSheet.ts";

export type Protection = {
  dependents: boolean; // children, parents or a partner rely on the income
  lifeCover: boolean; // the main earner has life or income-protection cover
  healthCover: boolean; // the household has health insurance beyond the compulsory one
};

export type HealthId = "reserve" | "debt" | "protection" | "cashflow" | "liquidity" | "goals";
export type Status = "ok" | "watch" | "act";
export type HealthItem = { id: HealthId; status: Status; value: number; target: number };
export type Health = { items: HealthItem[]; verdict: "safety" | "optimise"; priorities: HealthId[] };

export const RESERVE_MIN = 3; // months: below this, act
export const RESERVE_GOOD = 6; // months: from here, ok
export const DSTI_MAX = 0.4; // debt payments over income
export const SAVINGS_GOOD = 0.2; // surplus over income
export const LIQUIDITY_YEARS = 3; // goals due within this many years must be covered by liquid assets

// Order of the "what to fix first" list: the foundation before the goals.
const ORDER: HealthId[] = ["reserve", "debt", "protection", "cashflow", "liquidity", "goals"];
const FOUNDATION: ReadonlySet<HealthId> = new Set(["reserve", "debt", "protection", "cashflow", "liquidity"]);

const sum = (xs: number[]) => xs.reduce((s, v) => s + v, 0);

export function healthCheck(p: Profile, sheet: BalanceSheet, protection: Protection, plan: GoalPlan | null): Health {
  const income = p.monthlyIncome + p.annualBonus / 12;
  const outgoing = p.monthlySpending + p.monthlyDebtPayment;
  const surplus = income - outgoing;
  const r = sheet.ratios;

  const cashflow: HealthItem = {
    id: "cashflow",
    status: surplus < 0 ? "act" : r.savingsRate < SAVINGS_GOOD ? "watch" : "ok",
    value: r.savingsRate,
    target: SAVINGS_GOOD,
  };
  const debt: HealthItem = { id: "debt", status: r.debtService > DSTI_MAX ? "act" : "ok", value: r.debtService, target: DSTI_MAX };
  const months = r.liquidityMonths;
  const reserve: HealthItem = {
    id: "reserve",
    status: months < RESERVE_MIN ? "act" : months < RESERVE_GOOD ? "watch" : "ok",
    value: months,
    target: RESERVE_GOOD,
  };

  // Liquid assets against six months of outgoings plus the goals due within three years (today's money).
  const liquid = sum(p.assets.filter((a) => LIQUID.has(a.kind)).map((a) => a.value));
  const dueSoon = RESERVE_GOOD * outgoing + sum(p.goals.filter((g) => g.years <= LIQUIDITY_YEARS).map((g) => g.amount));
  const liquidity: HealthItem = {
    id: "liquidity",
    status: liquid < dueSoon ? "act" : "ok",
    value: liquid,
    target: dueSoon,
  };

  const protectionItem: HealthItem = {
    id: "protection",
    status: protection.dependents && !protection.lifeCover ? "act" : !protection.healthCover ? "watch" : "ok",
    value: Number(protection.lifeCover) + Number(protection.healthCover),
    target: 2,
  };

  let goals: HealthItem;
  if (!plan || plan.allocation.goals.length === 0) goals = { id: "goals", status: "watch", value: 0, target: 0 };
  else {
    const need = plan.monthlyTotal;
    goals = { id: "goals", status: plan.monthlySurplus >= need ? "ok" : "watch", value: Math.max(0, plan.monthlySurplus), target: need };
  }

  const items = [reserve, debt, protectionItem, cashflow, liquidity, goals];
  const priorities = ORDER.filter((id) => items.find((i) => i.id === id)!.status !== "ok").sort(
    (a, b) => rank(items, a) - rank(items, b) || ORDER.indexOf(a) - ORDER.indexOf(b),
  );
  const verdict = items.some((i) => FOUNDATION.has(i.id) && i.status === "act") ? "safety" : "optimise";
  return { items, verdict, priorities };
}

// "act" before "watch"; within each, the ORDER above.
function rank(items: HealthItem[], id: HealthId): number {
  return items.find((i) => i.id === id)!.status === "act" ? 0 : 1;
}
