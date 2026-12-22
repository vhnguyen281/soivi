"""Historical stress scenarios for the portfolio check-up (Phase 2, P2-3; DECISIONS 2026-12-22).

Config: `data/planning/stress_scenarios.yaml`. A shock is an asset class's total return over the
scenario window, in VND, percent. Two kinds of scenario:

- `data`: computed from the monthly log returns of `core/cma/series.py`. A class needs every
  month of the window; otherwise it gets no shock. Never filled or interpolated.
- `manual`: entered by hand, each shock with a source URL and the date it was read, and always
  flagged as an estimate (2008 and 2011 predate most of our series).

The computed set is published only after a named reviewer approves it in the review app; the
approved payload goes into `stress_scenario_set`, append-only (principles 2–4).
Floats are used inside the computation only; published values are decimal strings.
"""

import datetime as dt
import hashlib
import math
import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import pandas as pd
import yaml

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_PATH = ROOT / "data" / "planning" / "stress_scenarios.yaml"

# Classes a check-up can hold, in display order. real_estate is recorded but never stressed.
CLASSES = (
    "cash_vnd",
    "gov_bond",
    "corp_bond",
    "eq_large",
    "eq_midsmall",
    "gold",
    "usd",
    "eq_global",
    "real_estate",
)
NEVER_STRESSED = frozenset({"real_estate"})
METHODS = ("data", "manual")

DISCLAIMER_VI = (
    "Kịch bản lịch sử ở cấp lớp tài sản, để hình dung danh mục có thể giảm bao nhiêu trong một năm "
    "xấu. Không phải dự báo, cũng không phải lời khuyên đầu tư cho cá nhân bạn. Số có nhãn "
    "“ước tính” được nhập tay từ nguồn công khai, chưa phải dữ liệu tháng của SoiVí."
)
DISCLAIMER_EN = (
    "Historical asset-class scenarios, to picture how much a portfolio could fall in a bad year. "
    "Not a forecast and not personal investment advice. Figures marked “estimate” were entered by "
    "hand from public sources, not from SoiVí's monthly data."
)

_MONTH = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")
_URL = re.compile(r"^https?://\S+$")


class StressError(ValueError):
    """A malformed config, a missing source, or an approval that cannot go ahead."""


@dataclass(frozen=True)
class ManualShock:
    percent: float
    source: str
    retrieved: str
    note: str = ""


@dataclass(frozen=True)
class Scenario:
    id: str
    name_vi: str
    name_en: str
    start: str  # YYYY-MM, first month of the window
    end: str  # YYYY-MM, last month of the window
    method: str
    note_vi: str = ""
    shocks: Mapping[str, ManualShock] = field(default_factory=dict)  # manual only
    notes: Mapping[str, str] = field(default_factory=dict)  # data only: per-class notes


@dataclass(frozen=True)
class StressConfig:
    version: str
    scenarios: tuple[Scenario, ...]
    sha256: str


def _text(value: Any, where: str, required: bool = True) -> str:
    if value is None and not required:
        return ""
    if not isinstance(value, str) or (required and not value.strip()):
        raise StressError(f"{where}: needs text")
    return value.strip()


def _manual_shock(cls: str, raw: Any, where: str) -> ManualShock:
    if cls not in CLASSES:
        raise StressError(f"{where}: unknown asset class {cls!r}")
    if cls in NEVER_STRESSED:
        raise StressError(f"{where}: {cls} is never stressed")
    if not isinstance(raw, Mapping):
        raise StressError(f"{where}.{cls}: needs percent, source and retrieved")
    percent = raw.get("percent")
    if (
        isinstance(percent, bool)
        or not isinstance(percent, int | float)
        or not math.isfinite(percent)
    ):
        raise StressError(f"{where}.{cls}: percent must be a number")
    if percent <= -100:
        raise StressError(f"{where}.{cls}: a loss cannot exceed 100%")
    source = _text(raw.get("source"), f"{where}.{cls}.source")
    if not _URL.match(source):
        raise StressError(f"{where}.{cls}: source must be a URL")
    retrieved = raw.get("retrieved")
    if isinstance(retrieved, dt.date):
        retrieved = retrieved.isoformat()
    try:
        dt.date.fromisoformat(_text(retrieved, f"{where}.{cls}.retrieved"))
    except ValueError as exc:
        raise StressError(f"{where}.{cls}: retrieved must be a date (YYYY-MM-DD)") from exc
    note = _text(raw.get("note"), f"{where}.{cls}.note", required=False)
    return ManualShock(float(percent), source, str(retrieved), note)


