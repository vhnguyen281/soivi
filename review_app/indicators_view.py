"""Review view of the market indicators (Phase 2, F5): the draft computed now, or the approved
release of the same data month."""

from typing import Any

from sqlalchemy.orm import Session

from core.indicators.compute import IndicatorError, load_config
from core.indicators.release import approved, draft

LIGHT_VI = {"green": "xanh", "amber": "vàng", "red": "đỏ"}


def view(session: Session) -> dict[str, Any]:
    cfg = load_config()
    try:
        doc = draft(session, cfg)
    except (IndicatorError, ValueError) as exc:
        return {"error": str(exc), "doc": None, "approved": None, "config": cfg.version}
    row = approved(session, doc["version"])
    return {
        "error": None,
        "doc": row.payload if row else doc,
        "approved": row,
        "config": cfg.version,
        # A release is fixed once approved: say so if today's computation differs from it.
        "changed": bool(row and row.payload.get("indicators") != doc["indicators"]),
        "lights": LIGHT_VI,
    }
