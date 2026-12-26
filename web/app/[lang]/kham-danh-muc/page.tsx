import type { Metadata } from "next";
import Link from "next/link";

import { JsonLd, PageHead } from "@/components/Chrome";
import { PortfolioCheckup } from "@/components/PortfolioCheckup";
import { Icon } from "@/components/ui";
import { getFundStats, getModelPortfolios, getStressScenarios, getVncma } from "@/lib/api";
import type { ModelWeights, StressScenario } from "@/lib/checkup";
import { classFees } from "@/lib/fees";
import { date, type Lang } from "@/lib/format";
import { href, t } from "@/lib/i18n";
import type { ModelStats } from "@/lib/properties";
import { taxTable } from "@/lib/tax";
import { breadcrumbs, pageMetadata } from "@/lib/seo";

const PATH = "/kham-danh-muc";

const TEXT = {
  vi: {
    title: "Khám danh mục đầu tư",
    intro:
      "Nhập những gì bạn đang có để xem danh mục dồn vào đâu, lệch bao xa so với danh mục mẫu hợp với bạn, và có thể giảm bao nhiêu nếu một năm xấu như 2008, 2011 hay 2022 lặp lại.",
    disclaimer: "Công cụ học tập, không phải lời khuyên đầu tư cho cá nhân bạn.",
    none: "Chưa có danh mục mẫu được duyệt, nên phần so sánh chưa có. Bạn vẫn xem được cơ cấu và mức tập trung.",
    scenarios: "Kịch bản lịch sử đang dùng",
    approved: (v: string, who: string, when: string) => `Bộ kịch bản v${v}, duyệt bởi ${who} ngày ${when}.`,
    class: "Lớp tài sản",
    shock: "Thay đổi trong giai đoạn",
    source: "Nguồn",
    data: "Dữ liệu tháng của SoiVí",
    estimate: "ước tính",
    noFigure: "không có số liệu",
    names: {
      cash_vnd: "Tiền gửi VND",
      gov_bond: "Trái phiếu chính phủ",
      corp_bond: "Trái phiếu doanh nghiệp",
      eq_large: "Cổ phiếu vốn hoá lớn",
      eq_midsmall: "Cổ phiếu vừa và nhỏ",
      gold: "Vàng",
      usd: "Đô la Mỹ",
      eq_global: "Cổ phiếu toàn cầu",
      real_estate: "Bất động sản",
    } as Record<string, string>,
    links: ["Bảng cân đối kinh tế", "Danh mục mẫu", "Hồ sơ rủi ro"],
  },
  en: {
    title: "Portfolio check-up",
    intro:
      "Enter what you hold to see where it is concentrated, how far it drifts from the model portfolio that suits you, and how much it could fall if a bad year like 2008, 2011 or 2022 came back.",
    disclaimer: "A learning tool, not personal investment advice.",
    none: "No model portfolios have been approved yet, so there is nothing to compare with. The mix and concentration still work.",
    scenarios: "Historical scenarios in use",
    approved: (v: string, who: string, when: string) => `Scenario set v${v}, approved by ${who} on ${when}.`,
    class: "Asset class",
    shock: "Change over the period",
    source: "Source",
    data: "SoiVí monthly data",
    estimate: "estimate",
    noFigure: "no figure",
    names: {
      cash_vnd: "VND deposits",
      gov_bond: "Government bonds",
      corp_bond: "Corporate bonds",
      eq_large: "Large-cap stocks",
      eq_midsmall: "Mid and small caps",
      gold: "Gold",
      usd: "US dollar",
      eq_global: "Global equities",
      real_estate: "Property",
    } as Record<string, string>,
    links: ["Economic balance sheet", "Model portfolios", "Risk profile"],
  },
};

export async function generateMetadata({ params }: PageProps<"/[lang]/kham-danh-muc">): Promise<Metadata> {
  const lang = (await params).lang as Lang;
  return pageMetadata(lang, PATH, TEXT[lang].title, TEXT[lang].intro);
}

