"""GET /indicators/latest and /indicators/{version}: approved market indicators (Phase 2, F5).

Values, percentiles and lights only; the series behind them are never served (vnstock licence,
DECISIONS 2026-11-05). Drafts never leave the review app.
"""

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import Response

from api.common import send
from api.deps import DB, Cache
from api.schemas import IndicatorsOut
from core.indicators.release import approved
from core.models import IndicatorRelease

router = APIRouter(tags=["indicators"])


def _send(request: Request, cache: Cache, row: IndicatorRelease | None, label: str) -> Response:
    if row is None:
        raise HTTPException(404, f"no approved market indicators {label}")

    def build() -> IndicatorsOut:
        doc = {**row.payload, "approved_at": row.approved_at, "payload_sha256": row.payload_sha256}
        return IndicatorsOut.model_validate(doc)

    return send(request, cache, build)


@router.get(
    "/indicators/latest",
    response_model=IndicatorsOut,
    summary="The latest approved market indicators",
)
def latest(request: Request, session: DB, cache: Cache) -> Response:
    """CPI, the real deposit rate, VN30 P/E, the USD/VND central rate and the 10-year yield:
    each with its percentile in its own history and a light. Not a forecast and not advice."""
    return _send(request, cache, approved(session), "yet")


@router.get(
    "/indicators/{version}",
    response_model=IndicatorsOut,
    summary="Market indicators for one data month (YYYY-MM)",
)
def by_version(request: Request, version: str, session: DB, cache: Cache) -> Response:
    return _send(request, cache, approved(session, version), version)
