"""Market indicators (Phase 2, F5; DECISIONS 2026-12-22): pure functions, no database.

For each indicator in `data/indicators/config.yaml`: the latest monthly value, its percentile in
its own history window, a band (low / middle / high), a light, and a sentence from a template.
No LLM. Only the value, percentile and light are published, never the series (vnstock licence).

Percentile: 100 x (values below + half the values equal) / values in the window, the window
being the last `history_months` months up to and including the latest value.
Floats are used inside; published numbers are decimal strings.
"""

import hashlib
import math
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import pandas as pd
import yaml

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_PATH = ROOT / "data" / "indicators" / "config.yaml"

KINDS = ("level", "change_12m", "real_rate")
UNITS = ("pct", "pp", "ratio")
LIGHTS = ("green", "amber", "red")
BANDS = ("low", "middle", "high")
PLACEHOLDERS = ("{value}", "{percentile}", "{years}", "{period}")

DISCLAIMER_VI = (
    "Chỉ báo mô tả vị trí của từng con số so với lịch sử của chính nó, không phải dự báo, cũng "
    "không phải lời khuyên mua hay bán cho cá nhân bạn. Đèn nhìn từ góc người gửi tiết kiệm và "
    "nhà đầu tư dài hạn."
)
DISCLAIMER_EN = (
    "Each indicator shows where a figure sits against its own history. Not a forecast and not "
    "personal advice to buy or sell. Lights are read from the point of view of a saver or a "
    "long-term investor."
)


class IndicatorError(ValueError):
    """A malformed config or an approval that cannot go ahead."""


@dataclass(frozen=True)
class Indicator:
    id: str
    name_vi: str
    name_en: str
    kind: str
    series: str
    unit: str
    history_months: int
    min_history: int
    lights: tuple[str, str, str]
    source_vi: str
    source_en: str
    source_url: str
    text_vi: Mapping[str, str]
    text_en: Mapping[str, str]
    note_vi: str = ""
    note_en: str = ""


@dataclass(frozen=True)
class IndicatorConfig:
    version: str
    bands: tuple[float, float]
    stale_months: int
    indicators: tuple[Indicator, ...]
    sha256: str


def _text(raw: Any, where: str, required: bool = True) -> str:
    if raw is None and not required:
        return ""
    if not isinstance(raw, str) or not raw.strip():
        raise IndicatorError(f"{where}: needs text")
    return " ".join(raw.split())


def _int(raw: Any, where: str, low: int) -> int:
    if isinstance(raw, bool) or not isinstance(raw, int) or raw < low:
        raise IndicatorError(f"{where}: needs a whole number >= {low}")
    return raw


def _templates(raw: Any, where: str) -> dict[str, str]:
    if not isinstance(raw, Mapping) or set(raw) != set(BANDS):
        raise IndicatorError(f"{where}: needs exactly {BANDS}")
    out = {}
    for band in BANDS:
        text = _text(raw[band], f"{where}.{band}")
        try:
            text.format(value="", percentile="", years="", period="")
        except (KeyError, IndexError, ValueError) as exc:
            raise IndicatorError(f"{where}.{band}: unknown placeholder ({exc})") from exc
        out[band] = text
    return out


