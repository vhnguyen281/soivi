"use client";

import { useMemo, useState } from "react";

import type { Checkup } from "@/lib/checkup";
import type { ClassFees } from "@/lib/fees";
import { type Lang } from "@/lib/format";
import { properties, THRESHOLDS, type ModelStats, type Property, type PropertyId, type Status } from "@/lib/properties";
import type { Holding, TaxTable } from "@/lib/tax";

/** Four properties of the portfolio on the check-up: diversification, liquidity, cost, fit with the horizon. */

const T = THRESHOLDS;
const TEXT = {
  vi: {
    title: "Bốn tính chất của danh mục",
    hint: "Một danh mục tốt cần đủ đa dạng, rút được tiền khi cần, chi phí không ăn quá nhiều lợi nhuận, và hợp với lúc bạn cần dùng tiền.",
    years: "Khi nào cần dùng phần lớn số tiền này (năm nữa)",
    holding: "Cổ phiếu, trái phiếu đang giữ",
    funds: "Qua quỹ mở",
    direct: "Tự mua trực tiếp",
    status: { ok: "Đạt", watch: "Cần chú ý", act: "Cần xử lý" } satisfies Record<Status, string>,
    na: "Chưa tính được",
    name: { diversity: "Đa dạng", liquidity: "Thanh khoản", cost: "Chi phí và thuế", horizon: "Hợp thời gian" } satisfies Record<PropertyId, string>,
    rule: {
      diversity: `Đạt khi tương đương từ ${T.diversity.ok} nhóm bằng nhau trở lên và không khoản nào quá tập trung`,
      liquidity: `Đạt khi từ ${T.liquidity.ok}% tổng tài sản bán được trong vài ngày (mọi thứ trừ bất động sản)`,
      cost: `Đạt khi phí và thuế lấy đi dưới ${T.cost.ok}% lợi nhuận kỳ vọng`,
      horizon: `Đạt khi tỷ trọng cổ phiếu không cao hơn quá ${T.horizon.ok} điểm % so với danh mục mẫu hợp thời gian`,
    } satisfies Record<PropertyId, string>,
    shown: (p: Property, n: (v: number, d?: number) => string): string =>
      p.id === "diversity"
        ? `${n(p.effective, 1)} nhóm`
        : p.id === "liquidity"
          ? `${n(p.liquidShare, 0)}%`
          : p.id === "cost"
            ? `${n(p.fee + p.tax, 2)}%/năm`
            : `${n(p.equity, 0)}% cổ phiếu`,
    detail: (p: Property, n: (v: number, d?: number) => string): string =>
      p.id === "diversity"
        ? p.concentrated
          ? `Có ${p.concentrated} điểm tập trung vượt ngưỡng ở phần trên.`
          : "Không nhóm hay khoản nào vượt ngưỡng tập trung."
        : p.id === "liquidity"
          ? p.liquidShare >= 99.5
            ? "Không có bất động sản. Tiền gửi có kỳ hạn rút trước hạn thường mất phần lớn tiền lãi."
            : `${n(100 - p.liquidShare, 0)}% còn lại là bất động sản, cần nhiều tháng để bán.`
          : p.id === "cost"
            ? p.expected > 0
              ? `Phí ${n(p.fee, 2)}% và ${p.tax < 0.005 ? "gần như không mất thuế" : `thuế khoảng ${n(p.tax, 2)}%`} mỗi năm, trên lợi nhuận kỳ vọng ${n(p.expected, 1)}%: lấy đi ${n(p.share, 0)}%.`
              : "Chưa có lợi nhuận kỳ vọng cho cơ cấu này."
            : `Với ${p.years} năm, danh mục mẫu rủi ro nhất nên dùng là ${p.fitName}, có ${n(p.fitEquity, 0)}% cổ phiếu.`,
    note: "Ngưỡng do SoiVí đặt và công bố, giống nhau cho mọi người. Phí lấy trung vị của các quỹ mở có công bố phí; thuế theo Luật 109/2025/QH15; tự mua thì chưa tính phí môi giới. Đây là công cụ học tập, không phải lời khuyên đầu tư.",
  },
  en: {
    title: "Four properties of the portfolio",
    hint: "A good portfolio is spread out, can be turned into cash when needed, does not lose too much of its return to costs, and fits when you need the money.",
    years: "When you will need most of this money (years from now)",
    holding: "Shares and bonds are held",
    funds: "Through open-ended funds",
    direct: "Bought directly",
    status: { ok: "On track", watch: "Watch", act: "Act" } satisfies Record<Status, string>,
    na: "Cannot tell yet",
    name: { diversity: "Diversification", liquidity: "Liquidity", cost: "Costs and tax", horizon: "Fit with the horizon" } satisfies Record<PropertyId, string>,
    rule: {
      diversity: `On track at ${T.diversity.ok} or more equal groups' worth, with nothing too concentrated`,
      liquidity: `On track when ${T.liquidity.ok}% or more of everything can be sold within days (all but property)`,
      cost: `On track when costs and tax take under ${T.cost.ok}% of the expected return`,
      horizon: `On track when the equity share is no more than ${T.horizon.ok} points above the model that fits the horizon`,
    } satisfies Record<PropertyId, string>,
    shown: (p: Property, n: (v: number, d?: number) => string): string =>
      p.id === "diversity"
        ? `${n(p.effective, 1)} groups`
        : p.id === "liquidity"
          ? `${n(p.liquidShare, 0)}%`
          : p.id === "cost"
            ? `${n(p.fee + p.tax, 2)}% a year`
            : `${n(p.equity, 0)}% shares`,
    detail: (p: Property, n: (v: number, d?: number) => string): string =>
      p.id === "diversity"
        ? p.concentrated
          ? `${p.concentrated} concentration ${p.concentrated === 1 ? "point" : "points"} above the threshold, listed above.`
          : "No group or holding is above the concentration threshold."
        : p.id === "liquidity"
          ? p.liquidShare >= 99.5
            ? "No property. Term deposits withdrawn early usually lose most of their interest."
            : `The other ${n(100 - p.liquidShare, 0)}% is property, which takes months to sell.`
          : p.id === "cost"
            ? p.expected > 0
              ? `Costs of ${n(p.fee, 2)}% and ${p.tax < 0.005 ? "next to no tax" : `tax of about ${n(p.tax, 2)}%`} a year, on an expected return of ${n(p.expected, 1)}%: ${n(p.share, 0)}% of it.`
              : "No expected return for this mix yet."
            : `Over ${p.years} ${p.years === 1 ? "year" : "years"}, the riskiest model portfolio to use is ${p.fitName}, with ${n(p.fitEquity, 0)}% shares.`,
    note: "Thresholds are set and published by SoiVí, the same for everyone. Costs are the median of open-ended funds that list a fee; tax follows Law 109/2025/QH15; buying directly leaves out brokerage fees. A learning tool, not investment advice.",
  },
};

