import type { Metadata } from "next";
import Link from "next/link";

import { JsonLd, PageHead } from "@/components/Chrome";
import { PlanReport, type ReportPortfolio } from "@/components/PlanReport";
import { Icon } from "@/components/ui";
import { getFundStats, getModelPortfolios, getStressScenarios, getVncma } from "@/lib/api";
import type { StressScenario } from "@/lib/checkup";
import { satelliteOf } from "@/lib/classLinks";
import { classFees } from "@/lib/fees";
import { taxTable } from "@/lib/tax";
import type { Lang } from "@/lib/format";
import { scenarioShift } from "@/lib/goals";
import { href, t } from "@/lib/i18n";
import { breadcrumbs, pageMetadata } from "@/lib/seo";

const PATH = "/bao-cao-ke-hoach";

const TEXT = {
  vi: {
    title: "Báo cáo kế hoạch tài sản",
    intro:
      "Gom mức rủi ro, phân bổ tài sản, khả năng đạt mục tiêu và stress test vào một trang để in hoặc lưu PDF. Mọi con số tính trên trình duyệt của bạn; SoiVí không lưu gì.",
    none: "Chưa có danh mục mẫu được duyệt, nên chưa lập được báo cáo.",
    steps: "Chưa biết mức rủi ro của mình? Làm bảng hỏi trước",
  },
  en: {
    title: "Wealth plan report",
    intro:
      "Your risk level, allocation, chance of reaching a goal and a stress test on one page to print or save as PDF. Every figure is worked out in your browser; SoiVí stores nothing.",
    none: "No model portfolios are approved yet, so no report can be made.",
    steps: "Not sure of your risk level? Take the questionnaire first",
  },
};

export async function generateMetadata({ params }: PageProps<"/[lang]/bao-cao-ke-hoach">): Promise<Metadata> {
  const lang = (await params).lang as Lang;
  return pageMetadata(lang, PATH, TEXT[lang].title, TEXT[lang].intro);
}

export default async function PlanReportPage({ params }: PageProps<"/[lang]/bao-cao-ke-hoach">) {
  const lang = (await params).lang as Lang;
  const d = t(lang);
  const x = TEXT[lang];
  const [models, vncma, stress, funds] = await Promise.all([getModelPortfolios(), getVncma(), getStressScenarios(), getFundStats()]);
  const fees = funds ? classFees(funds.funds, funds.as_of) : null;
  const taxes = vncma ? taxTable(vncma.classes) : null;
  const sat = models?.satellite ?? null;
  const portfolios: ReportPortfolio[] =
    models && vncma
      ? models.portfolios.map((p) => {
          const twin = satelliteOf(p, sat);
          return {
            id: p.id,
            name: lang === "vi" ? p.name : p.name_en,
            expectedReturn: Number(p.expected_return),
            volatility: Number(p.volatility),
            scenarioShift: scenarioShift(p.weights, vncma.classes),
            weights: p.weights.map((w) => ({ asset_class: w.asset_class, percent: w.percent })),
            satellite: twin ? twin.weights.map((w) => ({ asset_class: w.asset_class, percent: w.percent, change: w.change })) : null,
          };
        })
      : [];
  const scenarios: StressScenario[] =
    stress?.scenarios.map((s) => ({
      id: s.id,
      name: lang === "vi" ? s.name : s.name_en,
      start: s.start,
      end: s.end,
      method: s.method,
      shocks: s.shocks.map((k) => ({ asset_class: k.asset_class, percent: k.percent, estimate: k.estimate })),
    })) ?? [];
  const quarter = sat ? ((lang === "vi" ? sat.quarter : sat.quarter_en) ?? sat.house_view) : null;

  return (
    <article className="sv-container space-y-8 py-12">
      <JsonLd
        data={breadcrumbs(lang, [
          { name: d.siteName, path: "/" },
          { name: d.nav.plan, path: "/lap-ke-hoach" },
          { name: x.title, path: PATH },
        ])}
      />
      <div className="no-print space-y-4">
        <PageHead eyebrow={d.nav.plan} title={x.title} intro={x.intro} />
        <p>
          <Link href={href(lang, "/ho-so-rui-ro")}>{x.steps} →</Link>
        </p>
      </div>
      {portfolios.length ? (
        <PlanReport lang={lang} portfolios={portfolios} scenarios={scenarios} inflation={Number(vncma?.macro.pi?.value ?? 4)} quarter={quarter} fees={fees} taxes={taxes} />
      ) : (
        <p role="note" className="sv-note">
          <Icon name="info" />
          <span>{x.none}</span>
        </p>
      )}
    </article>
  );
}
