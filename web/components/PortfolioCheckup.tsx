"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  checkup,
  fromBalanceSheet,
  GROUPS,
  HOLDING_KINDS,
  LIMITS,
  type Checkup,
  type Group,
  type Holding,
  type HoldingKind,
  type ModelWeights,
  type StressScenario,
  type Warning,
} from "@/lib/checkup";
import { GradualPlan } from "@/components/GradualPlan";
import { PortfolioProperties } from "@/components/PortfolioProperties";
import type { ClassFees } from "@/lib/fees";
import { vnd, type Lang } from "@/lib/format";
import { href } from "@/lib/i18n";
import { preset, PRESET_NAMES, PRESETS, type PresetId } from "@/lib/presets";
import type { ModelStats } from "@/lib/properties";
import type { TaxTable } from "@/lib/tax";

const BALANCE_STORE = "soivi.balance.v1"; // written by /bang-can-doi only when the visitor asks

const TEXT = {
  vi: {
    privacy: "Mọi con số chỉ nằm trên trình duyệt của bạn; SoiVí không lưu và không gửi đi.",
    holdings: "Danh mục đang có",
    kind: "Loại",
    name: "Ghi chú",
    value: "Giá trị hiện nay (đồng)",
    add: "Thêm khoản",
    remove: "Xoá",
    import: "Lấy từ bảng cân đối đã lưu",
    imported: (n: number, skipped: number) =>
      `Đã lấy ${n} khoản từ bảng cân đối${skipped ? `; bỏ qua ${skipped} khoản (nhà đang ở, vốn kinh doanh, khác)` : ""}. Cổ phiếu được tính là vốn hoá lớn; sửa lại nếu cần.`,
    noSaved: "Chưa có bảng cân đối được lưu trên trình duyệt này.",
    preset: "Hoặc thử hồ sơ mẫu",
    presetLoaded: (name: string) => `Đã điền danh mục của hồ sơ mẫu "${name}" (số minh hoạ, không phải người thật); nhà ở và phần vốn doanh nghiệp không tính vào đây.`,
    level: "So với danh mục mẫu",
    variant: "Bản",
    core: "Lõi (dài hạn)",
    run: "Khám danh mục",
    kinds: {
      deposit: "Tiền gửi có kỳ hạn",
      cash: "Tiền mặt, tiền không kỳ hạn",
      bond: "Trái phiếu, quỹ trái phiếu",
      stock_large: "Cổ phiếu lớn, quỹ cổ phiếu, ETF VN30",
      stock_small: "Cổ phiếu vừa và nhỏ",
      gold: "Vàng",
      usd: "Đô la Mỹ",
      foreign: "Quỹ cổ phiếu nước ngoài",
      property: "Bất động sản",
    } satisfies Record<HoldingKind, string>,
    groups: {
      cash: "Tiền gửi, tiền mặt",
      bond: "Trái phiếu",
      eq_large: "Cổ phiếu lớn",
      eq_midsmall: "Cổ phiếu vừa và nhỏ",
      gold: "Vàng",
      usd: "Đô la Mỹ",
      eq_global: "Cổ phiếu nước ngoài",
    } satisfies Record<Group, string>,
    total: "Tổng tài sản",
    liquid: "Phần đầu tư (không gồm bất động sản)",
    property: (p: string) => `Bất động sản: ${p} tổng tài sản, chỉ ghi nhận, không tính vào các phần dưới.`,
    mix: "Cơ cấu",
    equity: "Tỷ trọng cổ phiếu",
    effective: "Mức đa dạng",
    effectiveText: (n: string) => `Tương đương ${n} nhóm tài sản bằng nhau (chỉ số HHI). Càng gần 1, càng dồn vào một chỗ.`,
    warnings: "Điểm cần xem lại",
    fine: "Không thấy điểm tập trung nào vượt ngưỡng.",
    warn: (w: Warning, g: Record<Group, string>): string => {
      switch (w.kind) {
        case "group":
          return `${g[w.group]} chiếm ${String(w.percent).replace(".", ",")}% phần đầu tư (ngưỡng ${LIMITS.group}%).`;
        case "holding":
          return `Một khoản${w.name ? ` (${w.name})` : ""} chiếm ${String(w.percent).replace(".", ",")}% phần đầu tư (ngưỡng ${LIMITS.holding}%). Một cổ phiếu hay một quỹ có thể giảm mạnh hơn cả thị trường.`;
        case "property":
          return `Bất động sản chiếm ${String(w.percent).replace(".", ",")}% tổng tài sản (ngưỡng ${LIMITS.property}%): khó bán nhanh khi cần tiền.`;
        case "cash":
          return `Tiền gửi và tiền mặt chiếm ${String(w.percent).replace(".", ",")}% phần đầu tư, nhiều hơn mức hồ sơ rủi ro của bạn cần (ngưỡng ${LIMITS.cash}%). Với mục tiêu dài hạn, lạm phát có thể ăn mòn phần này.`;
        case "empty":
          return "Chưa có khoản đầu tư nào ngoài bất động sản.";
      }
    },
    drift: "Lệch so với danh mục mẫu",
    driftNote: `Khoảng lệch từ ${LIMITS.drift} điểm % trở lên được đánh dấu. Danh mục mẫu gộp tiền gửi với tiền mặt, trái phiếu chính phủ với doanh nghiệp.`,
    group: "Nhóm",
    yours: "Của bạn",
    model: "Mẫu",
    gap: "Lệch",
    stress: "Nếu một năm xấu lặp lại",
    stressNote:
      "Thay đổi của phần đầu tư nếu mỗi nhóm tài sản đi đúng như trong giai đoạn đó, tính bằng đồng. Không tính bất động sản. Phần “có số liệu” cho biết bao nhiêu phần danh mục có con số cho giai đoạn đó; phần còn lại được coi như không đổi.",
    scenario: "Giai đoạn",
    change: "Thay đổi",
    percent: "%",
    covered: "Có số liệu",
    modelCol: "Danh mục mẫu",
    estimate: "ước tính",
    noStress: "Chưa có kịch bản stress được duyệt, nên chưa tính được phần này.",
    sheet: "Lập bảng cân đối đầy đủ",
    quiz: "Chưa biết mức rủi ro? Làm bảng hỏi hồ sơ rủi ro",
  },
  en: {
    privacy: "Every figure stays in your browser; SoiVí neither stores nor sends it.",
    holdings: "What you hold",
    kind: "Kind",
    name: "Note",
    value: "Value today (VND)",
    add: "Add a holding",
    remove: "Remove",
    import: "Take from my saved balance sheet",
    imported: (n: number, skipped: number) =>
      `Took ${n} holdings from the balance sheet${skipped ? `; left out ${skipped} (home, business stake, other)` : ""}. Stocks are taken as large caps; change them if needed.`,
    noSaved: "No balance sheet is saved in this browser.",
    preset: "Or try a sample household",
    presetLoaded: (name: string) => `Filled in the holdings of the sample "${name}" (illustrative figures, not a real person); the home and business stakes are not counted here.`,
    level: "Compare with the model portfolio",
    variant: "Version",
    core: "Core (long term)",
    run: "Check up",
    kinds: {
      deposit: "Term deposits",
      cash: "Cash, demand deposits",
      bond: "Bonds, bond funds",
      stock_large: "Large-cap stocks, equity funds, VN30 ETFs",
      stock_small: "Mid and small-cap stocks",
      gold: "Gold",
      usd: "US dollars",
      foreign: "Foreign equity funds",
      property: "Property",
    } satisfies Record<HoldingKind, string>,
    groups: {
      cash: "Deposits, cash",
      bond: "Bonds",
      eq_large: "Large-cap stocks",
      eq_midsmall: "Mid and small caps",
      gold: "Gold",
      usd: "US dollars",
      eq_global: "Foreign equities",
    } satisfies Record<Group, string>,
    total: "Total assets",
    liquid: "Invested part (without property)",
    property: (p: string) => `Property: ${p} of total assets, recorded only, left out below.`,
    mix: "Mix",
    equity: "Share in equities",
    effective: "Diversification",
    effectiveText: (n: string) => `Worth ${n} equal asset groups (HHI). The closer to 1, the more it sits in one place.`,
    warnings: "Points to review",
    fine: "No concentration above the thresholds.",
    warn: (w: Warning, g: Record<Group, string>): string => {
      switch (w.kind) {
        case "group":
          return `${g[w.group]} is ${w.percent}% of the invested part (threshold ${LIMITS.group}%).`;
        case "holding":
          return `One holding${w.name ? ` (${w.name})` : ""} is ${w.percent}% of the invested part (threshold ${LIMITS.holding}%). One stock or fund can fall further than the market.`;
        case "property":
          return `Property is ${w.percent}% of total assets (threshold ${LIMITS.property}%): hard to sell fast when you need cash.`;
        case "cash":
          return `Deposits and cash are ${w.percent}% of the invested part, more than your risk profile needs (threshold ${LIMITS.cash}%). Over long horizons inflation can eat into it.`;
        case "empty":
          return "Nothing invested outside property yet.";
      }
    },
    drift: "Drift from the model portfolio",
    driftNote: `Gaps of ${LIMITS.drift} percentage points or more are marked. The model folds deposits with cash, and government with corporate bonds.`,
    group: "Group",
    yours: "Yours",
    model: "Model",
    gap: "Gap",
    stress: "If a bad year came back",
    stressNote:
      "The change in the invested part if each asset group moved as it did in that period, in VND. Property is left out. “With data” is the share of the portfolio that has a figure for that period; the rest is taken as unchanged.",
    scenario: "Period",
    change: "Change",
    percent: "%",
    covered: "With data",
    modelCol: "Model portfolio",
    estimate: "estimate",
    noStress: "No stress scenarios have been approved yet, so this part cannot be calculated.",
    sheet: "Build a full balance sheet",
    quiz: "Not sure of your risk level? Take the risk questionnaire",
  },
};

