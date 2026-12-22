// Short names of the VNCMA asset classes used in lessons and planners.
export const CLASS_NAMES: Record<string, { vi: string; en: string }> = {
  cash_vnd: { vi: "Tiền gửi", en: "Deposits" },
  gov_bond: { vi: "Trái phiếu chính phủ", en: "Government bonds" },
  corp_bond: { vi: "Trái phiếu doanh nghiệp", en: "Corporate bonds" },
  eq_large: { vi: "Cổ phiếu VN30", en: "VN30 shares" },
  eq_midsmall: { vi: "Cổ phiếu vừa và nhỏ", en: "Mid and small caps" },
  gold: { vi: "Vàng", en: "Gold" },
  usd: { vi: "Đô la Mỹ", en: "US dollar" },
};

export type ClassStat = { id: string; name: string; ret: number; vol: number };

// Full English names of every VNCMA class. Approved payloads carry only the Vietnamese name
// (`name`) and are immutable, so English pages translate here, by class id.
export const CLASS_FULL_EN: Record<string, string> = {
  cash_vnd: "VND deposits (12 months)",
  gov_bond: "Government bonds (10 years)",
  corp_bond: "Corporate bonds",
  eq_large: "Large-cap shares (VN30)",
  eq_midsmall: "Mid and small-cap shares (VNMID, VNSML)",
  gold: "Gold (world price in VND)",
  usd: "US dollar",
  eq_global: "Global shares (S&P 500 in VND)",
  real_estate: "Residential real estate",
};

/** A class's name in the page language: the payload's own name in Vietnamese, ours in English. */
export function className(id: string, vi: string, lang: "vi" | "en"): string {
  return lang === "vi" ? vi : (CLASS_FULL_EN[id] ?? CLASS_NAMES[id]?.en ?? vi);
}

// English names of the VNCMA macro inputs (the payload has Vietnamese only).
export const MACRO_EN: Record<string, string> = {
  g: "Real GDP growth",
  pi: "Vietnam inflation (CPI)",
  pi_us: "US inflation",
  d: "VND depreciation against the USD",
  tp: "Term premium (10 years minus 1 year)",
  r_star: "Neutral real rate (interbank)",
  r_star_gov: "Short-term real rate of the bond market",
};

// Fixed colour per asset class (never by rank), in the validated series order.
export const CLASS_COLOR: Record<string, string> = {
  cash_vnd: "var(--series-1)",
  gov_bond: "var(--series-2)",
  corp_bond: "var(--series-3)",
  eq_large: "var(--series-4)",
  eq_midsmall: "var(--series-5)",
  gold: "var(--series-6)",
  usd: "var(--series-7)",
};
