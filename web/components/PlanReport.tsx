"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { FeeChoice } from "@/components/FeeChoice";
import { scenarioChange, type StressScenario } from "@/lib/checkup";
import { CLASS_COLOR, CLASS_NAMES } from "@/lib/classes";
import { classLink } from "@/lib/classLinks";
import { DEFAULT_CUSTOM_FEE, holdingOf, netOfFee, routeFee, type ClassFees, type FeeRoute } from "@/lib/fees";
import { vnd, vndShort, type Lang } from "@/lib/format";
import { LEVER_GOAL, LEVER_MONTHLY, LEVER_YEARS, levers, plan, type Lever, type PortfolioInput } from "@/lib/goals";
import { longestFit, minYears } from "@/lib/horizon";
import { href } from "@/lib/i18n";
import { portfolioTax, yearlyTax, type TaxTable } from "@/lib/tax";

/**
 * A one-page plan report (Phase 2, quick win A3): risk level, allocation (Core and Satellite),
 * goal probability, stress test and where to act, in one printable page. Everything is worked
 * out in this browser; nothing is sent or stored.
 */

export type ReportPortfolio = PortfolioInput & {
  weights: { asset_class: string; percent: number }[];
  satellite: { asset_class: string; percent: number; change: number }[] | null;
};

