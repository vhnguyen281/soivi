"use client";

import type { BalanceSheet, GoalPlan, Profile } from "@/lib/balanceSheet";
import { vnd, type Lang } from "@/lib/format";
import { healthCheck, RESERVE_GOOD, type HealthId, type HealthItem, type Protection, type Status } from "@/lib/health";

/** The six-group financial health check above the goal plan: status per group, a verdict and what to fix first. */

const TEXT = {
  vi: {
    title: "Khám sức khỏe tài chính",
    hint: "Sáu nhóm theo điểm chung của G20/GPFI, CGAP và chuẩn hành nghề FPSB. Cùng một mức tài sản, hai gia đình có thể cần hai lộ trình khác nhau.",
    safety: "Ưu tiên bảo đảm an toàn trước: củng cố các nhóm cần xử lý dưới đây rồi mới đầu tư thêm.",
    optimise: "Nền tảng tài chính vững: có thể tập trung vào đa dạng hóa và các mục tiêu dài hạn.",
    first: "Việc nên làm trước",
    status: { ok: "Đạt", watch: "Cần chú ý", act: "Cần xử lý" } satisfies Record<Status, string>,
    name: {
      reserve: "Quỹ dự phòng",
      debt: "Trả nợ trên thu nhập (DSTI)",
      protection: "Bảo vệ người trụ cột",
      cashflow: "Dòng tiền dư mỗi tháng",
      liquidity: "Cân bằng thanh khoản",
      goals: "Tiến độ mục tiêu",
    } satisfies Record<HealthId, string>,
    rule: {
      reserve: "Tiền gửi đủ chi tiêu và trả nợ ít nhất 3 tháng, tốt nhất 6 tháng.",
      debt: "Nên dưới 40% thu nhập.",
      protection: "Khi có người phụ thuộc, người có thu nhập chính cần được bảo vệ.",
      cashflow: "Nên để dành từ 20% thu nhập trở lên.",
      liquidity: "Tài sản bán nhanh được nên đủ cho 6 tháng chi tiêu, trả nợ và các mục tiêu đến hạn trong 3 năm.",
      goals: "Mỗi mục tiêu cần con số, thời hạn và nguồn tiền góp.",
    } satisfies Record<HealthId, string>,
    months: (m: string) => `${m} tháng`,
    of: (a: string, b: string) => `${a} / cần ${b}`,
    cover: (life: boolean, health: boolean) => `Nhân thọ: ${life ? "có" : "chưa"} · Sức khỏe: ${health ? "có" : "chưa"}`,
    noGoals: "Chưa có mục tiêu",
    perMonth: (a: string, b: string) => `Dư ${a} / cần ${b} mỗi tháng`,
    debtAssets: (p: string) => `Nợ trên tài sản tài chính: ${p}`,
    fix: {
      reserve: (v: string) => `Đưa tiền gửi lên đủ ${RESERVE_GOOD} tháng chi tiêu và trả nợ: cần thêm khoảng ${v}.`,
      debt: "Trả bớt hoặc cơ cấu lại các khoản nợ lãi cao trước khi đầu tư thêm.",
      protectionAct: "Xem nhu cầu bảo hiểm nhân thọ hoặc bảo vệ thu nhập cho người có thu nhập chính.",
      protectionWatch: "Cân nhắc bảo hiểm sức khỏe cho các rủi ro y tế lớn.",
      cashflowAct: "Chi tiêu và trả nợ đang vượt thu nhập: cân đối lại dòng tiền trước tiên.",
      cashflowWatch: "Phần dư còn mỏng: trích phần để dành ngay khi nhận thu nhập, trước khi chi.",
      liquidity: (v: string) => `Thiếu khoảng ${v} tài sản dễ bán, nên có thể phải bán nhà đất lúc giá xấu khi cần tiền.`,
      goalsNone: "Đặt con số và thời hạn cho từng mục tiêu ở phần nhập liệu.",
      goalsShort: (v: string) => `Các mục tiêu cần thêm khoảng ${v} mỗi tháng so với phần dư hiện nay.`,
    },
  },
  en: {
    title: "Financial health check",
    hint: "Six groups, on the common ground of G20/GPFI, CGAP and the FPSB practice standards. Two families with the same wealth can need two different routes.",
    safety: "Build safety first: fix the groups marked below before investing more.",
    optimise: "The foundation is sound: you can focus on diversifying and on long-term goals.",
    first: "What to fix first",
    status: { ok: "On track", watch: "Watch", act: "Act" } satisfies Record<Status, string>,
    name: {
      reserve: "Emergency fund",
      debt: "Debt payments to income (DSTI)",
      protection: "Protecting the main earner",
      cashflow: "Monthly surplus",
      liquidity: "Liquidity balance",
      goals: "Goal progress",
    } satisfies Record<HealthId, string>,
    rule: {
      reserve: "Deposits covering spending and debt payments for at least 3 months, ideally 6.",
      debt: "Aim below 40% of income.",
      protection: "When someone depends on the income, the main earner needs cover.",
      cashflow: "Aim to save 20% of income or more.",
      liquidity: "Assets that sell quickly should cover 6 months of outgoings and the goals due within 3 years.",
      goals: "Each goal needs an amount, a date and the money going into it.",
    } satisfies Record<HealthId, string>,
    months: (m: string) => `${m} months`,
    of: (a: string, b: string) => `${a} / need ${b}`,
    cover: (life: boolean, health: boolean) => `Life: ${life ? "yes" : "no"} · Health: ${health ? "yes" : "no"}`,
    noGoals: "No goals yet",
    perMonth: (a: string, b: string) => `Surplus ${a} / need ${b} a month`,
    debtAssets: (p: string) => `Debt to financial assets: ${p}`,
    fix: {
      reserve: (v: string) => `Bring deposits up to ${RESERVE_GOOD} months of spending and debt payments: about ${v} more.`,
      debt: "Pay down or restructure high-interest debt before investing more.",
      protectionAct: "Look at life or income-protection cover for the main earner.",
      protectionWatch: "Consider health insurance for large medical costs.",
      cashflowAct: "Spending and debt payments are above income: fix the cash flow first.",
      cashflowWatch: "The surplus is thin: set the saving aside as soon as income arrives, before spending.",
      liquidity: (v: string) => `About ${v} short in assets that sell quickly, so property may have to be sold at a bad time.`,
      goalsNone: "Give each goal an amount and a date in the form above.",
      goalsShort: (v: string) => `The goals need about ${v} a month more than the current surplus.`,
    },
  },
};

