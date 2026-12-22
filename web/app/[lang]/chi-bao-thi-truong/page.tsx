import type { Metadata } from "next";
import Link from "next/link";

import { JsonLd, PageHead } from "@/components/Chrome";
import { Icon } from "@/components/ui";
import { getIndicators } from "@/lib/api";
import { date, type Lang } from "@/lib/format";
import { href, t } from "@/lib/i18n";
import { breadcrumbs, pageMetadata } from "@/lib/seo";
import type { MarketIndicator } from "@/lib/types";

const PATH = "/chi-bao-thi-truong";

const TEXT = {
  vi: {
    title: "Chỉ báo thị trường",
    intro:
      "Năm con số cho biết bối cảnh tiền tệ và thị trường Việt Nam lúc này: mỗi số đứng ở đâu so với lịch sử của chính nó, kèm một đèn và một câu giải thích.",
    none: "Chưa có bản chỉ báo nào được duyệt.",
    updated: (month: string, who: string, when: string) => `Dữ liệu đến tháng ${month}. Duyệt bởi ${who} ngày ${when}; cập nhật mỗi tháng cùng giả định thị trường.`,
    lights: { green: "Thuận lợi", amber: "Trung tính", red: "Cần chú ý" },
    noLight: "Chưa xếp đèn",
    pct: (p: string) => `Phân vị ${p}`,
    window: (s: string, e: string, n: number) => `so với ${n} tháng, ${s} đến ${e}`,
    scale: ["Thấp", "Cao"],
    source: "Nguồn",
    how: "Cách đọc",
    howText: (lo: string, hi: string) =>
      `Phân vị là phần trăm các tháng trong lịch sử có giá trị thấp hơn con số hiện tại. Dưới ${lo} là thấp, trên ${hi} là cao so với chính nó. Màu đèn nhìn từ góc người gửi tiết kiệm và nhà đầu tư dài hạn, và có thể ngược nhau giữa các chỉ báo: lạm phát cao là đèn đỏ, lãi suất thực cao là đèn xanh. SoiVí chỉ công bố giá trị hiện tại, phân vị và đèn, không công bố chuỗi số liệu gốc.`,
    links: ["Giả định thị trường (VNCMA)", "Khám danh mục", "Phương pháp"],
  },
  en: {
    title: "Market indicators",
    intro:
      "Five figures that describe Vietnam's money and markets right now: where each stands against its own history, with a light and one sentence.",
    none: "No indicator release has been approved yet.",
    updated: (month: string, who: string, when: string) => `Data to ${month}. Approved by ${who} on ${when}; updated monthly with the market assumptions.`,
    lights: { green: "Favourable", amber: "Neutral", red: "Watch" },
    noLight: "No light",
    pct: (p: string) => `Percentile ${p}`,
    window: (s: string, e: string, n: number) => `against ${n} months, ${s} to ${e}`,
    scale: ["Low", "High"],
    source: "Source",
    how: "How to read this",
    howText: (lo: string, hi: string) =>
      `The percentile is the share of past months with a lower value than today. Below ${lo} is low and above ${hi} is high, against itself. Lights are read from the point of view of a saver or long-term investor, so they can point opposite ways: high inflation is red, a high real rate is green. SoiVí publishes only the current value, the percentile and the light, never the underlying series.`,
    links: ["Market assumptions (VNCMA)", "Portfolio check-up", "Methodology"],
  },
};

// Traffic-light colours, readable on both themes (the text label carries the meaning too).
const LIGHT = { green: "#3f9a63", amber: "#d39b2a", red: "#d0573c" } as const;