const TEXT = {
  vi: {
    inputs: "Thông tin của bạn",
    level: "Mức rủi ro (từ bảng hỏi)",
    goalName: "Mục tiêu",
    goalDefault: "Quỹ cho con đi học",
    goal: "Số tiền cần (theo giá hôm nay, đồng)",
    years: "Sau bao nhiêu năm",
    savings: "Đã có (đồng)",
    monthly: "Góp thêm mỗi tháng (đồng)",
    make: "Lập báo cáo",
    print: "In hoặc lưu PDF",
    title: "Báo cáo kế hoạch tài sản",
    made: (d: string) => `Lập ngày ${d} trên SoiVí. Mọi con số tính ngay trên trình duyệt của bạn, không gửi đi đâu.`,
    s1: "1. Mức rủi ro",
    s1text: (n: string, r: string, v: string) => `Danh mục mẫu ${n}: lợi nhuận kỳ vọng ${r}/năm, độ biến động ${v}/năm (VNCMA, 10 năm).`,
    s1net: (f: string | null, t: string | null, r: string) =>
      `Sau ${[f && `chi phí ${f}/năm`, t && `thuế khoảng ${t}/năm`].filter(Boolean).join(" và ")}, lợi nhuận kỳ vọng còn ${r}/năm. Mọi con số bên dưới đã trừ ${f && t ? "các khoản" : f ? "chi phí" : "thuế"} này.`,
    short: (name: string, n: number, y: number, fit: string) =>
      `${name} cần giữ ít nhất ${n} năm (sau chi phí và thuế) để khả năng còn ít tiền hơn số đã bỏ vào không quá 5%; mục tiêu này chỉ có ${y} năm. Với ${y} năm, mức rủi ro nhất nên dùng là ${fit}.`,
    shortNone: (name: string, y: number) =>
      `${name} và mọi danh mục mẫu cần giữ lâu hơn ${y} năm để khả năng lỗ không quá 5%: tiền cần dùng trong ${y} năm nên để ở tiền gửi.`,
    fundTax: "Giữ chứng chỉ quỹ mở từ 2 năm được miễn thuế khi bán (Luật 109/2025/QH15, Điều 5), nên thuế gần như bằng 0.",
    s1gross: "Báo cáo này chưa trừ chi phí đầu tư và thuế, nên kết quả đẹp hơn thực tế.",
    costGap: (p: string, m: string) => `Nếu không có chi phí và thuế: khả năng ${p}, kết quả giữa cao hơn ${m}. Đó là phần chi phí và thuế lấy đi.`,
    s2: "3. Phân bổ tài sản",
    core: "Lõi (dài hạn)",
    sat: (q: string) => `Vệ tinh, nghiêng theo Góc nhìn ${q}`,
    perClass: (a: string) => `Với ${a} hiện có, mỗi lớp tương ứng:`,
    s3: "2. Khả năng đạt mục tiêu",
    chance: "Khả năng đạt",
    median: "Kết quả giữa (trung vị)",
    range: "8 trên 10 khả năng nằm trong",
    need: "Góp mỗi tháng để có 80% khả năng",
    scen: (a: string, f: string) => `Kịch bản xấu của VNCMA: ${a}. Kịch bản tốt: ${f}.`,
    goalOf: (g: string, y: number) => `Mục tiêu ${g} sau ${y} năm, đã tính lạm phát.`,
    lv: "Đòn bẩy kế hoạch: điều gì thay đổi con số này?",
    lvText: "Mỗi dòng kéo một đòn bẩy, giữ nguyên mọi thứ khác, trên cùng các kịch bản mô phỏng.",
    lvMonthly: (m: string) => `Góp thêm ${m} mỗi tháng`,
    lvWait: (y: number) => `Chờ thêm ${y} năm`,
    lvSmaller: (g: number) => `Giảm mục tiêu ${g}%`,
    lvRiskier: (n: string) => `Lên một mức rủi ro: ${n}`,
    lvSafer: (n: string) => `Xuống một mức rủi ro: ${n}`,
    lvCheaper: (f: string) => `Giảm chi phí một nửa, còn ${f}/năm`,
    lvBad: (a: string, b: string, n: string) => `Năm như ${n}: ${a} → ${b}`,
    lvPoints: (d: string) => `${d} điểm`,
    lvLesson: "Lên mức rủi ro cao hơn có thể tăng khả năng đạt, nhưng năm xấu cũng tệ hơn. Góp thêm, chờ thêm, giảm mục tiêu hay giảm chi phí thì không.",
    s4: "4. Nếu gặp lại một năm xấu",
    s4text: "Danh mục này sẽ thay đổi bao nhiêu nếu thị trường lặp lại các giai đoạn khó khăn đã qua:",
    loss: (v: string) => `≈ ${v} trên số tiền hiện có`,
    s5: "5. Thực hiện ở đâu",
    s5text: "So sánh sản phẩm cụ thể cho từng lớp trên SoiVí:",
    noPage: "chưa có trang so sánh",
    s6: "6. Xem lại khi nào",
    s6text: "Xem lại mỗi năm một lần, khi có Góc nhìn SoiVí quý mới, hoặc khi thu nhập, gia đình, mục tiêu thay đổi. Khi một lớp lệch hơn 5 điểm % so với kế hoạch, hãy cân bằng lại.",
    disclaimer:
      "Báo cáo dựa trên danh mục mẫu và giả định VNCMA ở cấp lớp tài sản, để bạn tự lập kế hoạch. Đây không phải lời khuyên đầu tư cho cá nhân bạn. Kết quả mô phỏng không phải lời hứa về lợi nhuận.",
  },
  en: {
    inputs: "About you",
    level: "Risk level (from the questionnaire)",
    goalName: "Goal",
    goalDefault: "Children's education fund",
    goal: "Amount needed (today's money, VND)",
    years: "In how many years",
    savings: "Saved so far (VND)",
    monthly: "Added each month (VND)",
    make: "Make the report",
    print: "Print or save as PDF",
    title: "Wealth plan report",
    made: (d: string) => `Made on ${d} with SoiVí. Every figure is worked out in your browser and sent nowhere.`,
    s1: "1. Risk level",
    s1text: (n: string, r: string, v: string) => `${n} model portfolio: expected return ${r} a year, volatility ${v} a year (VNCMA, 10 years).`,
    s1net: (f: string | null, t: string | null, r: string) =>
      `After ${[f && `costs of ${f} a year`, t && `tax of about ${t} a year`].filter(Boolean).join(" and ")}, the expected return is ${r} a year. Every figure below has ${f && t ? "these" : f ? "this cost" : "this tax"} taken off.`,
    short: (name: string, n: number, y: number, fit: string) =>
      `${name} needs holding for at least ${n} years (after costs and tax) to keep the chance of ending with less money than was put in at 5% or under; this goal has ${y}. Over ${y} ${y === 1 ? "year" : "years"}, the riskiest level to use is ${fit}.`,
    shortNone: (name: string, y: number) =>
      `${name} and every model portfolio need longer than ${y} ${y === 1 ? "year" : "years"} to keep the chance of a loss at 5% or under: money needed that soon belongs in deposits.`,
    fundTax: "Open-ended fund certificates held 2 years or more are exempt on sale (Law 109/2025/QH15, Article 5), so the tax is close to nothing.",
    s1gross: "This report leaves investment costs and tax out, so the result looks better than it will be.",
    costGap: (p: string, m: string) => `With no costs or tax: a ${p} chance, and a middle outcome ${m} higher. That is what costs and tax take.`,
    s2: "3. Asset allocation",
    core: "Core (long term)",
    sat: (q: string) => `Satellite, leaning with the SoiVí view ${q}`,
    perClass: (a: string) => `With ${a} saved today, each class is about:`,
    s3: "2. Chance of reaching the goal",
    chance: "Chance of reaching it",
    median: "Middle outcome (median)",
    range: "8 in 10 outcomes fall within",
    need: "Monthly amount for an 80% chance",
    scen: (a: string, f: string) => `VNCMA adverse scenario: ${a}. Favourable: ${f}.`,
    goalOf: (g: string, y: number) => `Goal of ${g} in ${y} years, inflation included.`,
    lv: "Plan levers: what moves this number?",
    lvText: "Each row pulls one lever and keeps everything else, on the same simulated paths.",
    lvMonthly: (m: string) => `Save ${m} more a month`,
    lvWait: (y: number) => `Wait ${y} more years`,
    lvSmaller: (g: number) => `Aim ${g}% lower`,
    lvRiskier: (n: string) => `One risk level up: ${n}`,
    lvSafer: (n: string) => `One risk level down: ${n}`,
    lvCheaper: (f: string) => `Halve the costs, to ${f} a year`,
    lvBad: (a: string, b: string, n: string) => `A year like ${n}: ${a} → ${b}`,
    lvPoints: (d: string) => `${d} points`,
    lvLesson: "A higher risk level can raise the chance, but it also makes a bad year worse. Saving more, waiting, aiming lower or paying less in costs does not.",
    s4: "4. If a bad year came back",
    s4text: "How much this portfolio would move if markets repeated past hard times:",
    loss: (v: string) => `≈ ${v} on what you have today`,
    s5: "5. Where to act",
    s5text: "Compare actual products for each class on SoiVí:",
    noPage: "no comparison page yet",
    s6: "6. When to review",
    s6text: "Once a year, when a new quarterly SoiVí view is out, or when income, family or goals change. When a class drifts more than 5 points from the plan, rebalance.",
    disclaimer:
      "Built on asset-class model portfolios and the VNCMA assumptions, for planning on your own. Not personal investment advice. Simulated results are not a promise of returns.",
  },
};

