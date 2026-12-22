import Link from "next/link";

import { className } from "@/lib/classes";
import type { Lang } from "@/lib/format";
import { href } from "@/lib/i18n";
import type { HouseView, MarketIndicators } from "@/lib/types";

/** Homepage block "this quarter's market": the newest SoiVí view (like a CIO letter) and the
 * five indicator lights. Server component; published, approved data only. */

const LIGHT = { green: "#3f9a63", amber: "#d39b2a", red: "#d0573c" } as const;
const MARK = { "1": "▲", "0": "■", "-1": "▼" } as const;

const TEXT = {
  vi: {
    kicker: "Thị trường quý này",
    view: (q: string) => `Góc nhìn SoiVí ${q}`,
    read: "Đọc toàn bộ Góc nhìn",
    soon: "Góc nhìn SoiVí quý đầu tiên sắp phát hành: mỗi quý một lá thư về từng lớp tài sản cho 6–12 tháng tới, viết bởi người, có lý do cho từng nhận định.",
    lights: "Năm chỉ báo thị trường",
    asOf: (p: string) => `Dữ liệu đến ${p}`,
    all: "Xem chỉ báo và cách đọc",
    names: { green: "Thuận lợi", amber: "Trung tính", red: "Cần chú ý" },
    tilts: "Nghiêng tăng ▲ · trung lập ■ · nghiêng giảm ▼",
  },
  en: {
    kicker: "Markets this quarter",
    view: (q: string) => `The SoiVí view, ${q}`,
    read: "Read the full view",
    soon: "The first quarterly SoiVí view is coming: each quarter, a letter on every asset class for the next 6–12 months, written by a person, with a reason for each call.",
    lights: "Five market indicators",
    asOf: (p: string) => `Data to ${p}`,
    all: "See the indicators and how to read them",
    names: { green: "Favourable", amber: "Neutral", red: "Watch" },
    tilts: "Lean up ▲ · neutral ■ · lean down ▼",
  },
};

export function MarketPulse({ lang, view, indicators }: { lang: Lang; view: HouseView | null; indicators: MarketIndicators | null }) {
  const x = TEXT[lang];
  if (!view && !indicators) return null;
  const vi = lang === "vi";
  const title = view ? (vi ? view.title : view.title_en || view.title) : null;
  const summary = view ? (vi ? view.summary : view.summary_en || view.summary).split(/\n\s*\n/)[0] : null;
  return (
    <section aria-labelledby="pulse" className="sv-container py-6">
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="map-card space-y-3">
          <p className="map-hand text-[20px]">{x.kicker}</p>
          {view ? (
            <>
              <h2 id="pulse" className="map-title text-[30px]">
                {x.view(vi ? view.quarter : view.quarter_en)}: {title}
              </h2>
              <p>{summary}</p>
              <ul className="flex flex-wrap gap-x-4 gap-y-1 t-small">
                {view.tilts
                  .filter((t) => t.tilt !== 0)
                  .map((t) => (
                    <li key={t.asset_class}>
                      <span aria-hidden="true">{MARK[String(t.tilt) as "1" | "-1"]}</span> {className(t.asset_class, t.name, lang)}
                    </li>
                  ))}
              </ul>
              <p className="text-xs text-[var(--map-muted)]">{x.tilts}</p>
              <Link href={href(lang, "/goc-nhin-soivi")}>{x.read} →</Link>
            </>
          ) : (
            <>
              <h2 id="pulse" className="map-title text-[30px]">
                {x.view("")}
              </h2>
              <p>{x.soon}</p>
            </>
          )}
        </div>
        {indicators ? (
          <div className="map-card space-y-3">
            <p className="map-hand text-[20px]">{x.lights}</p>
            <ul className="space-y-2">
              {indicators.indicators.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3">
                  <span>{vi ? i.name : i.name_en}</span>
                  <span className="flex shrink-0 items-center gap-2 whitespace-nowrap t-small">
                    <span
                      aria-hidden="true"
                      className="inline-block h-3 w-3 rounded-full"
                      style={{ background: i.light ? LIGHT[i.light] : "transparent", border: i.light ? "none" : "1px solid currentColor" }}
                    />
                    {i.light ? x.names[i.light] : "—"}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-[var(--map-muted)]">{x.asOf(indicators.version)}</p>
            <Link href={href(lang, "/chi-bao-thi-truong")}>{x.all} →</Link>
          </div>
        ) : null}
      </div>
    </section>
  );
}