export default async function CheckupPage({ params }: PageProps<"/[lang]/kham-danh-muc">) {
  const lang = (await params).lang as Lang;
  const d = t(lang);
  const x = TEXT[lang];
  const [models, stress, vncma, funds] = await Promise.all([getModelPortfolios(), getStressScenarios(), getVncma(), getFundStats()]);
  const mixes: ModelWeights[] =
    models?.portfolios.map((p) => ({
      id: p.id,
      name: lang === "vi" ? p.name : p.name_en,
      weights: p.weights.map((w) => ({ asset_class: w.asset_class, percent: w.percent })),
    })) ?? [];
  const stats: ModelStats[] =
    models?.portfolios.map((p, i) => ({ ...mixes[i], expectedReturn: Number(p.expected_return), volatility: Number(p.volatility) })) ?? [];
  const extras = vncma
    ? {
        models: stats,
        returns: Object.fromEntries(vncma.classes.map((c) => [c.id, Number(c.expected_return)])),
        fees: funds ? classFees(funds.funds, funds.as_of) : null,
        taxes: taxTable(vncma.classes),
      }
    : null;
  const sat = models?.satellite ?? null;
  const quarter = sat ? ((lang === "vi" ? sat.quarter : sat.quarter_en) ?? sat.house_view) : null;
  const satellites: ModelWeights[] =
    sat?.portfolios.map((p) => ({
      id: p.id,
      name: `${lang === "vi" ? p.name : p.name_en} (${lang === "vi" ? "Vệ tinh" : "Satellite"} ${quarter})`,
      weights: p.weights.map((w) => ({ asset_class: w.asset_class, percent: w.percent })),
    })) ?? [];
  const scenarios: StressScenario[] =
    stress?.scenarios.map((s) => ({
      id: s.id,
      name: lang === "vi" ? s.name : s.name_en,
      start: s.start,
      end: s.end,
      method: s.method,
      shocks: s.shocks.map((k) => ({ asset_class: k.asset_class, percent: k.percent, estimate: k.estimate })),
    })) ?? [];

  return (
    <article className="sv-container space-y-10 py-12">
      <JsonLd
        data={breadcrumbs(lang, [
          { name: d.siteName, path: "/" },
          { name: x.title, path: PATH },
        ])}
      />
      <PageHead eyebrow={d.nav.vncma} title={x.title} intro={x.intro} />
      <p role="note" className="sv-note">
        <Icon name="info" />
        <span>{mixes.length ? (stress?.disclaimer[lang] ?? x.disclaimer) : x.none}</span>
      </p>
      <PortfolioCheckup
        lang={lang}
        models={mixes}
        satellites={satellites}
        satelliteLabel={quarter ? (lang === "vi" ? `Vệ tinh, theo Góc nhìn ${quarter}` : `Satellite, SoiVí view ${quarter}`) : null}
        scenarios={scenarios} release={stress?.release ?? vncma?.version ?? null} extras={extras} />

      {stress ? (
        <section aria-labelledby="scenarios" className="space-y-4">
          <h2 id="scenarios" className="t-h3">
            {x.scenarios}
          </h2>
          <p className="t-small text-muted">{x.approved(stress.version, stress.approved_by, date(stress.approved_at, lang))}</p>
          {stress.scenarios.map((s) => (
            <details key={s.id} className="sv-panel">
              <summary className="cursor-pointer font-medium">
                {lang === "vi" ? s.name : s.name_en} · {s.start} → {s.end}
              </summary>
              {s.note && lang === "vi" ? <p className="mt-2 t-small text-muted">{s.note}</p> : null}
              <div className="sv-table-wrap mt-3">
                <table className="sv-table">
                  <thead>
                    <tr>
                      <th scope="col">{x.class}</th>
                      <th scope="col" className="sv-num">{x.shock}</th>
                      <th scope="col">{x.source}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.shocks.map((k) => (
                      <tr key={k.asset_class}>
                        <th scope="row">{x.names[k.asset_class] ?? k.asset_class}</th>
                        <td className="sv-num">{k.percent !== null ? `${Number(k.percent).toLocaleString(lang === "vi" ? "vi-VN" : "en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%` : x.noFigure}</td>
                        <td className="t-small">
                          {k.percent === null ? (
                            <span className="text-muted">{lang === "vi" ? k.note : ""}</span>
                          ) : k.estimate && k.source ? (
                            <>
                              <span className="sv-badge sv-badge--warn mr-2">{x.estimate}</span>
                              <a href={k.source} rel="noopener noreferrer" target="_blank">
                                {new URL(k.source).hostname}
                              </a>
                              {k.retrieved ? <span className="text-muted"> · {date(k.retrieved, lang)}</span> : null}
                            </>
                          ) : (
                            <span className="text-muted">
                              {x.data}
                              {k.note && lang === "vi" ? ` · ${k.note}` : ""}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          ))}
        </section>
      ) : null}

      <ul className="flex flex-wrap gap-x-6 gap-y-2">
        {["/bang-can-doi", "/danh-muc-mau", "/ho-so-rui-ro"].map((path, i) => (
          <li key={path}>
            <Link href={href(lang, path)}>{x.links[i]}</Link>
          </li>
        ))}
      </ul>
    </article>
  );
}