def parse_config(doc: Mapping[str, Any], text: str = "") -> IndicatorConfig:
    version = doc.get("version")
    version = _text(str(version) if isinstance(version, int | float | str) else None, "version")
    bands = doc.get("bands")
    if (
        not isinstance(bands, list)
        or len(bands) != 2
        or not all(isinstance(b, int | float) and not isinstance(b, bool) for b in bands)
        or not 0 < bands[0] < bands[1] < 100
    ):
        raise IndicatorError("bands: two percentiles, 0 < low < high < 100")
    stale = _int(doc.get("stale_months"), "stale_months", 0)
    raw = doc.get("indicators")
    if not isinstance(raw, list) or not raw:
        raise IndicatorError("indicators: needs at least one")
    seen: set[str] = set()
    items = []
    for i, r in enumerate(raw):
        if not isinstance(r, Mapping):
            raise IndicatorError(f"indicator {i}: not a mapping")
        iid = _text(r.get("id"), f"indicator {i}.id")
        where = f"indicator {iid}"
        if iid in seen:
            raise IndicatorError(f"{where}: duplicate id")
        seen.add(iid)
        if r.get("kind") not in KINDS:
            raise IndicatorError(f"{where}: kind must be one of {KINDS}")
        if r.get("unit") not in UNITS:
            raise IndicatorError(f"{where}: unit must be one of {UNITS}")
        lights = r.get("lights")
        if not isinstance(lights, list) or len(lights) != 3 or any(x not in LIGHTS for x in lights):
            raise IndicatorError(f"{where}: lights needs three of {LIGHTS} (low, middle, high)")
        url = _text(r.get("source_url"), f"{where}.source_url")
        if not url.startswith(("https://", "http://")):
            raise IndicatorError(f"{where}: source_url must be a URL")
        history = _int(r.get("history_months"), f"{where}.history_months", 12)
        minimum = _int(r.get("min_history"), f"{where}.min_history", 12)
        if minimum > history:
            raise IndicatorError(f"{where}: min_history exceeds history_months")
        items.append(
            Indicator(
                id=iid,
                name_vi=_text(r.get("name_vi"), f"{where}.name_vi"),
                name_en=_text(r.get("name_en"), f"{where}.name_en"),
                kind=str(r["kind"]),
                series=_text(r.get("series"), f"{where}.series"),
                unit=str(r["unit"]),
                history_months=history,
                min_history=minimum,
                lights=(str(lights[0]), str(lights[1]), str(lights[2])),
                source_vi=_text(r.get("source_vi"), f"{where}.source_vi"),
                source_en=_text(r.get("source_en"), f"{where}.source_en"),
                source_url=url,
                text_vi=_templates(r.get("text_vi"), f"{where}.text_vi"),
                text_en=_templates(r.get("text_en"), f"{where}.text_en"),
                note_vi=_text(r.get("note_vi"), f"{where}.note_vi", required=False),
                note_en=_text(r.get("note_en"), f"{where}.note_en", required=False),
            )
        )
    digest = hashlib.sha256(
        (text or yaml.safe_dump(dict(doc), sort_keys=True)).encode()
    ).hexdigest()
    return IndicatorConfig(
        version=version,
        bands=(float(bands[0]), float(bands[1])),
        stale_months=stale,
        indicators=tuple(items),
        sha256=digest,
    )


def load_config(path: Path = DEFAULT_PATH) -> IndicatorConfig:
    text = path.read_text("utf-8")
    return parse_config(yaml.safe_load(text) or {}, text)


# --------------------------------------------------------------------------- arithmetic


def monthly(series: pd.Series) -> pd.Series:
    """Values on month ends, sorted, without gaps filled."""
    s = series.dropna().astype(float)
    s.index = pd.DatetimeIndex(s.index).to_period("M").to_timestamp("M")
    return s[~s.index.duplicated(keep="last")].sort_index()


def change_12m(levels: pd.Series) -> pd.Series:
    """Percent change against the same month a year earlier; months without that value drop."""
    s = monthly(levels)
    prior = s.copy()
    prior.index = prior.index + pd.offsets.MonthEnd(12)
    joined = pd.concat([s, prior], axis=1, join="inner").dropna()
    return 100 * (joined.iloc[:, 0] / joined.iloc[:, 1] - 1)


def real_rate(deposit_pct: pd.Series, cpi_yoy: pd.Series) -> pd.Series:
    """12-month deposit rate minus CPI year on year, percentage points, on common months."""
    joined = pd.concat([monthly(deposit_pct), monthly(cpi_yoy)], axis=1, join="inner").dropna()
    return joined.iloc[:, 0] - joined.iloc[:, 1]


def percentile(history: pd.Series, value: float) -> float:
    """Mid-rank percentile of `value` in `history` (which includes it)."""
    values = history.dropna().to_numpy(dtype=float)
    if not len(values):
        raise ValueError("empty history")
    below = float((values < value).sum())
    equal = float((values == value).sum())
    return 100 * (below + equal / 2) / len(values)


def band_of(pct: float, bands: tuple[float, float]) -> str:
    if pct < bands[0]:
        return "low"
    if pct > bands[1]:
        return "high"
    return "middle"


def formatted(value: float, unit: str, lang: str) -> str:
    """The value as the page and the sentence show it."""
    digits = 1 if unit == "ratio" else 2
    text = f"{value:,.{digits}f}"
    if lang == "vi":
        text = text.replace(",", " ").replace(".", ",").replace(" ", ".")
    if unit == "ratio":
        return f"{text} lần" if lang == "vi" else f"{text}x"
    if unit == "pp":
        return f"{text} điểm %" if lang == "vi" else f"{text} pp"
    return f"{text}%"


def _years(months: int) -> str:
    """Whole years for the sentence ("the past 9 years"); the exact window is shown beside it."""
    return str(max(1, round(months / 12)))


def _period(ts: pd.Timestamp) -> str:
    return f"{ts.year:04d}-{ts.month:02d}"


