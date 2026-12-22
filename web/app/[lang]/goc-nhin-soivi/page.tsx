import type { Metadata } from "next";
import Link from "next/link";

import { JsonLd, PageHead } from "@/components/Chrome";
import { Icon } from "@/components/ui";
import { getHouseViews } from "@/lib/api";
import { className } from "@/lib/classes";
import { date, type Lang } from "@/lib/format";
import { href, t } from "@/lib/i18n";
import { breadcrumbs, pageMetadata } from "@/lib/seo";
import type { HouseView } from "@/lib/types";

const PATH = "/goc-nhin-soivi";

const TEXT = {
  vi: {
    title: "Góc nhìn SoiVí",
    intro:
      "Mỗi quý, SoiVí viết quan điểm 6–12 tháng cho từng lớp tài sản: nghiêng tăng, trung lập hay nghiêng giảm so với giả định dài hạn, kèm ba kịch bản và lý do. Đây là góc nhìn ngắn hạn, tách khỏi giả định 10 năm của VNCMA.",
    none: "Chưa có góc nhìn nào được phát hành. Bản đầu tiên sẽ ra cùng một quý.",
    by: (author: string, reviewer: string, when: string) => `Viết bởi ${author}, duyệt bởi ${reviewer} ngày ${when}.`,
    basis: (cma: string, ind: string | null) => `Dựa trên VNCMA ${cma}${ind ? ` và chỉ báo thị trường tháng ${ind}` : ""}.`,
    onlyVi: "",
    tilts: "Hướng nghiêng 6–12 tháng",
    cls: "Lớp tài sản",
    tilt: "Nghiêng",
    longRun: "VNCMA 10 năm",
    reason: "Lý do",
    labels: { "1": "Nghiêng tăng", "0": "Trung lập", "-1": "Nghiêng giảm" } as Record<string, string>,
    scenarios: "Ba kịch bản 6–12 tháng",
    archive: "Các quý trước",
    links: ["Giả định thị trường (VNCMA)", "Chỉ báo thị trường", "Danh mục mẫu"],
  },
  en: {
    title: "The SoiVí view",
    intro:
      "Each quarter SoiVí writes a 6–12-month view of every asset class: lean up, neutral or lean down against the long-run assumptions, with three scenarios and the reasons. A short-term view, separate from VNCMA's 10-year assumptions.",
    none: "No view has been published yet. The first one comes with a quarter.",
    by: (author: string, reviewer: string, when: string) => `Written by ${author}, approved by ${reviewer} on ${when}.`,
    basis: (cma: string, ind: string | null) => `Rests on VNCMA ${cma}${ind ? ` and the ${ind} market indicators` : ""}.`,
    onlyVi: "This quarter's view is written in Vietnamese only.",
    tilts: "6–12-month tilts",
    cls: "Asset class",
    tilt: "Tilt",
    longRun: "VNCMA 10-year",
    reason: "Reason",
    labels: { "1": "Lean up", "0": "Neutral", "-1": "Lean down" } as Record<string, string>,
    scenarios: "Three 6–12-month scenarios",
    archive: "Earlier quarters",
    links: ["Market assumptions (VNCMA)", "Market indicators", "Model portfolios"],
  },
};

const MARK = { "1": "▲", "0": "■", "-1": "▼" } as Record<string, string>;
const MARK_COLOUR = { "1": "#3f9a63", "0": "var(--line-strong)", "-1": "#d0573c" } as Record<string, string>;

function paragraphs(text: string) {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p, i) => <p key={i}>{p}</p>);
}

