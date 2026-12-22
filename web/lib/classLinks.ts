/**
 * Where to compare real products for each asset class of the model portfolios (Phase 2,
 * F4). Phase 1 pages only: deposits on the savings-rate table, bonds and equities on the fund
 * comparison (bond funds, equity funds and ETFs). Gold and USD have no comparison page yet.
 * Pure data, no React, so it can be unit-tested and reused by every planning page.
 */

export type ClassLink = { path: string; vi: string; en: string };

export const CLASS_LINKS: Readonly<Record<string, ClassLink>> = {
  cash_vnd: { path: "/lai-suat-tiet-kiem", vi: "So sánh lãi suất tiết kiệm", en: "Compare savings rates" },
  gov_bond: { path: "/quy-dau-tu", vi: "Xem quỹ trái phiếu", en: "See bond funds" },
  corp_bond: { path: "/quy-dau-tu", vi: "Xem quỹ trái phiếu", en: "See bond funds" },
  eq_large: { path: "/quy-dau-tu", vi: "Xem ETF và quỹ cổ phiếu", en: "See ETFs and equity funds" },
  eq_midsmall: { path: "/quy-dau-tu", vi: "Xem quỹ cổ phiếu", en: "See equity funds" },
};

/** The comparison page for one asset class, or null when soivi has none yet. */
export function classLink(assetClass: string): ClassLink | null {
  return CLASS_LINKS[assetClass] ?? null;
}

type Mix = { id: string; weights: { asset_class: string; percent: number }[] };

/** The Satellite twin of a Core portfolio (same id), or null without a SoiVí view. */
export function satelliteOf<T extends Mix>(core: Mix, satellite: { portfolios: T[] } | null | undefined): T | null {
  return satellite?.portfolios.find((p) => p.id === core.id) ?? null;
}