function shown(i: MarketIndicator, lang: Lang): string {
  if (i.value === null) return "—";
  const n = Number(i.value);
  const loc = lang === "vi" ? "vi-VN" : "en-GB";
  const digits = i.unit === "ratio" ? 1 : 2;
  const text = n.toLocaleString(loc, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (i.unit === "ratio") return lang === "vi" ? `${text} lần` : `${text}x`;
  if (i.unit === "pp") return `${n > 0 ? "+" : ""}${text} ${lang === "vi" ? "điểm %" : "pp"}`;
  return `${text}%`;
}

export async function generateMetadata({ params }: PageProps<"/[lang]/chi-bao-thi-truong">): Promise<Metadata> {
  const lang = (await params).lang as Lang;
  return pageMetadata(lang, PATH, TEXT[lang].title, TEXT[lang].intro);
}

export default async function IndicatorsPage({ params }: PageProps<"/[lang]/chi-bao-thi-truong">) {
  const lang = (await params).lang as Lang;
  const d = t(lang);
  const x = TEXT[lang];
  const data = await getIndicators();
  const [lo, hi] = data?.bands ?? ["25", "75"];

  return (
    <article className="sv-container space-y-10 py-12">
      <JsonLd
        data={breadcrumbs(lang, [
          { name: d.siteName, path: "/" },
          { name: x.title, path: PATH },
        ])}
      />
      <PageHead eyebrow={d.nav.compare} title={x.title} intro={x.intro} />
      <p role="note" className="sv-note">
        <Icon name="info" />
        <span>{data ? data.disclaimer[lang] : x.none}</span>
      </p>
      {data ? (
        <>
          <p className="t-small text-muted">
            {x.updated(data.as_of, data.approved_by, date(data.approved_at, lang))}
          </p>
          <ul className="grid gap-4 md:grid-cols-2">
            {data.indicators.map((i) => (
              <li key={i.id} className="sv-panel space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="t-h3">{lang === "vi" ? i.name : i.name_en}</h2>
                  <span className="inline-flex shrink-0 items-center gap-2 t-small">
                    <span
                      aria-hidden="true"
                      className="inline-block size-3 rounded-full border border-[var(--line)]"
                      style={{ background: i.light ? LIGHT[i.light] : "transparent" }}
                    />
                    {i.light ? x.lights[i.light] : x.noLight}
                  </span>
                </div>
                <p className="flex flex-wrap items-baseline gap-x-3">
                  <span className="text-[32px] leading-none tabular-nums">{shown(i, lang)}</span>
                  {i.period ? <span className="t-small text-muted">{i.period}</span> : null}
                </p>
                {i.percentile !== null && i.history ? (
                  <div className="space-y-1">
                    <div
                      className="relative h-2 rounded-full border border-[var(--line)]"
                      role="img"
                      aria-label={`${x.pct(i.percentile)}, ${x.window(i.history.start, i.history.end, i.history.months)}`}
                    >
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 bg-[var(--line)]"
                        style={{ left: `${lo}%`, width: `${Number(hi) - Number(lo)}%` }}
                      />
                      <span
                        aria-hidden="true"
                        className="absolute -top-1 h-4 w-1 -translate-x-1/2 rounded-full bg-[var(--ink)]"
                        style={{ left: `${Number(i.percentile)}%` }}
                      />
                    </div>
                    <p className="flex justify-between t-small text-muted">
                      <span>{x.scale[0]}</span>
                      <span>
                        {x.pct(i.percentile)} · {x.window(i.history.start, i.history.end, i.history.months)}
                      </span>
                      <span>{x.scale[1]}</span>
                    </p>
                  </div>
                ) : null}
                <p>{lang === "vi" ? i.text : i.text_en}</p>
                {(lang === "vi" ? i.note : i.note_en) ? (
                  <p className="t-small text-muted">{lang === "vi" ? i.note : i.note_en}</p>
                ) : null}
                <p className="t-small text-muted">
                  {x.source}:{" "}
                  <a href={i.source_url} rel="noopener noreferrer" target="_blank">
                    {lang === "vi" ? i.source : i.source_en}
                  </a>
                </p>
              </li>
            ))}
          </ul>
          <section aria-labelledby="how" className="max-w-3xl space-y-2">
            <h2 id="how" className="t-h3">
              {x.how}
            </h2>
            <p className="text-muted">{x.howText(lo, hi)}</p>
          </section>
        </>
      ) : null}
      <ul className="flex flex-wrap gap-x-6 gap-y-2">
        {["/gia-dinh-thi-truong", "/kham-danh-muc", "/phuong-phap"].map((path, i) => (
          <li key={path}>
            <Link href={href(lang, path)}>{x.links[i]}</Link>
          </li>
        ))}
      </ul>
    </article>
  );
}
