"""Indicator releases: the draft computed from the database, and the approval that stores it in
`indicator_release` (append-only; named reviewer). One release per data month."""

from typing import Any

import pandas as pd
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.cma.series import (
    SeriesConfig,
    load_observations,
    load_savings_12m,
    month_index,
    splice_cash,
)
from core.indicators.compute import IndicatorConfig, IndicatorError, build, load_config
from core.models import IndicatorRelease


def inputs(session: Session, cfg: IndicatorConfig) -> dict[str, Any]:
    series_cfg = SeriesConfig()
    codes = {i.series for i in cfg.indicators} | {"cpi_total_yoy", series_cfg.cash_proxy}
    obs = load_observations(session, sorted(codes))
    present = [s for s in obs.values() if not s.empty]
    if not present:
        raise IndicatorError("no market observations: run `python -m pipeline market ingest`")
    months = month_index(min(s.index.min() for s in present), max(s.index.max() for s in present))
    approved = load_savings_12m(session, series_cfg.big_banks, months)
    proxy = obs.get(series_cfg.cash_proxy, pd.Series(dtype=float))
    spliced, _, _ = (
        splice_cash(approved, proxy, series_cfg.cash_min_overlap)
        if not proxy.empty
        else (approved, 0.0, 0)
    )
    return {"obs": obs, "spliced": spliced, "approved": approved}


def draft(session: Session, cfg: IndicatorConfig | None = None) -> dict[str, Any]:
    cfg = cfg or load_config()
    data = inputs(session, cfg)
    return build(cfg, data["obs"], data["spliced"], data["approved"])


def approved(session: Session, version: str | None = None) -> IndicatorRelease | None:
    query = select(IndicatorRelease).order_by(
        IndicatorRelease.approved_at.desc(), IndicatorRelease.id.desc()
    )
    if version is not None:
        query = select(IndicatorRelease).where(IndicatorRelease.version == version)
    return session.scalar(query)


def approve(
    session: Session, reviewer: str, cfg: IndicatorConfig | None = None
) -> IndicatorRelease:
    """Store the indicators computed now, approved by a named reviewer. The caller commits."""
    from core.cma.report import payload_sha256
    from core.cma.run import code_version

    reviewer = reviewer.strip()
    if not reviewer:
        raise IndicatorError("a named reviewer is required")
    cfg = cfg or load_config()
    doc = draft(session, cfg)
    if approved(session, doc["version"]) is not None:
        raise IndicatorError(f"indicators for {doc['version']} are already approved")
    doc["approved_by"] = reviewer
    row = IndicatorRelease(
        version=doc["version"],
        as_of=pd.Period(doc["as_of"], "M").to_timestamp("M").date(),
        config_version=cfg.version,
        config_sha256=cfg.sha256,
        code_version=code_version(),
        approved_by=reviewer,
        payload=doc,
        payload_sha256=payload_sha256(doc),
    )
    session.add(row)
    session.flush()
    return row