export function PortfolioProperties({
  lang,
  result,
  models,
  returns,
  fees,
  taxes,
}: {
  lang: Lang;
  result: Checkup;
  models: ModelStats[];
  returns: Record<string, number>;
  fees: ClassFees | null;
  taxes: TaxTable | null;
}) {
  const x = TEXT[lang];
  const n = (v: number, d = 1) => v.toLocaleString(lang === "vi" ? "vi-VN" : "en-GB", { maximumFractionDigits: d });
  const [years, setYears] = useState(10);
  const [holding, setHolding] = useState<Holding>("funds");
  const list = useMemo(() => properties(result, { models, returns, fees, taxes, holding, years }), [result, models, returns, fees, taxes, holding, years]);
  const tone = (s: Status | null) => (s === "ok" ? "text-up" : s === "act" ? "text-down" : "text-muted");

  return (
    <section aria-labelledby="props-title" className="space-y-4">
      <div className="space-y-1">
        <h3 id="props-title" className="t-h3">
          {x.title}
        </h3>
        <p className="t-small text-muted">{x.hint}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="sv-field">
          {x.years}
          <input type="number" min={1} max={40} value={years} onChange={(e) => setYears(Math.max(1, Math.min(40, Number(e.target.value) || 1)))} />
        </label>
        <label className="sv-field">
          {x.holding}
          <select value={holding} onChange={(e) => setHolding(e.target.value as Holding)}>
            <option value="funds">{x.funds}</option>
            <option value="direct">{x.direct}</option>
          </select>
        </label>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {list.map((p) => (
          <div key={p.id} className="sv-panel space-y-1">
            <p className="t-small text-muted">{x.name[p.id]}</p>
            <p className="t-h3 tabular-nums">{x.shown(p, n)}</p>
            <p className="t-small">
              <b className={tone(p.status)}>{p.status ? x.status[p.status] : x.na}</b> · <span className="text-muted">{x.rule[p.id]}</span>
            </p>
            <p className="t-small">{x.detail(p, n)}</p>
          </div>
        ))}
      </div>
      <p className="t-small text-muted">{x.note}</p>
    </section>
  );
}
