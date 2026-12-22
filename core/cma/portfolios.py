"""Model portfolios from an approved VNCMA release (Phase A of goals-based planning).

For each target volatility: maximise the arithmetic expected return subject to
volatility <= target, weights summing to 1, no short sales, and per-class bounds
(data/cma/portfolios.yaml). Inputs are the release's arithmetic returns, volatilities
and correlation matrix, for the classes an optimiser may use (spec §3).

Resampling (Michaud 1998, "Efficient Asset Management"): draw `draws` histories of
`months` monthly returns from N(mu/12, Sigma/12) with a fixed seed, re-estimate mu
and Sigma on each, optimise, and average the weights per target. The average is
feasible (the constraints are convex) and moves far less between releases than a
single optimisation. Reported return and volatility use the release's own inputs.

Weights are published in whole percent (largest-remainder rounding, summing to 100).
Asset-class level only: never products or tickers. Floats only here (CLAUDE.md).

Core and Satellite (Phase 2, F4; payload version 2). The portfolios above are the Core,
the long-term allocation. The Satellite is the Core tilted for 6-12 months by the latest
approved SoiVí view (F3): each class leaning up or down moves towards +/-5 percentage
points, the neutral classes absorb the difference in proportion to their weight, every
class stays inside its bounds, and volatility never goes above the portfolio's target.
"""

import hashlib
import json
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
import yaml
from scipy.optimize import minimize

DEFAULT_PATH = Path("data/cma/portfolios.yaml")
PAYLOAD_VERSION = 2
MAX_TILT = 0.05  # Satellite: at most 5 percentage points per class (DECISIONS P2-0 item 9)
DISCLAIMER_VI = (
    "Danh mục mẫu ở cấp lớp tài sản, dựa trên giả định VNCMA, để tham khảo và học cách phân bổ. "
    "Đây không phải lời khuyên đầu tư cho cá nhân bạn; hãy cân nhắc mục tiêu, thời gian "
    "và khả năng chịu rủi ro của mình."
)
DISCLAIMER_EN = (
    "Asset-class model portfolios built on the VNCMA assumptions, for reference and learning. "
    "Not personal investment advice."
)


class PortfolioError(ValueError):
    pass


@dataclass(frozen=True)
class Target:
    id: str
    vol: float
    name_vi: str
    name_en: str


