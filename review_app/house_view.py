"""Review pages of the quarterly SoiVí view (Phase 2, F3): list drafts and releases, preview a
draft next to the data it rests on, create a new draft file, approve."""

import datetime as dt
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from core.house_view.draft import (
    DRAFT_DIR,
    HouseViewError,
    drafts,
    next_version,
    path_for,
    quarter_label,
    skeleton,
)
from core.house_view.release import approved, classes_of, context, preview, releases


def index(session: Session, folder: Path = DRAFT_DIR) -> dict[str, Any]:
    done = {r.version: r for r in releases(session)}
    rows = []
    for version in drafts(folder):
        error = None
        if version not in done:
            try:
                preview(session, version, folder)
            except HouseViewError as exc:
                error = str(exc)
        rows.append(
            {
                "version": version,
                "label": quarter_label(version),
                "release": done.get(version),
                "error": error,
            }
        )
    newest = max([*done, *drafts(folder)], default=None)
    return {
        "drafts": rows,
        "releases": list(done.values()),
        "suggested": next_version(newest, dt.datetime.now(dt.UTC).date()),
        "has_cma": context(session)["cma"] is not None,
    }


def detail(session: Session, version: str, folder: Path = DRAFT_DIR) -> dict[str, Any]:
    row = approved(session, version)
    ctx = context(session)
    view: dict[str, Any] = {
        "version": version,
        "label": quarter_label(version),
        "release": row,
        "doc": row.payload if row else None,
        "error": None,
        "file": f"data/house_view/{path_for(version, folder).name}",
        "cma": ctx["cma"].payload if ctx["cma"] else None,
        "indicators": ctx["indicators"].payload if ctx["indicators"] else None,
    }
    if row is None:
        try:
            view["doc"] = preview(session, version, folder)
        except HouseViewError as exc:
            view["error"] = str(exc)
    return view


def create(session: Session, version: str, author: str, folder: Path = DRAFT_DIR) -> Path:
    """Write a new draft file for `version`; refuses to overwrite one or an approved quarter."""
    path = path_for(version, folder)
    if path.exists():
        raise HouseViewError(f"đã có file nháp {path.name}")
    if approved(session, version) is not None:
        raise HouseViewError(f"{version} đã được duyệt")
    cma = context(session)["cma"]
    if cma is None:
        raise HouseViewError("chưa có bản VNCMA nào được duyệt")
    folder.mkdir(parents=True, exist_ok=True)
    path.write_text(skeleton(version, classes_of(cma), author.strip()), "utf-8")
    return path
