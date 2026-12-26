"use client";

import type { ClassFees, FeeRoute } from "@/lib/fees";
import { MAX_FEE } from "@/lib/fees";
import type { Lang } from "@/lib/format";

/** How the visitor holds the portfolio, which sets the yearly cost the goal simulation takes off the return. */

const TEXT = {
  vi: {
    label: "Chi phí đầu tư mỗi năm",
    funds: (b: string, e: string) => `Quỹ mở: ${b} trái phiếu, ${e} cổ phiếu`,
    custom: "Tự nhập chi phí",
    none: "Không tính chi phí",
    customLabel: "Chi phí mỗi năm (% tài sản)",
    hint: (b: number, e: number, d: string) =>
      `Trung vị của ${b} quỹ trái phiếu và ${e} quỹ cổ phiếu có công bố phí (dữ liệu đến ${d}). Tiền gửi, vàng, đô la giữ trực tiếp nên không tính phí năm. Chưa gồm phí mua/bán chứng chỉ quỹ và chênh lệch mua bán vàng, nên chi phí thật có thể cao hơn.`,
    noneHint: "Bỏ qua chi phí làm kết quả đẹp hơn thực tế.",
    tax: "Tính thuế thu nhập cá nhân",
    taxHint: (funds: boolean) =>
      funds
        ? "Theo Luật 109/2025/QH15: lãi tiền gửi và trái phiếu Chính phủ miễn thuế; chứng chỉ quỹ mở giữ từ 2 năm miễn thuế khi bán (dưới 2 năm: 0,1%); vàng 0,1% khi bán."
        : "Theo Luật 109/2025/QH15, khi tự mua: 5% trên cổ tức và lãi trái phiếu doanh nghiệp, 0,1% giá bán cổ phiếu, trái phiếu và vàng; lãi tiền gửi và trái phiếu Chính phủ miễn thuế.",
  },
  en: {
    label: "Yearly investment cost",
    funds: (b: string, e: string) => `Funds: ${b} bonds, ${e} shares`,
    custom: "My own figure",
    none: "No costs",
    customLabel: "Cost a year (% of assets)",
    hint: (b: number, e: number, d: string) =>
      `Median of ${b} bond funds and ${e} equity funds that list a fee (data to ${d}). Deposits, gold and dollars are held directly, so no yearly fee. Fund subscription and redemption fees and the gold buy-sell spread are not included, so the real cost can be higher.`,
    noneHint: "Leaving costs out makes the result look better than it will be.",
    tax: "Count personal income tax",
    taxHint: (funds: boolean) =>
      funds
        ? "Under Law 109/2025/QH15: deposit and government bond interest are exempt; open-ended fund certificates held 2 years or more are exempt on sale (0.1% before); gold 0.1% on sale."
        : "Under Law 109/2025/QH15, when you buy yourself: 5% of dividends and corporate bond interest, 0.1% of the sale price of shares, bonds and gold; deposit and government bond interest are exempt.",
  },
};

export function FeeChoice({
  lang,
  fees,
  route,
  onRoute,
  custom,
  onCustom,
  taxOn,
  onTax,
}: {
  lang: Lang;
  fees: ClassFees | null;
  route: FeeRoute;
  onRoute: (r: FeeRoute) => void;
  custom: number;
  onCustom: (v: number) => void;
  taxOn: boolean;
  onTax: (v: boolean) => void;
}) {
  const x = TEXT[lang];
  const pct = (v: number | null) => (v === null ? "–" : `${v.toLocaleString(lang === "vi" ? "vi-VN" : "en-US", { maximumFractionDigits: 2 })}%`);
  const canFunds = !!fees && (fees.bond !== null || fees.equity !== null);
  return (
    <>
      <label className="sv-field md:col-span-2">
        {x.label}
        <select value={route} onChange={(e) => onRoute(e.target.value as FeeRoute)}>
          {canFunds ? <option value="funds">{x.funds(pct(fees.bond), pct(fees.equity))}</option> : null}
          <option value="custom">{x.custom}</option>
          <option value="none">{x.none}</option>
        </select>
        <span className="sv-field__hint">
          {route === "funds" && fees ? x.hint(fees.nBond, fees.nEquity, fees.asOf) : route === "none" ? x.noneHint : null}
        </span>
      </label>
      {route === "custom" ? (
        <label className="sv-field">
          {x.customLabel}
          <input
            type="number"
            min={0}
            max={MAX_FEE}
            step={0.1}
            value={custom}
            onChange={(e) => onCustom(Math.min(MAX_FEE, Math.max(0, Number(e.target.value) || 0)))}
          />
        </label>
      ) : null}
      <div className="space-y-1 md:col-span-3">
        <label className="flex items-center gap-2 t-small">
          <input type="checkbox" checked={taxOn} onChange={(e) => onTax(e.target.checked)} />
          {x.tax}
        </label>
        {taxOn ? <p className="sv-field__hint">{x.taxHint(route === "funds")}</p> : null}
      </div>
    </>
  );
}