const digits = (s: string) => Number(s.replace(/\D/g, "").slice(0, 14)) || 0;
const pctText = (v: number, lang: Lang) =>
  `${v.toLocaleString(lang === "vi" ? "vi-VN" : "en-US", { maximumFractionDigits: 1 })}%`;

export function PlanReport({
  lang,
  portfolios,
  scenarios,
  inflation,
  quarter,
  fees,
  taxes,
}: {
  lang: Lang;
  portfolios: ReportPortfolio[];
  scenarios: StressScenario[];
  inflation: number;
  quarter: string | null;
  fees: ClassFees | null;
  taxes: TaxTable | null;
}) {
  const x = TEXT[lang];
  const nf = (v: number) => v.toLocaleString(lang === "vi" ? "vi-VN" : "en-US");
  const [level, setLevel] = useState(Math.min(3, portfolios.length));
  const [name, setName] = useState(x.goalDefault);
  const [goal, setGoal] = useState(2_000_000_000);
  const [years, setYears] = useState(12);
  const [savings, setSavings] = useState(300_000_000);
  const [monthly, setMonthly] = useState(8_000_000);
  const [made, setMade] = useState<string | null>(null);
  const [route, setRoute] = useState<FeeRoute>(fees && (fees.bond !== null || fees.equity !== null) ? "funds" : "custom");
  const [custom, setCustom] = useState(DEFAULT_CUSTOM_FEE);
  const [taxOn, setTaxOn] = useState(taxes !== null);

  // ?level= from the risk questionnaire.
  useEffect(() => {
    const given = Number(new URLSearchParams(window.location.search).get("level"));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (given >= 1 && given <= portfolios.length) setLevel(given);
  }, [portfolios.length]);

  const p = portfolios[level - 1];
  // Every portfolio net of its own yearly cost: a riskier one holds more funds of shares, so it costs more.
  // Tax (Law 109/2025/QH15) depends on how the portfolio is held and, for funds, on the horizon.
  const taxOf = useMemo(
    () => (q: ReportPortfolio) => (taxOn && taxes ? yearlyTax(portfolioTax(q.weights, taxes, holdingOf(route), years), years) : 0),
    [taxOn, taxes, route, years],
  );
  const net = useMemo(
    () => portfolios.map((q) => netOfFee(q, routeFee(route, q.weights, fees, custom), taxOf(q))),
    [portfolios, route, fees, custom, taxOf],
  );
  const fee = p ? routeFee(route, p.weights, fees, custom) : 0;
  const tax = p ? taxOf(p) : 0;
  const round2 = (v: number) => Math.round(v * 100) / 100;

  const result = useMemo(() => {
    if (!made || !p) return null;
    const input = { goal, years, savings, monthly, contributionGrowth: 0, inTodaysMoney: true, inflation };
    const after = plan(input, [net[level - 1]])[0];
    const before = fee + tax > 0 ? plan(input, [p])[0] : null; // same seed: the gap is cost and tax alone
    return { ...after, gross: before };
  }, [made, p, net, level, fee, tax, goal, years, savings, monthly, inflation]);

  const leverList = useMemo<Lever[]>(() => {
    if (!made || !p) return [];
    const input = { goal, years, savings, monthly, contributionGrowth: 0, inTodaysMoney: true, inflation };
    const list = levers(input, net, level - 1);
    if (fee > 0 && result) {
      const half = plan(input, [netOfFee(p, fee / 2, tax)])[0].base.probability;
      list.push({ id: "cheaper", probability: half, delta: (half - result.base.probability) * 100 });
    }
    return list.sort((a, b) => b.delta - a.delta);
  }, [made, p, net, level, fee, tax, result, goal, years, savings, monthly, inflation]);
  const bad = scenarios.find((s) => s.id === "2022") ?? scenarios[scenarios.length - 1];

  function make(event: React.FormEvent) {
    event.preventDefault();
    setMade(new Date().toLocaleDateString(lang === "vi" ? "vi-VN" : "en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }));
  }

  const label = (c: string) => CLASS_NAMES[c]?.[lang] ?? c;
  const chance = (v: number) => pctText(Math.round(v * 100), lang);

  return (
    <div className="space-y-8">
      <form onSubmit={make} className="sv-panel no-print space-y-4">
        <h2 className="t-h3">{x.inputs}</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <label className="sv-field">
            {x.level}
            <select value={level} onChange={(e) => setLevel(Number(e.target.value))}>
              {portfolios.map((m, i) => (
                <option key={m.id} value={i + 1}>
                  {i + 1}. {m.name}
                </option>
              ))}
            </select>
          </label>
          <label className="sv-field">
            {x.goalName}
            <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="sv-field">
            {x.goal}
            <input inputMode="numeric" value={nf(goal)} onChange={(e) => setGoal(digits(e.target.value))} />
          </label>
          <label className="sv-field">
            {x.years}
            <input type="number" min={1} max={40} value={years} onChange={(e) => setYears(Math.max(1, Math.min(40, Number(e.target.value) || 1)))} />
          </label>
          <label className="sv-field">
            {x.savings}
            <input inputMode="numeric" value={nf(savings)} onChange={(e) => setSavings(digits(e.target.value))} />
          </label>
          <label className="sv-field">
            {x.monthly}
            <input inputMode="numeric" value={nf(monthly)} onChange={(e) => setMonthly(digits(e.target.value))} />
          </label>
          <FeeChoice lang={lang} fees={fees} route={route} onRoute={setRoute} custom={custom} onCustom={setCustom} taxOn={taxOn} onTax={setTaxOn} />
        </div>
        <button className="sv-btn sv-btn--primary">{x.make}</button>
      </form>

      {result && p && made ? (
        <section aria-labelledby="report" className="space-y-6" aria-live="polite">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="report" className="t-h2">
                {x.title}: {name}
              </h2>
              <p className="t-small text-muted">{x.made(made)}</p>
            </div>
            <button type="button" className="sv-btn sv-btn--secondary no-print" onClick={() => window.print()}>
              {x.print}
            </button>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="sv-panel space-y-2">
              <h3 className="t-h3">{x.s1}</h3>
              <p>{x.s1text(p.name, pctText(p.expectedReturn, lang), pctText(p.volatility, lang))}</p>
              <p className="t-small text-muted">
                {round2(fee) + round2(tax) > 0
                  ? x.s1net(
                      round2(fee) > 0 ? pctText(round2(fee), lang) : null,
                      round2(tax) > 0 ? pctText(round2(tax), lang) : null,
                      pctText(round2(net[level - 1].expectedReturn), lang),
                    )
                  : x.s1gross}
                {taxOn && taxes && route === "funds" && round2(tax) === 0 ? ` ${x.fundTax}` : null}
              </p>
              {(() => {
                const n = minYears(net[level - 1].expectedReturn, net[level - 1].volatility);
                if (n <= years) return null;
                const fits = minYears(net[0].expectedReturn, net[0].volatility) <= years;
                const fit = net[longestFit(net, years) - 1];
                return (
                  <p className="sv-note block t-small">
                    {fits ? x.short(p.name, Number.isFinite(n) ? n : 40, years, `${longestFit(net, years)}. ${fit.name}`) : x.shortNone(p.name, years)}
                  </p>
                );
              })()}
            </div>
            <div className="sv-panel space-y-3">
              <h3 className="t-h3">{x.s3}</h3>
              <p className="t-small text-muted">{x.goalOf(vndShort(goal, lang), years)}</p>
              <p>
                <span className="t-small text-muted">{x.chance}</span>{" "}
                <b className="text-[40px] leading-none tabular-nums">{chance(result.base.probability)}</b>
              </p>
              <dl className="grid grid-cols-2 gap-2 t-small">
                <dt className="text-muted">{x.median}</dt>
                <dd className="tabular-nums">{vndShort(result.base.median, lang)}</dd>
                <dt className="text-muted">{x.range}</dt>
                <dd className="tabular-nums">
                  {vndShort(result.base.p10, lang)} – {vndShort(result.base.p90, lang)}
                </dd>
                <dt className="text-muted">{x.need}</dt>
                <dd className="tabular-nums">{vndShort(result.base.monthlyFor80, lang)}</dd>
              </dl>
              <p className="t-small text-muted">{x.scen(chance(result.adverse.probability), chance(result.favourable.probability))}</p>
              {result.gross ? (
                <p className="t-small">{x.costGap(chance(result.gross.base.probability), vndShort(result.gross.base.median - result.base.median, lang))}</p>
              ) : null}
            </div>
          </div>

          {leverList.length ? (
            <div className="sv-panel space-y-3">
              <h3 className="t-h3">{x.lv}</h3>
              <p className="t-small text-muted">{x.lvText}</p>
              <ul className="space-y-2">
                {leverList.map((l) => {
                  const other = l.portfolio ? portfolios.find((q) => q.id === l.portfolio?.id) : undefined;
                  const text =
                    l.id === "monthly"
                      ? x.lvMonthly(vndShort(LEVER_MONTHLY, lang))
                      : l.id === "wait"
                        ? x.lvWait(LEVER_YEARS)
                        : l.id === "smaller"
                          ? x.lvSmaller(LEVER_GOAL * 100)
                          : l.id === "riskier"
                            ? x.lvRiskier(other?.name ?? "")
                            : l.id === "cheaper"
                              ? x.lvCheaper(pctText(Math.round((fee / 2) * 100) / 100, lang))
                              : x.lvSafer(other?.name ?? "");
                  const d = Math.round(l.delta);
                  return (
                    <li key={l.id} className="grid grid-cols-[1fr_auto_auto] items-baseline gap-x-4 gap-y-0.5">
                      <span>
                        {text}
                        {other && bad ? (
                          <span className="block t-small text-muted">
                            {x.lvBad(
                              pctText(scenarioChange(p.weights, bad).percent, lang),
                              pctText(scenarioChange(other.weights, bad).percent, lang),
                              bad.name.replace(/^.*?(\d{4}).*$/, "$1"),
                            )}
                          </span>
                        ) : null}
                      </span>
                      <b className="tabular-nums">{chance(l.probability)}</b>
                      <span className={`t-small tabular-nums ${d > 0 ? "text-up" : d < 0 ? "text-down" : "text-muted"}`}>
                        {x.lvPoints(`${d > 0 ? "+" : d < 0 ? "−" : "±"}${Math.abs(d)}`)}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <p className="t-small">{x.lvLesson}</p>
            </div>
          ) : null}

          <div className="sv-panel space-y-4">
            <h3 className="t-h3">{x.s2}</h3>
            <Bar title={x.core} weights={p.weights} label={label} />
            {p.satellite && quarter ? <Bar title={x.sat(quarter)} weights={p.satellite} label={label} /> : null}
            <p className="t-small text-muted">{x.perClass(vnd(savings, lang))}</p>
            <ul className="grid gap-1 sm:grid-cols-2 t-small">
              {(p.satellite ?? p.weights)
                .filter((w) => w.percent > 0)
                .map((w) => (
                  <li key={w.asset_class} className="flex items-baseline gap-2">
                    <span className="mp-swatch" style={{ background: CLASS_COLOR[w.asset_class] }} aria-hidden="true" />
                    {label(w.asset_class)} {w.percent}% ·{" "}
                    <b className="tabular-nums">{vndShort((savings * w.percent) / 100, lang)}</b>
                  </li>
                ))}
            </ul>
          </div>

          {scenarios.length ? (
            <div className="sv-panel space-y-3">
              <h3 className="t-h3">{x.s4}</h3>
              <p className="t-small text-muted">{x.s4text}</p>
              <ul className="space-y-2">
                {scenarios.map((s) => {
                  const c = scenarioChange(p.weights, s);
                  return (
                    <li key={s.id} className="flex flex-wrap items-baseline justify-between gap-2">
                      <span>{s.name}</span>
                      <span className="tabular-nums">
                        <b className={c.percent < 0 ? "text-down" : "text-up"}>
                          {c.percent > 0 ? "+" : ""}
                          {pctText(c.percent, lang)}
                        </b>{" "}
                        <span className="t-small text-muted">{x.loss(vndShort((savings * c.percent) / 100, lang))}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          <div className="grid gap-6 md:grid-cols-2">
            <div className="sv-panel space-y-2">
              <h3 className="t-h3">{x.s5}</h3>
              <p className="t-small text-muted">{x.s5text}</p>
              <ul className="space-y-1 t-small">
                {p.weights
                  .filter((w) => w.percent > 0)
                  .map((w) => {
                    const link = classLink(w.asset_class);
                    return (
                      <li key={w.asset_class}>
                        {label(w.asset_class)}:{" "}
                        {link ? <Link href={href(lang, link.path)}>{link[lang]}</Link> : <span className="text-muted">{x.noPage}</span>}
                      </li>
                    );
                  })}
              </ul>
            </div>
            <div className="sv-panel space-y-2">
              <h3 className="t-h3">{x.s6}</h3>
              <p className="t-small">{x.s6text}</p>
            </div>
          </div>
          <p role="note" className="sv-note">
            <span>{x.disclaimer}</span>
          </p>
        </section>
      ) : null}
    </div>
  );
}

function Bar({ title, weights, label }: { title: string; weights: { asset_class: string; percent: number }[]; label: (c: string) => string }) {
  return (
    <div className="space-y-1.5">
      <p className="t-small font-medium">{title}</p>
      <div className="mp-bar" role="img" aria-label={weights.map((w) => `${label(w.asset_class)} ${w.percent}%`).join(", ")}>
        {weights
          .filter((w) => w.percent > 0)
          .map((w) => (
            <span key={w.asset_class} style={{ width: `${w.percent}%`, background: CLASS_COLOR[w.asset_class] }} title={`${label(w.asset_class)}: ${w.percent}%`} />
          ))}
      </div>
    </div>
  );
}
