"use client";

import { useMemo, useState } from "react";

import { GROUPS, modelGroups, type Group, type ModelWeights } from "@/lib/checkup";
import { dcaPlan, MAX_MONTHS, ON_TARGET } from "@/lib/dca";
import { vnd, type Lang } from "@/lib/format";

/**
 * Gradual rebalancing with new money (on the portfolio check-up): how to split what is added each month, and
 * how to move a deposit surplus into the model over a few months instead of all at once. Runs in the browser.
 */

const SPREADS = [0, 6, 12, 24];

const TEXT = {
  vi: {
    title: "Góp dần về danh mục mẫu",
    intro: "Thay vì bán bớt, dùng tiền góp thêm mỗi tháng để bù vào nhóm đang thiếu so với danh mục mẫu.",
    monthly: "Góp thêm mỗi tháng (đồng)",
    spread: "Chuyển phần tiền gửi dư",
    spreadOpt: (n: number) => (n === 0 ? "Không chuyển, chỉ dùng tiền góp mới" : `Chia đều trong ${n} tháng`),
    surplus: (v: string) => `Tiền gửi đang cao hơn tỷ trọng mẫu khoảng ${v}.`,
    move: (v: string, n: number) => `Mỗi tháng chuyển khoảng ${v} từ tiền gửi sang các nhóm khác, trong ${n} tháng.`,
    group: "Nhóm",
    first: "Tháng đầu",
    out: "rút ra",
    zero: "không",
    total: "Cộng (bằng số góp mới)",
    done0: `Danh mục đã nằm trong khoảng ${ON_TARGET} điểm % so với mẫu ở mọi nhóm; tiền góp mới cứ chia theo tỷ trọng mẫu.`,
    done: (n: number) => `Theo kế hoạch này, sau khoảng ${n} tháng mọi nhóm lệch không quá ${ON_TARGET} điểm % so với mẫu.`,
    never: `Chỉ với tiền góp mới, ${MAX_MONTHS / 12} năm vẫn chưa đưa được mọi nhóm về trong ${ON_TARGET} điểm %. Có thể chuyển dần tiền gửi dư, góp nhiều hơn, hoặc cân nhắc bán bớt phần đang quá cao.`,
    note: "Giả định giá đứng yên, nên đây là kế hoạch cho vài tháng tới, cần tính lại mỗi quý. Chia nhỏ thời điểm mua không làm lợi nhuận kỳ vọng cao hơn; nó giảm rủi ro dồn hết tiền ngay trước một đợt giảm, đổi lại tiền nằm ở tiền gửi lâu hơn. Đây là công cụ học tập, không phải lời khuyên mua bán cụ thể.",
  },
  en: {
    title: "Feed new money towards the model",
    intro: "Instead of selling, use what you add each month to top up the groups that are short of the model portfolio.",
    monthly: "Added each month (VND)",
    spread: "Move the surplus of deposits",
    spreadOpt: (n: number) => (n === 0 ? "Don't move it, use new money only" : `Evenly over ${n} months`),
    surplus: (v: string) => `Deposits are about ${v} above the model's weight.`,
    move: (v: string, n: number) => `Each month, move about ${v} from deposits into the other groups, for ${n} months.`,
    group: "Group",
    first: "First month",
    out: "taken out",
    zero: "none",
    total: "Total (equals the new money)",
    done0: `Every group is already within ${ON_TARGET} percentage points of the model; split new money by the model's weights.`,
    done: (n: number) => `On this plan, after about ${n} ${n === 1 ? "month" : "months"} every group is within ${ON_TARGET} percentage points of the model.`,
    never: `With new money alone, ${MAX_MONTHS / 12} years are not enough to bring every group within ${ON_TARGET} percentage points. You could move the deposit surplus gradually, add more, or consider selling some of what is too high.`,
    note: "Prices are held still, so this is a plan for the next few months, to redo every quarter. Spreading purchases out does not raise the expected return; it lowers the risk of putting everything in just before a fall, at the cost of holding deposits longer. A learning tool, not advice to buy or sell anything.",
  },
};

const round = (v: number) => Math.round(v / 100_000) * 100_000;
const digits = (text: string) => text.replace(/\D/g, "").slice(0, 13);

export function GradualPlan({
  lang,
  groups,
  liquid,
  model,
  names,
}: {
  lang: Lang;
  groups: Record<Group, number>; // percent of the liquid portfolio
  liquid: number; // VND
  model: ModelWeights;
  names: Record<Group, string>;
}) {
  const x = TEXT[lang];
  const nf = (v: string) => (v ? Number(v).toLocaleString(lang === "vi" ? "vi-VN" : "en-US") : "");
  const holdings = useMemo(() => Object.fromEntries(GROUPS.map((g) => [g, (groups[g] * liquid) / 100])), [groups, liquid]);
  const target = useMemo(() => modelGroups(model), [model]);
  const [monthly, setMonthly] = useState("10000000");
  const hasSurplus = holdings.cash > (target.cash / 100) * liquid * 1.05;
  const [spread, setSpread] = useState(hasSurplus ? 12 : 0);
  const plan = useMemo(() => dcaPlan(holdings, target, Number(monthly || 0), spread), [holdings, target, monthly, spread]);
  const shown = GROUPS.filter((g) => target[g] > 0 || Math.abs(plan.first[g] ?? 0) >= 50_000);
  const money = (v: number) => vnd(round(v), lang);

  return (
    <section aria-labelledby="dca-title" className="space-y-3">
      <h3 id="dca-title" className="t-h3">
        {x.title}
      </h3>
      <p className="t-small text-muted">{x.intro}</p>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="sv-field">
          {x.monthly}
          <input inputMode="numeric" value={nf(monthly)} onChange={(e) => setMonthly(digits(e.target.value))} />
        </label>
        <label className="sv-field">
          {x.spread}
          <select value={spread} onChange={(e) => setSpread(Number(e.target.value))}>
            {SPREADS.map((n) => (
              <option key={n} value={n}>
                {x.spreadOpt(n)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {plan.surplus >= 1_000_000 ? (
        <p className="t-small">
          {x.surplus(money(plan.surplus))} {spread > 0 ? x.move(money(plan.move), spread) : null}
        </p>
      ) : null}
      {plan.months === 0 ? null : (
        <div className="sv-table-wrap">
          <table className="sv-table">
            <thead>
              <tr>
                <th scope="col">{x.group}</th>
                <th scope="col" className="sv-num">{x.first}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((g) => {
                const v = plan.first[g] ?? 0;
                return (
                  <tr key={g}>
                    <th scope="row">{names[g]}</th>
                    <td className="sv-num">{Math.abs(v) < 50_000 ? x.zero : v < 0 ? `${money(-v)} (${x.out})` : money(v)}</td>
                  </tr>
                );
              })}
              <tr>
                <th scope="row">{x.total}</th>
                <td className="sv-num font-semibold">{money(Number(monthly || 0))}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
      <p className="sv-note block t-small">{plan.months === 0 ? x.done0 : plan.months === null ? x.never : x.done(plan.months)}</p>
      <p className="t-small text-muted">{x.note}</p>
    </section>
  );
}