def series_for(ind: Indicator, obs: Mapping[str, pd.Series], deposit_12m: pd.Series) -> pd.Series:
    raw = obs.get(ind.series)
    if raw is None or raw.dropna().empty:
        return pd.Series(dtype=float)
    if ind.kind == "level":
        return monthly(raw)
    if ind.kind == "change_12m":
        return change_12m(raw)
    return real_rate(deposit_12m, raw)


def evaluate(
    ind: Indicator, values: pd.Series, bands: tuple[float, float], current_override: float | None
) -> dict[str, Any]:
    """One indicator (JSON-ready). `current_override` replaces the latest value (real rate: the
    approved savings rate of that month instead of the spliced history)."""
    row: dict[str, Any] = {
        "id": ind.id,
        "name": ind.name_vi,
        "name_en": ind.name_en,
        "unit": ind.unit,
        "value": None,
        "period": None,
        "percentile": None,
        "history": None,
        "band": None,
        "light": None,
        "text": None,
        "text_en": None,
        "source": ind.source_vi,
        "source_en": ind.source_en,
        "source_url": ind.source_url,
        "series": ind.series,
        "note": ind.note_vi,
        "note_en": ind.note_en,
    }
    if values.empty:
        row["text"] = "Chưa có dữ liệu."
        row["text_en"] = "No data yet."
        return row
    values = values.copy()
    last = values.index[-1]
    if current_override is not None and math.isfinite(current_override):
        values.iloc[-1] = current_override
    value = float(values.iloc[-1])
    start = last - pd.offsets.MonthEnd(ind.history_months - 1)
    window = values[values.index >= start]
    row.update(value=f"{value:.2f}", period=_period(last))
    if len(window) < ind.min_history:
        row["text"] = (
            f"Mới có {len(window)} tháng dữ liệu, chưa đủ {ind.min_history} tháng để so sánh."
        )
        row["text_en"] = (
            f"Only {len(window)} months of data; {ind.min_history} are needed to compare."
        )
        return row
    pct = percentile(window, value)
    band = band_of(pct, bands)
    months = len(window)
    row.update(
        percentile=f"{pct:.0f}",
        history={"start": _period(window.index[0]), "end": _period(last), "months": months},
        band=band,
        light=ind.lights[BANDS.index(band)],
    )
    for lang, key, templates in (("vi", "text", ind.text_vi), ("en", "text_en", ind.text_en)):
        row[key] = templates[band].format(
            value=formatted(value, ind.unit, lang),
            percentile=f"{pct:.0f}",
            years=_years(months),
            period=_period(last),
        )
    return row


def build(
    cfg: IndicatorConfig,
    obs: Mapping[str, pd.Series],
    deposit_12m_spliced: pd.Series,
    deposit_12m_approved: pd.Series,
) -> dict[str, Any]:
    """The indicator payload. `deposit_12m_spliced` is the history (approved rates, the proxy
    before them); `deposit_12m_approved` the approved rates only, used for the current value."""
    rows = []
    approved = monthly(deposit_12m_approved) if len(deposit_12m_approved) else deposit_12m_approved
    cpi = monthly(obs["cpi_total_yoy"]) if "cpi_total_yoy" in obs else pd.Series(dtype=float)
    for ind in cfg.indicators:
        values = series_for(ind, obs, deposit_12m_spliced)
        override = None
        if ind.kind == "real_rate" and not values.empty:
            # The current value must use approved rates: the latest month with both.
            both = approved.index.intersection(cpi.index).intersection(values.index)
            if len(both):
                last = both.max()
                values = values[values.index <= last]
                override = float(approved[last] - cpi[last])
            else:
                values = pd.Series(dtype=float)
        rows.append(evaluate(ind, values, cfg.bands, override))
    periods = [r["period"] for r in rows if r["period"]]
    if not periods:
        raise IndicatorError("no indicator has data: run `python -m pipeline market ingest`")
    newest = max(periods)
    newest_ts = pd.Period(newest, "M")
    for r in rows:
        if r["period"] and (newest_ts - pd.Period(r["period"], "M")).n > cfg.stale_months:
            r.update(light=None, band=None, stale=True)
            r["text"] = (
                f"Số liệu mới nhất là tháng {r['period']}, cũ hơn các chỉ báo khác; chưa xếp đèn."
            )
            r["text_en"] = (
                f"The latest figure is for {r['period']}, older than the others; no light."
            )
        else:
            r["stale"] = False
    return {
        "version": newest,
        "as_of": newest,
        "config_version": cfg.version,
        "config_sha256": cfg.sha256,
        "bands": [f"{b:g}" for b in cfg.bands],
        "indicators": rows,
        "disclaimer": {"vi": DISCLAIMER_VI, "en": DISCLAIMER_EN},
    }