export function HealthCheck({
  lang,
  profile,
  sheet,
  protection,
  plan,
}: {
  lang: Lang;
  profile: Profile;
  sheet: BalanceSheet;
  protection: Protection;
  plan: GoalPlan | null;
}) {
  const x = TEXT[lang];
  const h = healthCheck(profile, sheet, protection, plan);
  const loc = lang === "vi" ? "vi-VN" : "en-US";
  const money = (v: number) => vnd(Math.round(v), lang);
  const pct = (v: number) => (Number.isFinite(v) ? `${Math.round(100 * v).toLocaleString(loc)}%` : "—");
  const outgoing = profile.monthlySpending + profile.monthlyDebtPayment;
  const item = (id: HealthId) => h.items.find((i) => i.id === id)!;

  const shown = (i: HealthItem): string => {
    switch (i.id) {
      case "reserve":
        return Number.isFinite(i.value) ? x.months(i.value.toLocaleString(loc, { maximumFractionDigits: 1 })) : "—";
      case "debt":
      case "cashflow":
        return pct(i.value);
      case "protection":
        return x.cover(protection.lifeCover, protection.healthCover);
      case "liquidity":
        return x.of(money(i.value), money(i.target));
      case "goals":
        return i.target === 0 && !plan?.allocation.goals.length ? x.noGoals : x.perMonth(money(i.value), money(i.target));
    }
  };
  const fix = (id: HealthId): string => {
    const i = item(id);
    switch (id) {
      case "reserve":
        return x.fix.reserve(money(Math.max(0, RESERVE_GOOD * outgoing - i.value * outgoing)));
      case "debt":
        return x.fix.debt;
      case "protection":
        return i.status === "act" ? x.fix.protectionAct : x.fix.protectionWatch;
      case "cashflow":
        return i.status === "act" ? x.fix.cashflowAct : x.fix.cashflowWatch;
      case "liquidity":
        return x.fix.liquidity(money(i.target - i.value));
      case "goals":
        return i.target === 0 && !plan?.allocation.goals.length ? x.fix.goalsNone : x.fix.goalsShort(money(i.target - i.value));
    }
  };
  const tone = (s: Status) => (s === "ok" ? "text-up" : s === "act" ? "text-down" : "text-muted");

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h3 className="t-h3">{x.title}</h3>
        <p className="t-small text-muted">{x.hint}</p>
      </div>
      <p role="status" className="sv-note block font-semibold" style={h.verdict === "safety" ? { background: "var(--danger-soft)" } : undefined}>
        {h.verdict === "safety" ? x.safety : x.optimise}
      </p>
      <div className="grid gap-4 md:grid-cols-3">
        {h.items.map((i) => (
          <div key={i.id} className="sv-panel space-y-1">
            <p className="t-small text-muted">{x.name[i.id]}</p>
            <p className="t-h3 tabular-nums">{shown(i)}</p>
            <p className="t-small">
              <b className={tone(i.status)}>{x.status[i.status]}</b> · <span className="text-muted">{x.rule[i.id]}</span>
            </p>
            {i.id === "debt" ? <p className="t-small text-muted">{x.debtAssets(pct(sheet.ratios.debtToAssets))}</p> : null}
          </div>
        ))}
      </div>
      {h.priorities.length ? (
        <div className="space-y-2">
          <h4 className="font-semibold">{x.first}</h4>
          <ol className="list-decimal space-y-1 pl-5">
            {h.priorities.map((id) => (
              <li key={id}>
                <b>{x.name[id]}:</b> {fix(id)}
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  );
}