@dataclass(frozen=True)
class PortfolioConfig:
    methodology_version: str
    bounds: dict[str, tuple[float, float]]
    targets: list[Target]
    draws: int
    months: int
    seed: int
    raw: dict[str, Any]

    @property
    def classes(self) -> list[str]:
        return list(self.bounds)

    @property
    def sha256(self) -> str:
        text = json.dumps(self.raw, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
        return hashlib.sha256(text.encode()).hexdigest()


def parse_config(doc: Mapping[str, Any]) -> PortfolioConfig:
    errors = []
    bounds: dict[str, tuple[float, float]] = {}
    for cls, pair in (doc.get("bounds") or {}).items():
        lo, hi = (float(x) for x in pair)
        if not 0 <= lo <= hi <= 1:
            errors.append(f"bounds {cls}: need 0 <= min <= max <= 1")
        bounds[str(cls)] = (lo, hi)
    if sum(lo for lo, _ in bounds.values()) > 1 or sum(hi for _, hi in bounds.values()) < 1:
        errors.append("bounds: the minimums must sum to <= 1 and the maximums to >= 1")
    targets = [
        Target(str(p["id"]), float(p["vol"]), str(p["name_vi"]), str(p["name_en"]))
        for p in doc.get("portfolios") or []
    ]
    if not targets:
        errors.append("portfolios: at least one target")
    r = doc.get("resampling") or {}
    if errors:
        raise PortfolioError("; ".join(errors))
    return PortfolioConfig(
        methodology_version=str(doc.get("methodology_version", "1.0.0")),
        bounds=bounds,
        targets=sorted(targets, key=lambda t: t.vol),
        draws=int(r.get("draws", 0)),
        months=int(r.get("months", 120)),
        seed=int(r.get("seed", 0)),
        raw=dict(doc),
    )


def load_config(path: Path = DEFAULT_PATH) -> PortfolioConfig:
    return parse_config(yaml.safe_load(path.read_text("utf-8")) or {})


# --------------------------------------------------------------------------- optimiser


def optimise(
    mu: np.ndarray, cov: np.ndarray, bounds: Sequence[tuple[float, float]], target_vol: float
) -> np.ndarray:
    """Max mu'w s.t. w'Cov w <= target^2, sum w = 1, bounds. If the target is below the
    lowest volatility the bounds allow, the minimum-variance portfolio."""
    n = len(mu)
    lo = np.array([b[0] for b in bounds])
    start = lo + (1 - lo.sum()) * np.ones(n) / n
    budget = {"type": "eq", "fun": lambda w: w.sum() - 1}
    minvar = minimize(
        lambda w: w @ cov @ w, start, bounds=bounds, constraints=[budget], method="SLSQP"
    )
    if not minvar.success:
        raise PortfolioError(f"minimum-variance portfolio failed: {minvar.message}")
    if np.sqrt(minvar.x @ cov @ minvar.x) >= target_vol:
        return np.asarray(minvar.x)
    risk = {"type": "ineq", "fun": lambda w: target_vol**2 - w @ cov @ w}
    best = minimize(
        lambda w: -(w @ mu), minvar.x, bounds=bounds, constraints=[budget, risk], method="SLSQP"
    )
    if not best.success:
        raise PortfolioError(f"optimisation at {target_vol:.0%} failed: {best.message}")
    return np.clip(np.asarray(best.x), 0, 1)


def resampled(mu: np.ndarray, cov: np.ndarray, cfg: PortfolioConfig) -> dict[str, np.ndarray]:
    """target id -> weights (plain optimisation when draws = 0)."""
    bounds = [cfg.bounds[c] for c in cfg.classes]
    if cfg.draws <= 0:
        return {t.id: optimise(mu, cov, bounds, t.vol) for t in cfg.targets}
    rng = np.random.default_rng(cfg.seed)
    sums = {t.id: np.zeros(len(mu)) for t in cfg.targets}
    for _ in range(cfg.draws):
        sample = rng.multivariate_normal(mu / 12, cov / 12, size=cfg.months)
        mu_s = sample.mean(axis=0) * 12
        cov_s = np.cov(sample, rowvar=False) * 12
        for t in cfg.targets:
            sums[t.id] += optimise(mu_s, cov_s, bounds, t.vol)
    return {k: v / cfg.draws for k, v in sums.items()}


def whole_percent(weights: np.ndarray) -> list[int]:
    """Largest-remainder rounding to whole percent that sums to exactly 100."""
    raw = np.asarray(weights) / np.sum(weights) * 100
    floor = np.floor(raw).astype(int)
    for i in np.argsort(-(raw - floor))[: 100 - int(floor.sum())]:
        floor[i] += 1
    return [int(x) for x in floor]


# --------------------------------------------------------------------------- from a release


def release_inputs(
    release: Mapping[str, Any], classes: Sequence[str]
) -> tuple[np.ndarray, np.ndarray]:
    """(arithmetic returns, covariance) as decimals, from a release payload."""
    by_id = {c["id"]: c for c in release["classes"]}
    missing = [c for c in classes if c not in by_id or by_id[c].get("arithmetic_return") is None]
    if missing:
        raise PortfolioError(f"the release has no arithmetic return or volatility for {missing}")
    mu = np.array([float(by_id[c]["arithmetic_return"]) / 100 for c in classes])
    vol = np.array([float(by_id[c]["volatility"]) / 100 for c in classes])
    order = release["correlation"]["classes"]
    idx = [order.index(c) for c in classes]
    corr = np.array(release["correlation"]["matrix"], dtype=float)[np.ix_(idx, idx)]
    return mu, np.outer(vol, vol) * corr


def _entry(
    t: Target,
    classes: Sequence[str],
    pct: Sequence[int],
    mu: np.ndarray,
    cov: np.ndarray,
    names: Mapping[str, str],
) -> dict[str, Any]:
    w = np.array(pct) / 100
    arith = float(w @ mu)
    vol = float(np.sqrt(w @ cov @ w))
    return {
        "id": t.id,
        "name": t.name_vi,
        "name_en": t.name_en,
        "target_volatility": f"{100 * t.vol:.2f}",
        "weights": [
            {"asset_class": c, "name": names.get(c, c), "percent": p}
            for c, p in zip(classes, pct, strict=True)
        ],
        "expected_return_arithmetic": f"{100 * arith:.2f}",
        "expected_return": f"{100 * (arith - vol**2 / 2):.2f}",
        "volatility": f"{100 * vol:.2f}",
    }


def _absorb(amount: float, w0: np.ndarray, room_lo: np.ndarray, room_hi: np.ndarray) -> np.ndarray:
    """Spread `amount` over classes in proportion to w0, each change inside [room_lo, room_hi]
    (water-filling: a class that hits its limit passes the rest on). Returns the changes; they
    sum to less than `amount` in size only if every class is at its limit."""
    change = np.zeros(len(w0))
    open_ = w0 > 0
    left = amount
    while abs(left) > 1e-12 and open_.any():
        share = left * w0 * open_ / float((w0 * open_).sum())
        step = np.clip(change + share, room_lo, room_hi) - change
        change += step
        left -= float(step.sum())
        hit = (change <= room_lo + 1e-12) if left < 0 else (change >= room_hi - 1e-12)
        open_ &= ~hit
    return change


def tilted(
    core_pct: Sequence[int],
    tilts: Sequence[int],
    bounds: Sequence[tuple[float, float]],
    cov: np.ndarray,
    target_vol: float,
    max_tilt: float = MAX_TILT,
) -> list[int]:
    """Satellite weights (whole percent) from Core weights and one tilt (-1/0/1) per class.

    1. Each tilted class moves max_tilt up or down, inside its bounds.
    2. The neutral classes the Core holds absorb the difference in proportion to their
       weight, each within max_tilt and its bounds; a neutral class at 0% stays at 0%. If
       they cannot absorb it all, the side of the tilts that is larger shrinks to fit.
    3. If volatility would exceed the target (or the Core's, if that is higher), every
       move shrinks by the same factor until it does not.
    The Core itself is a valid answer, so there is always one."""
    w0 = np.array(core_pct, dtype=float) / 100
    t = np.array(tilts, dtype=float)
    if len(w0) != len(t) or len(w0) != len(bounds):
        raise PortfolioError("tilted: core, tilts and bounds must have one entry per class")
    lo = np.minimum(np.array([b[0] for b in bounds]), w0)  # keep the Core itself valid
    hi = np.maximum(np.array([b[1] for b in bounds]), w0)
    room_lo = np.maximum(lo - w0, -max_tilt)
    room_hi = np.minimum(hi - w0, max_tilt)
    move = np.clip(t * max_tilt, room_lo, room_hi) * (t != 0)
    neutral = (t == 0) & (w0 > 0)
    n_lo, n_hi = np.where(neutral, room_lo, 0.0), np.where(neutral, room_hi, 0.0)
    absorbed = _absorb(-float(move.sum()), w0 * neutral, n_lo, n_hi)
    gap = float(move.sum() + absorbed.sum())
    if abs(gap) > 1e-12:  # the neutral classes are full: shrink the larger side
        side = move > 0 if gap > 0 else move < 0
        move[side] *= 1 - gap / float(move[side].sum())
        absorbed = _absorb(-float(move.sum()), w0 * neutral, n_lo, n_hi)
    d = move + absorbed
    cap = max(target_vol, float(np.sqrt(w0 @ cov @ w0)))

    def vol(k: float) -> float:
        w = w0 + k * d
        return float(np.sqrt(w @ cov @ w))

    k = 1.0
    if vol(1.0) > cap:  # volatility is convex in k and vol(0) <= cap: bisect
        a, b = 0.0, 1.0
        for _ in range(50):
            a, b = ((a + b) / 2, b) if vol((a + b) / 2) <= cap else (a, (a + b) / 2)
        k = a
    lo_pct, hi_pct = np.round(lo * 100).astype(int), np.round(hi * 100).astype(int)
    while k > 0:  # whole-percent rounding can add a little risk
        pct = whole_percent(np.round((w0 + k * d) * 100, 6))
        w = np.array(pct) / 100
        if float(np.sqrt(w @ cov @ w)) <= cap + 1e-9:
            if any(p < x or p > y for p, x, y in zip(pct, lo_pct, hi_pct, strict=True)):
                raise PortfolioError(f"Satellite at {target_vol:.0%}: rounding left a bound")
            return pct
        k = round(k - 0.01, 6)
    return [int(p) for p in core_pct]


def view_tilts(view: Mapping[str, Any] | None, classes: Sequence[str]) -> list[int]:
    """One tilt per portfolio class from a SoiVí view payload (classes it leaves out: 0)."""
    by_class = {str(x["asset_class"]): int(x["tilt"]) for x in (view or {}).get("tilts", [])}
    return [by_class.get(c, 0) for c in classes]


def build(
    release: Mapping[str, Any],
    cfg: PortfolioConfig,
    view: Mapping[str, Any] | None = None,
    core: Sequence[Mapping[str, Any]] | None = None,
) -> dict[str, Any]:
    """The model-portfolio payload for one release (JSON-ready, rates as decimal strings).

    `view` is the payload of the SoiVí view the Satellite follows (None: Core only).
    `core` reuses the Core portfolios of an approved set, so a new view never moves them."""
    classes = cfg.classes
    mu, cov = release_inputs(release, classes)
    names = {c["id"]: c["name"] for c in release["classes"]}
    targets = {t.id: t for t in cfg.targets}
    if core is None:
        weights = resampled(mu, cov, cfg)
        out = [
            _entry(t, classes, whole_percent(weights[t.id]), mu, cov, names) for t in cfg.targets
        ]
    else:
        out = [dict(p) for p in core]
        if [p["id"] for p in out] != list(targets) or any(
            [w["asset_class"] for w in p["weights"]] != classes for p in out
        ):
            raise PortfolioError("the approved Core does not match the portfolio config")
    satellite = None
    if view is not None:
        tilts = view_tilts(view, classes)
        bounds = [cfg.bounds[c] for c in classes]
        sat = []
        for p in out:
            core_pct = [int(w["percent"]) for w in p["weights"]]
            t = targets[p["id"]]
            pct = tilted(core_pct, tilts, bounds, cov, t.vol)
            entry = _entry(t, classes, pct, mu, cov, names)
            for w, base, tilt in zip(entry["weights"], core_pct, tilts, strict=True):
                w["change"] = w["percent"] - base
                w["tilt"] = tilt
            sat.append(entry)
        satellite = {
            "house_view": str(view["version"]),
            "quarter": view.get("quarter"),
            "quarter_en": view.get("quarter_en"),
            "max_tilt_pp": round(MAX_TILT * 100),
            "portfolios": sat,
        }
    return {
        "payload_version": PAYLOAD_VERSION,
        "release": release["version"],
        "as_of": release["as_of"],
        "methodology_version": cfg.methodology_version,
        "vncma_methodology_version": release["methodology_version"],
        "bounds": {c: [f"{lo:.2f}", f"{hi:.2f}"] for c, (lo, hi) in cfg.bounds.items()},
        "resampling": {"draws": cfg.draws, "months": cfg.months, "seed": cfg.seed},
        "config_sha256": cfg.sha256,
        "portfolios": out,
        "satellite": satellite,
        "disclaimer": {"vi": DISCLAIMER_VI, "en": DISCLAIMER_EN},
    }


# --------------------------------------------------------------------------- approval


def approved_sets(session: Any, release_id: int) -> list[Any]:
    """Approved sets of one release, newest first."""
    from sqlalchemy import select

    from core.models import CmaPortfolioSet

    return list(
        session.scalars(
            select(CmaPortfolioSet)
            .where(CmaPortfolioSet.release_id == release_id)
            .order_by(CmaPortfolioSet.approved_at.desc(), CmaPortfolioSet.id.desc())
        )
    )


def latest_view(session: Any) -> Any:
    """The newest approved SoiVí view, or None."""
    from sqlalchemy import select

    from core.models import HouseViewRelease

    return session.scalar(
        select(HouseViewRelease).order_by(
            HouseViewRelease.approved_at.desc(), HouseViewRelease.id.desc()
        )
    )


def draft(session: Any, release: Any, cfg: PortfolioConfig | None = None) -> dict[str, Any]:
    """What approving now would store for `release`: the Core (reused from the newest approved
    set when the config is unchanged) and the Satellite of the newest SoiVí view."""
    cfg = cfg or load_config()
    sets = approved_sets(session, release.id)
    core = sets[0].payload["portfolios"] if sets and sets[0].config_sha256 == cfg.sha256 else None
    view = latest_view(session)
    return {
        "doc": build(release.payload, cfg, view.payload if view else None, core),
        "view": view,
        "sets": sets,
        "pending": not any(
            s.house_view_release_id == (view.id if view else None) and s.config_sha256 == cfg.sha256
            for s in sets
        ),
    }


def approve(session: Any, version: str, reviewer: str, cfg: PortfolioConfig | None = None) -> Any:
    """Store the model portfolios of release `version` (Core, and the Satellite of the newest
    SoiVí view), approved by a named reviewer. The caller commits."""
    from sqlalchemy import select

    from core.cma.report import payload_sha256
    from core.cma.run import code_version
    from core.models import CmaPortfolioSet, CmaRelease

    reviewer = reviewer.strip()
    if not reviewer:
        raise PortfolioError("a named reviewer is required")
    release = session.scalar(select(CmaRelease).where(CmaRelease.version == version))
    if release is None:
        raise PortfolioError(f"no VNCMA release {version!r}")
    cfg = cfg or load_config()
    d = draft(session, release, cfg)
    view = d["view"]
    if any(s.house_view_release_id == (view.id if view else None) for s in d["sets"]):
        follows = f" with the SoiVí view {view.version}" if view else ""
        raise PortfolioError(f"the model portfolios of {version}{follows} are already approved")
    doc = d["doc"]
    doc["approved_by"] = reviewer
    row = CmaPortfolioSet(
        release_id=release.id,
        house_view_release_id=view.id if view else None,
        methodology_version=cfg.methodology_version,
        config_sha256=cfg.sha256,
        code_version=code_version(),
        approved_by=reviewer,
        payload=doc,
        payload_sha256=payload_sha256(doc),
    )
    session.add(row)
    session.flush()
    return row
