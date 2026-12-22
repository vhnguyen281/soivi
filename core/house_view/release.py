"""Publication of the quarterly SoiVí view: the approved draft goes into `house_view_release`
(the public payload) and `house_view_value` (one row per asset class). Both append-only."""

import datetime as dt
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from core.house_view.draft import (
    DISCLAIMER_EN,
    DISCLAIMER_VI,
    DRAFT_DIR,
    Draft,
    HouseViewError,
    parse,
    quarter_label,
    read,
)
from core.models import CmaRelease, HouseViewRelease, HouseViewValue, IndicatorRelease


def context(session: Session) -> dict[str, Any]:
    """The data a view rests on: the latest VNCMA release and market indicators."""
    cma = session.scalar(
        select(CmaRelease).order_by(CmaRelease.approved_at.desc(), CmaRelease.id.desc())
    )
    ind = session.scalar(
        select(IndicatorRelease).order_by(
            IndicatorRelease.approved_at.desc(), IndicatorRelease.id.desc()
        )
    )
    return {"cma": cma, "indicators": ind}


def classes_of(cma: CmaRelease) -> list[tuple[str, str]]:
    return [(str(c["id"]), str(c["name"])) for c in cma.payload["classes"]]


def payload(draft: Draft, cma: CmaRelease, ind: IndicatorRelease | None) -> dict[str, Any]:
    by_class = {c["id"]: c for c in cma.payload["classes"]}
    return {
        "version": draft.version,
        "quarter": quarter_label(draft.version, "vi"),
        "quarter_en": quarter_label(draft.version, "en"),
        "horizon_months": [6, 12],
        "author": draft.author,
        "title": draft.title,
        "title_en": draft.title_en,
        "summary": draft.summary,
        "summary_en": draft.summary_en,
        "cma_release": cma.version,
        "cma_as_of": str(cma.payload.get("as_of")),
        "indicators_version": ind.version if ind else None,
        "tilts": [
            {
                "asset_class": t.asset_class,
                "name": by_class[t.asset_class]["name"],
                "tilt": t.tilt,
                "reason": t.reason,
                "reason_en": t.reason_en,
                "cma_expected_return": by_class[t.asset_class].get("expected_return"),
            }
            for t in draft.tilts
        ],
        "scenarios": [
            {
                "name": s.name,
                "name_en": s.name_en,
                "probability": s.probability,
                "text": s.text,
                "text_en": s.text_en,
            }
            for s in draft.scenarios
        ],
        "disclaimer": {"vi": DISCLAIMER_VI, "en": DISCLAIMER_EN},
    }


def approved(session: Session, version: str | None = None) -> HouseViewRelease | None:
    query = select(HouseViewRelease).order_by(
        HouseViewRelease.approved_at.desc(), HouseViewRelease.id.desc()
    )
    if version is not None:
        query = select(HouseViewRelease).where(HouseViewRelease.version == version)
    return session.scalar(query)


def releases(session: Session) -> list[HouseViewRelease]:
    """Every approved view, newest quarter first."""
    return list(session.scalars(select(HouseViewRelease).order_by(HouseViewRelease.version.desc())))


def preview(session: Session, version: str, folder: Path = DRAFT_DIR) -> dict[str, Any]:
    """The draft as it would be published (raises HouseViewError when it cannot be)."""
    ctx = context(session)
    if ctx["cma"] is None:
        raise HouseViewError("chưa có bản VNCMA nào được duyệt")
    doc, _ = read(version, folder)
    draft = parse(doc, [c for c, _ in classes_of(ctx["cma"])])
    return payload(draft, ctx["cma"], ctx["indicators"])


def approve(
    session: Session,
    version: str,
    reviewer: str,
    folder: Path = DRAFT_DIR,
    now: dt.datetime | None = None,
) -> HouseViewRelease:
    """Publish the draft of `version`, approved by a named reviewer. The caller commits."""
    from core.cma.report import payload_sha256

    reviewer = reviewer.strip()
    if not reviewer:
        raise HouseViewError("cần tên người duyệt")
    if approved(session, version) is not None:
        raise HouseViewError(f"{version} đã được duyệt; bản đã phát hành không sửa được")
    ctx = context(session)
    if ctx["cma"] is None:
        raise HouseViewError("chưa có bản VNCMA nào được duyệt")
    doc, _ = read(version, folder)
    draft = parse(doc, [c for c, _ in classes_of(ctx["cma"])])
    body = payload(draft, ctx["cma"], ctx["indicators"])
    body["approved_by"] = reviewer
    row = HouseViewRelease(
        version=version,
        cma_release_id=ctx["cma"].id,
        indicator_release_id=ctx["indicators"].id if ctx["indicators"] else None,
        author=draft.author,
        approved_by=reviewer,
        payload=body,
        payload_sha256=payload_sha256(body),
    )
    if now is not None:
        row.approved_at = now
    session.add(row)
    session.flush()
    for t in draft.tilts:
        session.add(
            HouseViewValue(
                release_id=row.id, asset_class=t.asset_class, tilt=t.tilt, reason=t.reason
            )
        )
    session.flush()
    return row
