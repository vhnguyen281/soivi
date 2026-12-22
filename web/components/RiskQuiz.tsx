"use client";

import Link from "next/link";
import { useState } from "react";

import type { Lang } from "@/lib/format";
import { href } from "@/lib/i18n";
import { AXES, complete, profile, QUESTIONS, VERSION, type Answers, type Axis, type Note, type Profile } from "@/lib/riskProfile";

const HINT = { ability: "abilityHint", willingness: "willingnessHint", knowledge: "knowledgeHint" } as const satisfies Record<
  Axis,
  string
>;

export type QuizPortfolio = {
  id: string;
  name: string;
  summary: string;
  // The same portfolio leaning with the quarterly SoiVí view (F4), when one is published.
  satellite?: { quarter: string; summary: string } | null;
};

const TEXT = {
  vi: {
    ability: "Khả năng chịu rủi ro",
    abilityHint: "Hoàn cảnh của bạn cho phép chịu rủi ro đến đâu.",
    willingness: "Mức sẵn lòng chịu rủi ro",
    willingnessHint: "Bạn thấy thoải mái với biến động đến đâu.",
    knowledge: "Kiến thức và kinh nghiệm",
    knowledgeHint: "Bạn đã quen với các loại tài sản và rủi ro của chúng đến đâu. Phần này chỉ có thể hạ mức gợi ý, không bao giờ nâng.",
    version: (v: string) => `Bảng hỏi phiên bản ${v}`,
    submit: "Xem kết quả",
    missing: "Hãy trả lời tất cả câu hỏi.",
    result: "Kết quả của bạn",
    levels: ["", "Rất thấp", "Thấp", "Trung bình", "Khá cao", "Cao"],
    suggested: "Danh mục mẫu phù hợp",
    satellite: (q: string) => `Bản Vệ tinh, nghiêng theo Góc nhìn SoiVí ${q}`,
    satelliteLink: "Xem cách nghiêng",
    why: "Gợi ý theo mức thấp hơn giữa khả năng và mức sẵn lòng: không nên chịu rủi ro nhiều hơn mức hoàn cảnh cho phép, cũng không nhiều hơn mức bạn có thể kiên nhẫn giữ. Kỳ hạn ngắn hoặc ít kinh nghiệm sẽ hạ mức gợi ý thêm, không bao giờ nâng.",
    goal: "Tính khả năng đạt mục tiêu với danh mục này",
    all: "Xem cả 5 danh mục mẫu",
    report: "Lập báo cáo kế hoạch một trang",
    split: "Chia tài sản theo mục tiêu",
    sheet: "Lập bảng cân đối kinh tế",
    notes: {
      loss_aversion:
        "Bạn chọn phương án lợi nhuận cao nhưng sẽ bán khi giảm 20%. Danh mục nhiều cổ phiếu thường giảm như vậy vài lần trong 10 năm, và bán lúc giảm là cách mất tiền phổ biến nhất. Hãy chọn mức mà bạn chắc chắn sẽ giữ được.",
      overconfidence:
        "Bạn sẵn sàng chịu rủi ro cao nhưng chưa có nhiều kinh nghiệm. Có thể bắt đầu thấp hơn một bậc, rồi tăng dần khi đã quen với biến động.",
      capacity_limits:
        "Bạn sẵn lòng chịu rủi ro nhiều hơn mức hoàn cảnh cho phép (quỹ dự phòng, thu nhập, nợ). Xây quỹ dự phòng đủ 6 tháng chi tiêu trước sẽ giúp nâng mức này.",
      short_horizon: "Bạn cần tiền trong vài năm tới, nên danh mục thận trọng phù hợp hơn dù bạn sẵn lòng chịu rủi ro.",
      knowledge_limits:
        "Bạn chưa quen nhiều với đầu tư, nên mức gợi ý dừng ở Cân bằng. Khi đã hiểu rõ hơn và có thêm kinh nghiệm, bạn có thể làm lại bảng hỏi.",
      recency:
        "Bạn hay dựa vào kết quả gần đây. Kênh tăng mạnh nhất năm nay thường không phải kênh tốt nhất năm sau; lợi nhuận và rủi ro qua nhiều năm đáng tin hơn.",
      mental_accounting:
        "Bạn giữ tiền tiết kiệm riêng trong khi vẫn nợ lãi cao. Lãi thẻ tín dụng hay vay tiêu dùng thường cao hơn nhiều so với lãi tiền gửi, nên trả bớt nợ thường là khoản lời chắc chắn nhất.",
    } satisfies Record<Note, string>,
    note: "Bảng hỏi chạy trên máy của bạn; SoiVí không lưu câu trả lời. Kết quả để tham khảo, không phải lời khuyên đầu tư cho cá nhân bạn.",
  },
  en: {
    ability: "Ability to take risk",
    abilityHint: "How much risk your situation can carry.",
    willingness: "Willingness to take risk",
    willingnessHint: "How comfortable you are with ups and downs.",
    knowledge: "Knowledge and experience",
    knowledgeHint: "How familiar you are with kinds of asset and their risks. This part can only lower the suggestion, never raise it.",
    version: (v: string) => `Questionnaire version ${v}`,
    submit: "See the result",
    missing: "Please answer every question.",
    result: "Your result",
    levels: ["", "Very low", "Low", "Medium", "Fairly high", "High"],
    suggested: "Matching model portfolio",
    satellite: (q: string) => `Satellite, leaning with the SoiVí view, ${q}`,
    satelliteLink: "How it leans",
    why: "The suggestion follows the lower of ability and willingness: take no more risk than your situation can carry, and no more than you can sit through. A short horizon or little experience lowers it further, never raises it.",
    goal: "Check the chance of reaching your goal with it",
    all: "See all five model portfolios",
    report: "Make a one-page plan report",
    split: "Split your money by goal",
    sheet: "Build your economic balance sheet",
    notes: {
      loss_aversion:
        "You chose a high-return option but would sell after a 20% fall. Equity-heavy portfolios fall that much a few times in ten years, and selling in a fall is the most common way to lose money. Choose a level you are sure you will hold.",
      overconfidence:
        "You are ready for high risk but have little experience. Consider starting one level lower and moving up once you are used to the swings.",
      capacity_limits:
        "You are willing to take more risk than your situation allows (emergency fund, income, debt). Building a six-month emergency fund first would raise it.",
      short_horizon: "You need the money within a few years, so a cautious portfolio fits better even though you are willing to take risk.",
      knowledge_limits:
        "You are still new to investing, so the suggestion stops at Balanced. Take the questionnaire again once you know more and have more experience.",
      recency:
        "You tend to go by recent results. What rose most this year is rarely what does best next year; returns and risk over many years are a better guide.",
      mental_accounting:
        "You keep savings apart while carrying high-interest debt. Credit card and consumer loan rates are usually far above deposit rates, so paying down the debt is often the surest return.",
    } satisfies Record<Note, string>,
    note: "The questionnaire runs on your device; SoiVí stores no answers. For reference only, not personal investment advice.",
  },
};