function ViewBody({ v, lang }: { v: HouseView; lang: Lang }) {
  const x = TEXT[lang];
  const en = lang === "en";
  const pick = (vi: string, eng: string) => (en && eng ? eng : vi);
  const fallback = en && !v.summary_en;
  return (
    <div className="space-y-8">
      <div className="max-w-3xl space-y-3">
        <h2 className="t-h2">{pick(v.title, v.title_en)}</h2>
        <p className="t-small text-muted">
          {x.by(v.author, v.approved_by, date(v.approved_at, lang))} {x.basis(v.cma_release, v.indicators_version)}
        </p>
        {fallback ? <p className="t-small text-muted">{x.onlyVi}</p> : null}
        {paragraphs(pick(v.summary, v.summary_en))}
      </div>

      <section className="space-y-3">
        <h3 className="t-h3">{x.tilts}</h3>
        <div className="sv-table-wrap">
          <table className="sv-table">
            <thead>
              <tr>
                <th scope="col">{x.cls}</th>
                <th scope="col">{x.tilt}</th>
                <th scope="col" className="sv-num">{x.longRun}</th>
                <th scope="col">{x.reason}</th>
              </tr>
            </thead>
            <tbody>
              {v.tilts.map((tl) => (
                <tr key={tl.asset_class}>
                  <th scope="row">{className(tl.asset_class, tl.name, lang)}</th>
                  <td className="whitespace-nowrap">
                    <span aria-hidden="true" style={{ color: MARK_COLOUR[String(tl.tilt)] }}>
                      {MARK[String(tl.tilt)]}
                    </span>{" "}
                    {x.labels[String(tl.tilt)]}
                  </td>
                  <td className="sv-num">{tl.cma_expected_return !== null ? `${Number(tl.cma_expected_return).toLocaleString(en ? "en-GB" : "vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%` : "—"}</td>
                  <td className="text-muted">{pick(tl.reason, tl.reason_en) || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="t-h3">{x.scenarios}</h3>
        <ul className="grid gap-4 md:grid-cols-3">
          {v.scenarios.map((s) => (
            <li key={s.name} className="sv-panel space-y-2">
              <p className="flex items-baseline justify-between gap-2">
                <span className="font-medium">{pick(s.name, s.name_en)}</span>
                <span className="text-[24px] leading-none tabular-nums">{s.probability}%</span>
              </p>
              <div className="h-1.5 rounded-full border border-[var(--line)]">
                <div className="h-full rounded-full bg-[var(--ink)]" style={{ width: `${s.probability}%` }} />
              </div>
              <p className="text-muted">{pick(s.text, s.text_en)}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export async function generateMetadata({ params }: PageProps<"/[lang]/goc-nhin-soivi">): Promise<Metadata> {
  const lang = (await params).lang as Lang;
  return pageMetadata(lang, PATH, TEXT[lang].title, TEXT[lang].intro);
}

export default async function HouseViewPage({ params }: PageProps<"/[lang]/goc-nhin-soivi">) {
  const lang = (await params).lang as Lang;
  const d = t(lang);
  const x = TEXT[lang];
  const [latest, ...earlier] = await getHouseViews();

  return (
    <article className="sv-container space-y-10 py-12">
      <JsonLd
        data={breadcrumbs(lang, [
          { name: d.siteName, path: "/" },
          { name: x.title, path: PATH },
        ])}
      />
      <PageHead eyebrow={latest ? (lang === "vi" ? latest.quarter : latest.quarter_en) : d.nav.trust} title={x.title} intro={x.intro} />
      <p role="note" className="sv-note">
        <Icon name="info" />
        <span>{latest ? latest.disclaimer[lang] : x.none}</span>
      </p>
      {latest ? <ViewBody v={latest} lang={lang} /> : null}
      {earlier.length ? (
        <section aria-labelledby="archive" className="space-y-3">
          <h2 id="archive" className="t-h3">
            {x.archive}
          </h2>
          {earlier.map((v) => (
            <details key={v.version} id={v.version} className="sv-panel">
              <summary className="cursor-pointer font-medium">
                {lang === "vi" ? v.quarter : v.quarter_en} · {lang === "en" && v.title_en ? v.title_en : v.title}
              </summary>
              <div className="mt-4">
                <ViewBody v={v} lang={lang} />
              </div>
            </details>
          ))}
        </section>
      ) : null}
      <ul className="flex flex-wrap gap-x-6 gap-y-2">
        {["/gia-dinh-thi-truong", "/chi-bao-thi-truong", "/danh-muc-mau"].map((path, i) => (
          <li key={path}>
            <Link href={href(lang, path)}>{x.links[i]}</Link>
          </li>
        ))}
      </ul>
    </article>
  );
}