def parse_config(doc: Mapping[str, Any], text: str = "") -> StressConfig:
    """Check the YAML document and return it typed; raises StressError on anything malformed."""
    version = doc.get("version")
    if isinstance(version, int | float) and not isinstance(version, bool):
        version = str(version)
    version = _text(version, "version")
    raw = doc.get("scenarios")
    if not isinstance(raw, list) or not raw:
        raise StressError("scenarios: needs at least one scenario")
    seen: set[str] = set()
    scenarios = []
    for i, s in enumerate(raw):
        if not isinstance(s, Mapping):
            raise StressError(f"scenario {i}: not a mapping")
        sid = _text(str(s.get("id")) if s.get("id") is not None else None, f"scenario {i}.id")
        where = f"scenario {sid}"
        if sid in seen:
            raise StressError(f"{where}: duplicate id")
        seen.add(sid)
        start, end = str(s.get("from", "")), str(s.get("to", ""))
        if not _MONTH.match(start) or not _MONTH.match(end) or start > end:
            raise StressError(f"{where}: from/to must be YYYY-MM with from <= to")
        method = s.get("method")
        if method not in METHODS:
            raise StressError(f"{where}: method must be one of {METHODS}")
        shocks: dict[str, ManualShock] = {}
        notes: dict[str, str] = {}
        if method == "manual":
            given = s.get("shocks")
            if not isinstance(given, Mapping) or not given:
                raise StressError(f"{where}: a manual scenario needs shocks")
            shocks = {str(c): _manual_shock(str(c), v, where) for c, v in given.items()}
        else:
            if s.get("shocks"):
                raise StressError(f"{where}: a data scenario takes no hand-entered shocks")
            for c, n in (s.get("notes") or {}).items():
                if c not in CLASSES:
                    raise StressError(f"{where}.notes: unknown asset class {c!r}")
                notes[str(c)] = _text(n, f"{where}.notes.{c}")
        scenarios.append(
            Scenario(
                id=sid,
                name_vi=_text(s.get("name_vi"), f"{where}.name_vi"),
                name_en=_text(s.get("name_en"), f"{where}.name_en"),
                start=start,
                end=end,
                method=str(method),
                note_vi=_text(s.get("note_vi"), f"{where}.note_vi", required=False),
                shocks=shocks,
                notes=notes,
            )
        )
    digest = hashlib.sha256(
        (text or yaml.safe_dump(dict(doc), sort_keys=True)).encode()
    ).hexdigest()
    return StressConfig(version=version, scenarios=tuple(scenarios), sha256=digest)


def load_config(path: Path = DEFAULT_PATH) -> StressConfig:
    text = path.read_text("utf-8")
    return parse_config(yaml.safe_load(text) or {}, text)


# --------------------------------------------------------------------------- computation


def window_return(log_returns: Any, start: str, end: str) -> float | None:
    """Total simple return (fraction) over the months start..end inclusive, or None if any month
    of the window has no return."""
    months = pd.period_range(start, end, freq="M")
    series = log_returns.dropna()
    by_month = {ts.to_period("M"): float(v) for ts, v in series.items()}
    values = [by_month.get(m) for m in months]
    if any(v is None for v in values):
        return None
    return math.expm1(sum(v for v in values if v is not None))


def _pct(x: float) -> str:
    return f"{x:.2f}"