export function RiskQuiz({ lang, portfolios }: { lang: Lang; portfolios: QuizPortfolio[] }) {
  const x = TEXT[lang];
  const [answers, setAnswers] = useState<Answers>({});
  const [result, setResult] = useState<Profile | null>(null);
  const [missing, setMissing] = useState(false);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!complete(answers)) {
      setMissing(true);
      return;
    }
    setMissing(false);
    setResult(profile(answers));
  }

  const suggested = result ? portfolios[Math.min(result.level, portfolios.length) - 1] : undefined;

  return (
    <div className="space-y-8">
      <form onSubmit={submit} className="space-y-8">
        {AXES.map((dim) => (
          <section key={dim} className="sv-panel space-y-5" aria-labelledby={`q-${dim}`}>
            <div>
              <h2 id={`q-${dim}`} className="t-h3">
                {x[dim]}
              </h2>
              <p className="t-small text-muted">{x[HINT[dim]]}</p>
            </div>
            {QUESTIONS.filter((q) => q.axis === dim).map((q) => (
              <fieldset key={q.id} className="space-y-2">
                <legend className="font-semibold">{q[lang]}</legend>
                <div className="grid gap-1.5">
                  {q.options.map((o, i) => (
                    <label key={o.vi} className="flex items-start gap-2 t-small">
                      <input
                        type="radio"
                        name={q.id}
                        value={i + 1}
                        checked={answers[q.id] === i + 1}
                        onChange={() => setAnswers({ ...answers, [q.id]: i + 1 })}
                        className="mt-1"
                      />
                      {o[lang]}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </section>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="sv-btn sv-btn--primary">
            {x.submit}
          </button>
          {missing ? <p className="t-small text-danger">{x.missing}</p> : null}
        </div>
      </form>

      {result ? (
        <section aria-live="polite" aria-labelledby="quiz-result" className="sv-panel space-y-4">
          <h2 id="quiz-result" className="t-h2">
            {x.result}
          </h2>
          <dl className="grid gap-2 sm:grid-cols-3">
            {AXES.map((axis) => (
              <div key={axis}>
                <dt className="t-small text-muted">{x[axis]}</dt>
                <dd className="font-semibold">{x.levels[result[axis]]}</dd>
              </div>
            ))}
          </dl>
          {suggested ? (
            <div className="space-y-1">
              <p className="t-small text-muted">{x.suggested}</p>
              <p className="t-h3">{suggested.name}</p>
              <p className="t-small">{suggested.summary}</p>
              {suggested.satellite ? (
                <p className="t-small text-muted">
                  {x.satellite(suggested.satellite.quarter)}: {suggested.satellite.summary}.{" "}
                  <Link href={`${href(lang, "/danh-muc-mau")}#satellite`}>{x.satelliteLink}</Link>
                </p>
              ) : null}
            </div>
          ) : null}
          <p className="t-small text-muted">{x.why}</p>
          {result.notes.length ? (
            <ul className="space-y-2">
              {result.notes.map((n) => (
                <li key={n} className="sv-note">
                  {x.notes[n]}
                </li>
              ))}
            </ul>
          ) : null}
          <p className="flex flex-wrap gap-4">
            <Link href={`${href(lang, "/bao-cao-ke-hoach")}?level=${result.level}`}>{x.report}</Link>
            {suggested ? <Link href={`${href(lang, "/muc-tieu")}?p=${suggested.id}`}>{x.goal}</Link> : null}
            <Link href={`${href(lang, "/phan-bo-theo-muc-tieu")}?level=${result.level}`}>{x.split}</Link>
            <Link href={`${href(lang, "/bang-can-doi")}?level=${result.level}`}>{x.sheet}</Link>
            <Link href={href(lang, "/danh-muc-mau")}>{x.all}</Link>
          </p>
        </section>
      ) : null}
      <p className="t-small text-muted">
        {x.note} {x.version(result?.version ?? VERSION)}.
      </p>
    </div>
  );
}