type Row = { kind: HoldingKind; name: string; value: string };

const digits = (text: string) => text.replace(/\D/g, "").slice(0, 15);
const fmt = (text: string, lang: Lang) => (text ? Number(text).toLocaleString(lang === "vi" ? "vi-VN" : "en-GB") : "");
const signed = (n: number, lang: Lang, digitsAfter = 1) =>
  `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toLocaleString(lang === "vi" ? "vi-VN" : "en-GB", {
    minimumFractionDigits: digitsAfter,
    maximumFractionDigits: digitsAfter,
  })}`;
const share = (n: number, lang: Lang) => `${n.toLocaleString(lang === "vi" ? "vi-VN" : "en-GB", { maximumFractionDigits: 1 })}%`;

function example(lang: Lang): Row[] {
  const vi = lang === "vi";
  return [
    { kind: "deposit", name: vi ? "Sổ tiết kiệm" : "Savings book", value: "300000000" },
    { kind: "stock_large", name: vi ? "Cổ phiếu ngân hàng" : "Bank shares", value: "450000000" },
    { kind: "stock_small", name: "", value: "150000000" },
    { kind: "gold", name: vi ? "Vàng miếng" : "Gold bars", value: "100000000" },
  ];
}

export function PortfolioCheckup({
  lang,
  models,
  satellites = [],
  satelliteLabel = null,
  scenarios,
  release,
  extras = null,
}: {
  lang: Lang;
  models: ModelWeights[];
  // The same portfolios leaning with the quarterly SoiVí view (F4), in the same order.
  satellites?: ModelWeights[];
  satelliteLabel?: string | null;
  scenarios: StressScenario[];
  release: string | null;
  // For the four properties: Core model stats, VNCMA class returns, fund fees and tax.
  extras?: { models: ModelStats[]; returns: Record<string, number>; fees: ClassFees | null; taxes: TaxTable | null } | null;
}) {
  const x = TEXT[lang];
  const [rows, setRows] = useState<Row[]>(() => example(lang));
  const [level, setLevel] = useState(Math.min(3, Math.max(1, models.length)));
  const [variant, setVariant] = useState<"core" | "satellite">("core");
  const [used, setUsed] = useState<ModelWeights | null>(null); // the model the result compares with
  const pick = (n: number) => (variant === "satellite" && satellites.length ? satellites : models)[n - 1] ?? null;
  const [result, setResult] = useState<Checkup | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // ?level= from the risk questionnaire.
  useEffect(() => {
    const given = Number(new URLSearchParams(window.location.search).get("level"));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (given >= 1 && given <= models.length) setLevel(given);
  }, [models.length]);

  const setRow = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  function importSheet() {
    let raw: unknown = null;
    try {
      const text = window.localStorage.getItem(BALANCE_STORE);
      raw = text ? JSON.parse(text) : null;
    } catch {
      raw = null;
    }
    const { holdings, skipped } = fromBalanceSheet(raw);
    if (!holdings.length) {
      setMessage(x.noSaved);
      return;
    }
    setRows(holdings.map((h) => ({ kind: h.kind, name: h.name, value: String(h.value) })));
    setResult(null);
    setMessage(x.imported(holdings.length, skipped));
  }

  function loadPreset(id: PresetId) {
    const p = preset(id, lang);
    const { holdings } = fromBalanceSheet({ assets: p.assets });
    setRows(holdings.map((h) => ({ kind: h.kind, name: h.name, value: String(h.value) })));
    setLevel(Math.min(Number(p.level), Math.max(1, models.length)));
    setResult(null);
    setMessage(x.presetLoaded(PRESET_NAMES[lang][id]));
  }

  function run(event: React.FormEvent) {
    event.preventDefault();
    const holdings: Holding[] = rows.map((r) => ({ kind: r.kind, name: r.name.trim(), value: Number(r.value) || 0 }));
    setUsed(pick(level));
    setResult(checkup(holdings, scenarios, pick(level), level));
  }

  const model = used;
  return (
    <div className="space-y-8">
      <form onSubmit={run} className="space-y-6">
        <p role="note" className="sv-note">
          <span>{x.privacy}</span>
        </p>
        <section className="sv-panel space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="t-h3">{x.holdings}</h2>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="sv-btn sv-btn--secondary sv-btn--sm" onClick={importSheet}>
                {x.import}
              </button>
              <select
                aria-label={x.preset}
                className="sv-input"
                style={{ minHeight: 40, width: "auto", fontSize: 14 }}
                value=""
                onChange={(e) => e.target.value && loadPreset(e.target.value as PresetId)}
              >
                <option value="">{x.preset}</option>
                {PRESETS.map((id) => (
                  <option key={id} value={id}>
                    {PRESET_NAMES[lang][id]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {message ? (
            <p className="t-small text-muted" aria-live="polite">
              {message}
            </p>
          ) : null}
          {rows.map((r, i) => (
            <div key={i} className="grid items-end gap-3 md:grid-cols-[1.8fr_1.4fr_1.4fr_auto]">
              <label className="sv-field">
                {x.kind}
                <select value={r.kind} onChange={(e) => setRow(i, { kind: e.target.value as HoldingKind })}>
                  {HOLDING_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {x.kinds[k]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sv-field">
                {x.name}
                <input value={r.name} maxLength={40} onChange={(e) => setRow(i, { name: e.target.value })} />
              </label>
              <label className="sv-field">
                {x.value}
                <input inputMode="numeric" value={fmt(r.value, lang)} onChange={(e) => setRow(i, { value: digits(e.target.value) })} />
              </label>
              <button type="button" className="sv-btn sv-btn--secondary" onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                {x.remove}
              </button>
            </div>
          ))}
          {rows.length < 20 ? (
            <button type="button" className="sv-btn sv-btn--secondary" onClick={() => setRows([...rows, { kind: "deposit", name: "", value: "" }])}>
              {x.add}
            </button>
          ) : null}
        </section>
        <div className="flex flex-wrap items-end gap-4">
          {models.length ? (
            <label className="sv-field min-w-[16rem]">
              {x.level}
              <select value={level} onChange={(e) => setLevel(Number(e.target.value))}>
                {models.map((m, i) => (
                  <option key={m.id} value={i + 1}>
                    {i + 1}. {m.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {models.length && satellites.length && satelliteLabel ? (
            <label className="sv-field min-w-[14rem]">
              {x.variant}
              <select value={variant} onChange={(e) => setVariant(e.target.value as "core" | "satellite")}>
                <option value="core">{x.core}</option>
                <option value="satellite">{satelliteLabel}</option>
              </select>
            </label>
          ) : null}
          <button className="sv-btn sv-btn--primary">{x.run}</button>
        </div>
      </form>

      {result ? (
        <section aria-labelledby="checkup-result" className="space-y-8" aria-live="polite">
          <h2 id="checkup-result" className="sr-only">
            {x.run}
          </h2>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="sv-panel space-y-1">
              <p className="t-small text-muted">{x.total}</p>
              <p className="t-h3 tabular-nums">{vnd(result.total, lang)}</p>
            </div>
            <div className="sv-panel space-y-1">
              <p className="t-small text-muted">{x.liquid}</p>
              <p className="t-h3 tabular-nums">{vnd(result.liquid, lang)}</p>
            </div>
            <div className="sv-panel space-y-1">
              <p className="t-small text-muted">{x.effective}</p>
              <p className="t-h3 tabular-nums">{result.effective ? result.effective.toLocaleString(lang === "vi" ? "vi-VN" : "en-GB", { maximumFractionDigits: 1 }) : "—"}</p>
              <p className="t-small text-muted">
                {x.effectiveText(result.effective.toLocaleString(lang === "vi" ? "vi-VN" : "en-GB", { maximumFractionDigits: 1 }))}
              </p>
            </div>
          </div>
          {result.property ? <p className="t-small text-muted">{x.property(share(result.propertyShare, lang))}</p> : null}

          {result.liquid ? (
            <div className="space-y-2">
              <h3 className="t-h3">{x.mix}</h3>
              <div className="flex h-4 w-full overflow-hidden rounded-full border border-[var(--line)]" role="img" aria-label={x.mix}>
                {GROUPS.filter((g) => result.groups[g] > 0).map((g, i) => (
                  <span key={g} style={{ width: `${result.groups[g]}%`, background: `var(--series-${i + 1})` }} title={`${x.groups[g]} ${share(result.groups[g], lang)}`} />
                ))}
              </div>
              <ul className="flex flex-wrap gap-x-5 gap-y-1 t-small">
                {GROUPS.filter((g) => result.groups[g] > 0).map((g, i) => (
                  <li key={g} className="flex items-center gap-1.5">
                    <span aria-hidden="true" className="inline-block size-2.5 rounded-full" style={{ background: `var(--series-${i + 1})` }} />
                    {x.groups[g]} <span className="tabular-nums text-muted">{share(result.groups[g], lang)}</span>
                  </li>
                ))}
                <li className="text-muted">
                  {x.equity}: <span className="tabular-nums">{share(result.equity, lang)}</span>
                </li>
              </ul>
            </div>
          ) : null}

          <div className="space-y-2">
            <h3 className="t-h3">{x.warnings}</h3>
            {result.warnings.length ? (
              <ul className="space-y-2">
                {result.warnings.map((w, i) => (
                  <li key={i} className="sv-note">
                    <span>{x.warn(w, x.groups)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>{x.fine}</p>
            )}
          </div>

          {result.drift && model ? (
            <div className="space-y-2">
              <h3 className="t-h3">
                {x.drift}: {model.name}
              </h3>
              <div className="sv-table-wrap">
                <table className="sv-table">
                  <thead>
                    <tr>
                      <th scope="col">{x.group}</th>
                      <th scope="col" className="sv-num">{x.yours}</th>
                      <th scope="col" className="sv-num">{x.model}</th>
                      <th scope="col" className="sv-num">{x.gap}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.drift
                      .filter((d) => d.yours || d.model)
                      .map((d) => (
                        <tr key={d.group}>
                          <th scope="row">{x.groups[d.group]}</th>
                          <td className="sv-num">{share(d.yours, lang)}</td>
                          <td className="sv-num">{share(d.model, lang)}</td>
                          <td className="sv-num">{d.flag ? <b className="text-[var(--danger)]">{signed(d.gap, lang)}</b> : signed(d.gap, lang)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              <p className="t-small text-muted">{x.driftNote}</p>
            </div>
          ) : null}

          {extras && result.liquid ? <PortfolioProperties lang={lang} result={result} {...extras} /> : null}

          {result.drift && model && result.liquid ? (
            <GradualPlan key={`${model.id}-${result.liquid}`} lang={lang} groups={result.groups} liquid={result.liquid} model={model} names={x.groups} />
          ) : null}

          <div className="space-y-2">
            <h3 className="t-h3">{x.stress}</h3>
            {result.stress.length ? (
              <>
                <div className="sv-table-wrap">
                  <table className="sv-table">
                    <thead>
                      <tr>
                        <th scope="col">{x.scenario}</th>
                        <th scope="col" className="sv-num">{x.change}</th>
                        <th scope="col" className="sv-num">{x.percent}</th>
                        <th scope="col" className="sv-num">{x.covered}</th>
                        {model ? <th scope="col" className="sv-num">{x.modelCol}</th> : null}
                      </tr>
                    </thead>
                    <tbody>
                      {result.stress.map((s) => (
                        <tr key={s.id}>
                          <th scope="row">
                            {s.name}
                            {s.estimate ? <span className="sv-badge sv-badge--warn ml-2">{x.estimate}</span> : null}
                          </th>
                          <td className="sv-num">
                            {s.change < 0 ? "−" : s.change > 0 ? "+" : ""}
                            {vnd(Math.abs(Math.round(s.change)), lang)}
                          </td>
                          <td className="sv-num">{signed(s.percent, lang)}%</td>
                          <td className="sv-num">{share(s.covered, lang)}</td>
                          {model ? (
                            <td className="sv-num">
                              {s.model ? `${signed(s.model.percent, lang)}% (${share(s.model.covered, lang)})` : "—"}
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="t-small text-muted">
                  {x.stressNote}
                  {release ? ` VNCMA ${release}.` : ""}
                </p>
              </>
            ) : (
              <p>{result.liquid ? x.noStress : "—"}</p>
            )}
          </div>

          <p className="flex flex-wrap gap-4">
            <Link href={href(lang, "/bang-can-doi")}>{x.sheet}</Link>
            <Link href={href(lang, "/ho-so-rui-ro")}>{x.quiz}</Link>
          </p>
        </section>
      ) : null}
    </div>
  );
}
