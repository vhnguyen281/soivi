/**
 * Personal income tax in the goal simulation, under the Law on Personal Income Tax No. 109/2025/QH15
 * (in force from 01/07/2026). Tax is a drag on the portfolio's expected return, next to the investment cost.
 *
 * What the law says (articles of Law 109/2025/QH15):
 *   - Deposit interest and government bond interest are exempt (Điều 4 khoản 6).
 *   - Income from capital investment, dividends included, is taxed at 5% of each payment (Điều 3 khoản 3,
 *     Điều 12). Corporate bond interest is read as capital investment income, "other forms" (Điều 3 khoản 3 c).
 *   - Securities transfers are taxed at 0.1% of the sale price, per transfer (Điều 13 khoản 2).
 *   - Transfers of open-ended fund certificates held 2 years or more are exempt (Điều 5 khoản 4).
 *   - Gold bar transfers: 0.1% of the sale price (Điều 3 khoản 10 đ, Điều 19 khoản 2); the Government sets
 *     when collection starts. Counted here, the cautious side.
 *
 * Two ways to hold a class:
 *   direct - shares and bonds bought yourself: 5% of dividends (the VNCMA dividend yield D/P) or of bond
 *            interest every year, and 0.1% when sold.
 *   funds  - through open-ended funds: no tax on the sale after 2 years, 0.1% before. Funds are assumed to
 *            accumulate rather than pay out (a payout would be taxed at 5%, halved by Điều 5 khoản 5).
 * Deposits, government bonds and US dollars carry no tax. The one-off tax on the sale is spread over the
 * horizon: (1 - s)^(1 / years).
 */

export const DIVIDEND_TAX = 5; // percent of each dividend or interest payment (Điều 12)
export const SALE_TAX = 0.1; // percent of the sale price (Điều 13, Điều 19)
export const FUND_EXEMPT_YEARS = 2; // fund certificates held this long are exempt on sale (Điều 5 khoản 4)
export const LAW = "109/2025/QH15";

export type Holding = "direct" | "funds";

/** Per class: tax on income a year (pp of the class return) and on the sale (percent of value), when held directly. */
export type ClassTax = { income: number; sale: number; fundExempt: boolean };
export type TaxTable = Record<string, ClassTax>;

type VncmaClass = { id: string; expected_return: string; formula: string };

/** Dividend yield (percent) read from the approved VNCMA formula ("D/P 2.34"); several indices are averaged. */
export function dividendYield(formula: string): number | null {
  const found = [...formula.matchAll(/D\/P\s+(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
  return found.length ? found.reduce((s, v) => s + v, 0) / found.length : null;
}

/** The tax table for the VNCMA classes. A share class with no dividend yield in its formula raises. */
export function taxTable(classes: VncmaClass[]): TaxTable {
  const out: TaxTable = {};
  for (const c of classes) {
    switch (c.id) {
      case "eq_large":
      case "eq_midsmall": {
        const dp = dividendYield(c.formula);
        if (dp === null) throw new Error(`VNCMA class ${c.id} has no dividend yield (D/P) in its formula`);
        out[c.id] = { income: (DIVIDEND_TAX / 100) * dp, sale: SALE_TAX, fundExempt: true };
        break;
      }
      case "corp_bond":
        out[c.id] = { income: (DIVIDEND_TAX / 100) * Math.max(0, Number(c.expected_return)), sale: SALE_TAX, fundExempt: true };
        break;
      case "gold":
        out[c.id] = { income: 0, sale: SALE_TAX, fundExempt: false };
        break;
      default: // cash_vnd, gov_bond (Điều 4 khoản 6), usd and anything not held in model portfolios
        out[c.id] = { income: 0, sale: 0, fundExempt: false };
    }
  }
  return out;
}

/** Tax on income a year (pp) and the one-off tax on the sale (percent) of a portfolio. */
export function portfolioTax(
  weights: { asset_class: string; percent: number }[],
  table: TaxTable,
  holding: Holding,
  years: number,
): { income: number; sale: number } {
  let income = 0;
  let sale = 0;
  for (const w of weights) {
    const t = table[w.asset_class];
    if (!t) continue;
    const share = w.percent / 100;
    const viaFund = holding === "funds" && t.fundExempt;
    income += share * (viaFund ? 0 : t.income);
    sale += share * (viaFund && years >= FUND_EXEMPT_YEARS ? 0 : t.sale);
  }
  return { income, sale };
}

/** The tax as one yearly drag (pp): income tax plus the sale tax spread over the horizon. */
export function yearlyTax(tax: { income: number; sale: number }, years: number): number {
  const spread = years > 0 ? (1 - Math.pow(1 - tax.sale / 100, 1 / years)) * 100 : tax.sale;
  return tax.income + spread;
}
