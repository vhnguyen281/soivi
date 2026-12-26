"use client";

import { useMemo, useState } from "react";

import { FeeChoice } from "@/components/FeeChoice";
import { DEFAULT_CUSTOM_FEE, holdingOf, netOfFee, routeFee, type ClassFees, type FeeRoute } from "@/lib/fees";
import { longestFit, minYears } from "@/lib/horizon";
import { portfolioTax, yearlyTax, type TaxTable } from "@/lib/tax";

import { vnd, vndShort, type Lang } from "@/lib/format";
import {
  MAX_REQUIRED_RETURN,
  nominalGoal,
  plan,
  requiredReturn,
  TARGET_PROBABILITY,
  type BandPoint,
  type GoalInput,
  type PortfolioInput,
  type PortfolioResult,
  type RequiredReturn,
} from "@/lib/goals";

const TEXT = {
  vi: {
    title: "Bạn có bao nhiêu khả năng đạt mục tiêu?",
    goal: "Số tiền mục tiêu",
    today: "Theo giá hôm nay (tự cộng lạm phát)",
    years: "Sau bao nhiêu năm",
    savings: "Số tiền đang có",
    monthly: "Góp thêm mỗi tháng",
    growth: "Tăng số góp mỗi năm (%)",
    run: "Tính khả năng",
    busy: "Đang tính…",
    goalAt: (v: string, y: number) => `Mục tiêu tính theo tiền của năm thứ ${y}: ${v}`,
    chance: "Khả năng đạt mục tiêu",
    portfolio: "Danh mục mẫu",
    base: "Cơ sở",
    adverse: "Xấu",
    favourable: "Tốt",
    median: "Giá trị giữa",
    p10: "Trường hợp xấu (10%)",
    p90: "Trường hợp tốt (90%)",
    required: (r: string) => `Để đạt mục tiêu với kế hoạch này, cần lợi nhuận đều đặn khoảng ${r} mỗi năm.`,
    requiredMet: "Chỉ riêng số tiền đang có và số góp thêm đã đủ mục tiêu, không cần lợi nhuận.",
    requiredFar: `Kế hoạch này cần lợi nhuận trên ${MAX_REQUIRED_RETURN}% mỗi năm: hãy tăng số góp, kéo dài thời gian hoặc giảm mục tiêu.`,
    requiredHint: "Danh mục có lợi nhuận kỳ vọng thấp hơn mức này khó đạt mục tiêu nếu không góp thêm; cao hơn thì vẫn có thể trượt vì thị trường biến động.",
    bandTitle: "Diễn biến theo từng năm",
    bandOf: "Danh mục",
    bandNote: "Vùng tô là 80% kết quả ở giữa (từ trường hợp xấu 10% đến trường hợp tốt 90%), đường đậm là giá trị giữa. Số tiền tính theo tiền của từng năm.",
    year: (y: number) => `Năm ${y}`,
    yearCol: "Năm",
    goalLine: "Mục tiêu",
    showTable: "Xem bảng số liệu",
    needed: `Cần góp/tháng để có ${Math.round(TARGET_PROBABILITY * 100)}% khả năng`,
    none: "đã đủ",
    picked: "gợi ý cho bạn",
    tooShort: (n: number) => `cần giữ ≥ ${n} năm`,
    fit: (y: number, name: string) =>
      `Với ${y} năm, danh mục rủi ro nhất nên dùng là ${name}. Danh mục được đánh dấu cần giữ lâu hơn để khả năng còn ít tiền hơn số đã bỏ vào không quá 5% (sau chi phí và thuế bạn chọn).`,
    fitNone: (y: number) =>
      `Với ${y} năm, kể cả danh mục thận trọng nhất cũng chưa đủ thời gian: tiền cần dùng trong ${y} năm nên để ở tiền gửi.`,
    expectedNet: "Lợi nhuận kỳ vọng/năm, sau chi phí và thuế",
    note: "Kết quả mô phỏng 4.000 kịch bản thị trường cho mỗi danh mục, dựa trên giả định VNCMA, sau chi phí đầu tư bạn chọn và thuế thu nhập cá nhân nếu bạn chọn tính thuế. Mọi tính toán chạy trên máy của bạn; SoiVí không lưu các con số bạn nhập.",
  },
  en: {
    title: "How likely are you to reach your goal?",
    goal: "Goal amount",
    today: "In today's money (inflation added)",
    years: "In how many years",
    savings: "Savings today",
    monthly: "Added each month",
    growth: "Raise the monthly amount each year (%)",
    run: "Calculate",
    busy: "Calculating…",
    goalAt: (v: string, y: number) => `Goal in year-${y} money: ${v}`,
    chance: "Chance of reaching the goal",
    portfolio: "Model portfolio",
    base: "Base",
    adverse: "Adverse",
    favourable: "Favourable",
    median: "Middle outcome",
    p10: "Bad case (10%)",
    p90: "Good case (90%)",
    required: (r: string) => `To reach the goal with this plan you need a steady return of about ${r} a year.`,
    requiredMet: "Your savings and contributions alone reach the goal; no return is needed.",
    requiredFar: `This plan needs more than ${MAX_REQUIRED_RETURN}% a year: add more each month, allow more time or lower the goal.`,
    requiredHint: "A portfolio expected to return less than this is unlikely to get there without adding more; one expected to return more can still fall short in a bad market.",
    bandTitle: "Year by year",
    bandOf: "Portfolio",
    bandNote: "The shaded area is the middle 80% of outcomes (from the 10% bad case to the 90% good case); the bold line is the middle outcome. Amounts are in money of each year.",
    year: (y: number) => `Year ${y}`,
    yearCol: "Year",
    goalLine: "Goal",
    showTable: "Show the figures",
    needed: `Monthly amount for a ${Math.round(TARGET_PROBABILITY * 100)}% chance`,
    none: "already met",
    picked: "suggested for you",
    tooShort: (n: number) => `hold ≥ ${n} years`,
    fit: (y: number, name: string) =>
      `Over ${y} ${y === 1 ? "year" : "years"}, the riskiest portfolio to use is ${name}. The marked ones need longer to keep the chance of ending with less money than was put in at 5% or under (after the costs and tax you chose).`,
    fitNone: (y: number) =>
      `Over ${y} ${y === 1 ? "year" : "years"}, even the most cautious portfolio needs longer: money needed within ${y} ${y === 1 ? "year" : "years"} belongs in deposits.`,
    expectedNet: "Expected return a year, after costs and tax",
    note: "4,000 simulated market paths per portfolio on the VNCMA assumptions, after the investment costs you chose and, if you ticked it, personal income tax. Everything runs on your device; SoiVí stores nothing you type.",
  },
};

