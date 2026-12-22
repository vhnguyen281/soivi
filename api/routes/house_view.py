"""GET /house-view/latest, /house-view/releases and /house-view/{version}: the approved quarterly
SoiVí view (Phase 2, F3). Drafts never leave the review app."""

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import Response

from api.common import send
from api.deps import DB, Cache
from api.schemas import HouseViewListOut, HouseViewOut
from core.house_view.release import approved, releases
from core.models import HouseViewRelease

router = APIRouter(tags=["house-view"])


def _out(row: HouseViewRelease) -> HouseViewOut:
    doc = {**row.payload, "approved_at": row.approved_at, "payload_sha256": row.payload_sha256}
    return HouseViewOut.model_validate(doc)


@router.get("/house-view/latest", response_model=HouseViewOut, summary="The latest SoiVí view")
def latest(request: Request, session: DB, cache: Cache) -> Response:
    """Asset-class tilts for the next 6-12 months, three scenarios and the reasons, with the
    VNCMA release they rest on. Not a forecast and not personal advice."""
    row = approved(session)
    if row is None:
        raise HTTPException(404, "no approved SoiVí view yet")
    return send(request, cache, lambda: _out(row))


@router.get(
    "/house-view/releases", response_model=HouseViewListOut, summary="Every approved SoiVí view"
)
def archive(request: Request, session: DB, cache: Cache) -> Response:
    rows = releases(session)
    return send(request, cache, lambda: HouseViewListOut(releases=[_out(r) for r in rows]))


@router.get(
    "/house-view/{version}", response_model=HouseViewOut, summary="One quarter's SoiVí view"
)
def by_version(request: Request, version: str, session: DB, cache: Cache) -> Response:
    row = approved(session, version)
    if row is None:
        raise HTTPException(404, f"no approved SoiVí view {version}")
    return send(request, cache, lambda: _out(row))