def scenario_shocks(scenario: Scenario, frame: pd.DataFrame) -> list[dict[str, Any]]:
    """One row per class in CLASSES order (JSON-ready)."""
    rows = []
    for cls in CLASSES:
        row: dict[str, Any] = {
            "asset_class": cls,
            "percent": None,
            "estimate": False,
            "source": None,
            "retrieved": None,
            "note": "",
        }
        if cls in NEVER_STRESSED:
            row["note"] = "Chỉ ghi nhận, không tính cú sốc."
        elif scenario.method == "manual":
            shock = scenario.shocks.get(cls)
            if shock is None:
                row["note"] = "Không có số liệu đáng tin cho giai đoạn này."
            else:
                row.update(
                    percent=_pct(shock.percent),
                    estimate=True,
                    source=shock.source,
                    retrieved=shock.retrieved,
                    note=shock.note,
                )
        else:
            value = (
                window_return(frame[cls], scenario.start, scenario.end)
                if cls in frame.columns
                else None
            )
            if value is None:
                row["note"] = "Không đủ dữ liệu tháng trong giai đoạn này."
            else:
                row.update(
                    percent=_pct(100 * value),
                    source="SoiVí: chuỗi lợi nhuận tháng (core/cma/series.py)",
                    note=scenario.notes.get(cls, ""),
                )
        rows.append(row)
    return rows


def build(cfg: StressConfig, frame: pd.DataFrame, release: Mapping[str, Any]) -> dict[str, Any]:
    """The stress-scenario payload (JSON-ready, percents as decimal strings)."""
    return {
        "version": cfg.version,
        "release": release["version"],
        "as_of": release["as_of"],
        "config_sha256": cfg.sha256,
        "classes": list(CLASSES),
        "scenarios": [
            {
                "id": s.id,
                "name": s.name_vi,
                "name_en": s.name_en,
                "start": s.start,
                "end": s.end,
                "method": s.method,
                "note": s.note_vi,
                "shocks": scenario_shocks(s, frame),
            }
            for s in cfg.scenarios
        ],
        "disclaimer": {"vi": DISCLAIMER_VI, "en": DISCLAIMER_EN},
    }


# --------------------------------------------------------------------------- database


def latest_release(session: Any) -> Any:
    from sqlalchemy import select

    from core.models import CmaRelease

    return session.scalar(
        select(CmaRelease).order_by(CmaRelease.approved_at.desc(), CmaRelease.id.desc())
    )


def returns_frame(session: Any) -> pd.DataFrame:
    """Monthly log returns by asset class from the stored observations."""
    from core.cma.run import load_inputs
    from core.cma.series import Inputs, build_returns

    loaded = load_inputs(session)
    frame, _ = build_returns(Inputs(loaded["obs"], loaded["savings"]))
    return frame


def draft(
    session: Any, cfg: StressConfig | None = None, frame: pd.DataFrame | None = None
) -> dict[str, Any]:
    release = latest_release(session)
    if release is None:
        raise StressError("no VNCMA release yet: approve one first")
    cfg = cfg or load_config()
    return build(cfg, returns_frame(session) if frame is None else frame, release.payload)


def approved(session: Any, version: str | None = None) -> Any:
    """The approved set of `version`, or the latest approved set."""
    from sqlalchemy import select

    from core.models import StressScenarioSet

    query = select(StressScenarioSet).order_by(
        StressScenarioSet.approved_at.desc(), StressScenarioSet.id.desc()
    )
    if version is not None:
        query = select(StressScenarioSet).where(StressScenarioSet.version == version)
    return session.scalar(query)


def approve(
    session: Any,
    reviewer: str,
    cfg: StressConfig | None = None,
    frame: pd.DataFrame | None = None,
) -> Any:
    """Store the stress scenarios computed now, approved by a named reviewer. The caller commits."""
    from core.cma.report import payload_sha256
    from core.cma.run import code_version
    from core.models import StressScenarioSet

    reviewer = reviewer.strip()
    if not reviewer:
        raise StressError("a named reviewer is required")
    cfg = cfg or load_config()
    if approved(session, cfg.version) is not None:
        raise StressError(f"stress scenarios v{cfg.version} are already approved: bump the version")
    release = latest_release(session)
    if release is None:
        raise StressError("no VNCMA release yet: approve one first")
    doc = build(cfg, returns_frame(session) if frame is None else frame, release.payload)
    doc["approved_by"] = reviewer
    row = StressScenarioSet(
        version=cfg.version,
        release_id=release.id,
        config_sha256=cfg.sha256,
        code_version=code_version(),
        approved_by=reviewer,
        payload=doc,
        payload_sha256=payload_sha256(doc),
    )
    session.add(row)
    session.flush()
    return row