function digits(text: string, max = 15): string {
  return text.replace(/\D/g, "").slice(0, max);
}

function percent(x: number, lang: Lang, digits = 0): string {
  return new Intl.NumberFormat(lang === "vi" ? "vi-VN" : "en-US", {
    style: "percent",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(x);
}

function MoneyField({ label, value, onChange, lang }: { label: string; value: string; onChange: (v: string) => void; lang: Lang }) {
  return (
    <label className="sv-field">
      {label}
      <input
        inputMode="numeric"
        value={Number(value || 0).toLocaleString(lang === "vi" ? "vi-VN" : "en-US")}
        onChange={(e) => onChange(digits(e.target.value))}
      />
    </label>
  );
}

export type PlannerPortfolio = PortfolioInput & { weights: { asset_class: string; percent: number }[] };

export function GoalPlanner({
  lang,
  portfolios: gross,
  inflation,
  fees,
  taxes,
}: {
  lang: Lang;
  portfolios: PlannerPortfolio[];
  inflation: number;
  fees: ClassFees | null;
  taxes: TaxTable | null;
}) {
  const x = TEXT[lang];
  const [route, setRoute] = useState<FeeRoute>(fees && (fees.bond !== null || fees.equity !== null) ? "funds" : "custom");
  const [custom, setCustom] = useState(DEFAULT_CUSTOM_FEE);
  const [taxOn, setTaxOn] = useState(taxes !== null);
  const [goal, setGoal] = useState("1000000000");
  const [years, setYears] = useState("10");
  const horizon = Math.min(40, Math.max(1, Number(years || 1)));
  // Each portfolio net of its own yearly cost and tax; everything below (chances, table, band) uses these.
  const portfolios = useMemo(
    () =>
      gross.map((p) =>
        netOfFee(
          p,
          routeFee(route, p.weights, fees, custom),
          taxOn && taxes ? yearlyTax(portfolioTax(p.weights, taxes, holdingOf(route), horizon), horizon) : 0,
        ),
      ),
    [gross, route, fees, custom, taxOn, taxes, horizon],
  );
  const [savings, setSavings] = useState("100000000");
  const [monthly, setMonthly] = useState("5000000");
  const [growth, setGrowth] = useState("0");
  const [today, setToday] = useState(true);
  const [results, setResults] = useState<PortfolioResult[] | null>(null);
  const [input, setInput] = useState<GoalInput | null>(null);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<string | null>(null); // ?p= from the risk questionnaire
  const [shown, setShown] = useState<string | null>(null); // portfolio whose yearly band is drawn
  const [needed, setNeeded] = useState<RequiredReturn | null>(null);
  const [used, setUsed] = useState<PortfolioInput[]>([]); // the net portfolios of the last run, for the table

  function run(event: React.FormEvent) {
    event.preventDefault();
    const next: GoalInput = {
      goal: Number(goal || 0),
      years: Math.min(40, Math.max(1, Number(years || 1))),
      savings: Number(savings || 0),
      monthly: Number(monthly || 0),
      contributionGrowth: Math.min(20, Math.max(0, Number(growth || 0))),
      inTodaysMoney: today,
      inflation,
    };
    const fromQuiz = new URLSearchParams(window.location.search).get("p");
    setPicked(fromQuiz);
    // Band: the suggested portfolio, else the middle one (Cân bằng).
    setShown((s) => s ?? (portfolios.some((p) => p.id === fromQuiz) ? fromQuiz : (portfolios[Math.floor(portfolios.length / 2)]?.id ?? null)));
    setBusy(true);
    // Let the button show "busy" before the simulation (up to about a second) blocks the page.
    setTimeout(() => {
      setInput(next);
      setResults(plan(next, portfolios));
      setUsed(portfolios);
      setNeeded(requiredReturn(next));
      setBusy(false);
    }, 20);
  }

  return (
    <section aria-labelledby="goal-title" className="sv-panel space-y-6">
      <form onSubmit={run} className="grid gap-4 md:grid-cols-3">
        <h2 id="goal-title" className="t-h3 md:col-span-3">
          {x.title}
        </h2>
        <MoneyField label={x.goal} value={goal} onChange={setGoal} lang={lang} />
        <label className="sv-field">
          {x.years}
          <input inputMode="numeric" value={years} onChange={(e) => setYears(digits(e.target.value, 2))} />
        </label>
        <label className="flex items-center gap-2 self-end t-small">
          <input type="checkbox" checked={today} onChange={(e) => setToday(e.target.checked)} />
          {x.today}
        </label>
        <MoneyField label={x.savings} value={savings} onChange={setSavings} lang={lang} />
        <MoneyField label={x.monthly} value={monthly} onChange={setMonthly} lang={lang} />
        <label className="sv-field">
          {x.growth}
          <input inputMode="numeric" value={growth} onChange={(e) => setGrowth(digits(e.target.value, 2))} />
        </label>
        <FeeChoice lang={lang} fees={fees} route={route} onRoute={setRoute} custom={custom} onCustom={setCustom} taxOn={taxOn} onTax={setTaxOn} />
        <button type="submit" disabled={busy} className="sv-btn sv-btn--primary md:col-span-3">
          {busy ? x.busy : x.run}
        </button>
      </form>

      {results && input ? (
        <div className="space-y-4" aria-live="polite">
          <p className="t-small text-muted">{x.goalAt(vnd(Math.round(nominalGoal(input)), lang), input.years)}</p>
          {needed ? (
            <div className="sv-note block space-y-1">
              <p className="font-semibold">
                {needed.status === "ok"
                  ? x.required(percent(needed.rate / 100, lang, 1))
                  : needed.status === "met"
                    ? x.requiredMet
                    : x.requiredFar}
              </p>
              {needed.status === "ok" ? <p className="t-small text-muted">{x.requiredHint}</p> : null}
            </div>
          ) : null}
          <h3 className="t-h3">{x.chance}</h3>
          {(() => {
            const fit = longestFit(used, input.years);
            const ok = minYears(used[0].expectedReturn, used[0].volatility) <= input.years;
            return <p className="t-small text-muted">{ok ? x.fit(input.years, used[fit - 1].name) : x.fitNone(input.years)}</p>;
          })()}
          <ul className="space-y-3">
            {results.map((r, i) => (
              <li key={r.id} className="grid grid-cols-[10rem_1fr_3.5rem] items-center gap-3 max-sm:grid-cols-[1fr_3.5rem]">
                <span className="t-small font-semibold max-sm:col-span-2">
                  {r.name}
                  {r.id === picked ? <span className="sv-badge sv-badge--jade ml-2">{x.picked}</span> : null}
                  {(() => {
                    const n = minYears(used[i].expectedReturn, used[i].volatility);
                    return n > input.years ? <span className="sv-badge sv-badge--warn ml-2">{x.tooShort(Number.isFinite(n) ? n : 40)}</span> : null;
                  })()}
                </span>
                <span className="goal-track" aria-hidden="true">
                  <span className="goal-fill" style={{ width: `${Math.round(r.base.probability * 100)}%` }} />
                </span>
                <span className="text-right font-semibold tabular-nums">{percent(r.base.probability, lang)}</span>
              </li>
            ))}
          </ul>
          <div className="sv-table-wrap" role="region" aria-label={x.chance} tabIndex={0}>
            <table className="sv-table min-w-[64rem]">
              <thead>
                <tr>
                  <th scope="col">{x.portfolio}</th>
                  <th scope="col" className="text-right">{x.expectedNet}</th>
                  <th scope="col" className="text-right">{x.adverse}</th>
                  <th scope="col" className="text-right">{x.base}</th>
                  <th scope="col" className="text-right">{x.favourable}</th>
                  <th scope="col" className="text-right">{x.median}</th>
                  <th scope="col" className="text-right">{x.p10}</th>
                  <th scope="col" className="text-right">{x.p90}</th>
                  <th scope="col" className="text-right">{x.needed}</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r, i) => (
                  <tr key={r.id}>
                    <th scope="row">
                      {r.name}
                      {r.id === picked ? <span className="sv-badge sv-badge--jade ml-2">{x.picked}</span> : null}
                    </th>
                    <td
                      className={`text-right tabular-nums ${needed?.status === "ok" && used[i].expectedReturn < needed.rate ? "text-muted" : ""}`}
                    >
                      {percent(used[i].expectedReturn / 100, lang, 1)}
                    </td>
                    <td className="text-right tabular-nums">{percent(r.adverse.probability, lang)}</td>
                    <td className="text-right font-semibold tabular-nums">{percent(r.base.probability, lang)}</td>
                    <td className="text-right tabular-nums">{percent(r.favourable.probability, lang)}</td>
                    <td className="text-right tabular-nums">{vnd(Math.round(r.base.median), lang)}</td>
                    <td className="text-right tabular-nums">{vnd(Math.round(r.base.p10), lang)}</td>
                    <td className="text-right tabular-nums">{vnd(Math.round(r.base.p90), lang)}</td>
                    <td className="text-right tabular-nums">
                      {r.base.monthlyFor80 <= 0 ? x.none : vnd(Math.ceil(r.base.monthlyFor80 / 100_000) * 100_000, lang)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {(() => {
            const r = results.find((p) => p.id === shown) ?? results[0];
            return (
              <section aria-labelledby="goal-band" className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <h3 id="goal-band" className="t-h3">
                    {x.bandTitle}
                  </h3>
                  <label className="sv-field min-w-56">
                    {x.bandOf}
                    <select value={r.id} onChange={(e) => setShown(e.target.value)}>
                      {results.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <GoalBand band={r.band} goal={nominalGoal(input)} lang={lang} x={x} />
                <p className="t-small text-muted">{x.bandNote}</p>
                <details>
                  <summary className="t-small cursor-pointer">{x.showTable}</summary>
                  <div className="sv-table-wrap mt-2" role="region" aria-label={`${x.bandTitle}: ${r.name}`} tabIndex={0}>
                    <table className="sv-table">
                      <thead>
                        <tr>
                          <th scope="col">{x.yearCol}</th>
                          <th scope="col" className="text-right">{x.p10}</th>
                          <th scope="col" className="text-right">{x.median}</th>
                          <th scope="col" className="text-right">{x.p90}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {r.band.slice(1).map((b) => (
                          <tr key={b.year}>
                            <th scope="row">{b.year}</th>
                            <td className="text-right tabular-nums">{vnd(Math.round(b.p10), lang)}</td>
                            <td className="text-right tabular-nums">{vnd(Math.round(b.p50), lang)}</td>
                            <td className="text-right tabular-nums">{vnd(Math.round(b.p90), lang)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </section>
            );
          })()}
          <p className="t-small text-muted">{x.note}</p>
        </div>
      ) : null}
    </section>
  );
}

/** 1, 2 or 5 times a power of ten, at least `raw`. */
function niceStep(raw: number): number {
  const p = Math.pow(10, Math.floor(Math.log10(raw || 1)));
  return [1, 2, 5, 10].map((m) => m * p).find((v) => v >= raw) ?? 10 * p;
}

/** P10–P90 band with the median line and the goal line, one portfolio, year 0 to the goal year. */
function GoalBand({ band, goal, lang, x }: { band: BandPoint[]; goal: number; lang: Lang; x: (typeof TEXT)["vi"] }) {
  const W = 720;
  const H = 300;
  const pad = { l: 76, r: 16, t: 16, b: 30 };
  const years = band.length - 1;
  const top = Math.max(goal, ...band.map((b) => b.p90)) * 1.05;
  const step = niceStep(top / 4);
  const max = Math.ceil(top / step) * step;
  const px = (y: number) => pad.l + (y / Math.max(1, years)) * (W - pad.l - pad.r);
  const py = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const line = (k: "p10" | "p50" | "p90") => band.map((b, i) => `${i ? "L" : "M"}${px(b.year)},${py(b[k])}`).join("");
  const area = `${line("p90")}${[...band].reverse().map((b) => `L${px(b.year)},${py(b.p10)}`).join("")}Z`;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, k) => k * step);
  const end = band[years];
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      role="img"
      aria-label={`${x.bandTitle}: ${x.year(years)}, ${x.median} ${vnd(Math.round(end.p50), lang)}, ${x.p10} ${vnd(Math.round(end.p10), lang)}, ${x.p90} ${vnd(Math.round(end.p90), lang)}`}
    >
      {ticks.map((v) => (
        <g key={v}>
          <line x1={pad.l} x2={W - pad.r} y1={py(v)} y2={py(v)} stroke="var(--line)" />
          <text x={pad.l - 8} y={py(v) + 4} textAnchor="end" fontSize="11" fill="var(--ink-muted)">
            {vndShort(Math.round(v), lang)}
          </text>
        </g>
      ))}
      {band
        .filter((b) => b.year % Math.max(1, Math.round(years / 6)) === 0 || b.year === years)
        .map((b) => (
          <text key={b.year} x={px(b.year)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--ink-muted)">
            {b.year}
          </text>
        ))}
      <path d={area} fill="color-mix(in srgb, var(--series-1) 22%, transparent)" />
      <path d={line("p50")} fill="none" stroke="var(--series-1)" strokeWidth={2.5} />
      <line x1={pad.l} x2={W - pad.r} y1={py(goal)} y2={py(goal)} stroke="var(--series-2)" strokeWidth={2} strokeDasharray="6 4" />
      <text x={W - pad.r} y={py(goal) - 6} textAnchor="end" fontSize="12" fontWeight={600} fill="var(--ink)">
        {x.goalLine} {vndShort(Math.round(goal), lang)}
      </text>
    </svg>
  );
}
