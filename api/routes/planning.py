"""GET /planning/stress-scenarios/latest and /planning/stress-scenarios/{version}.

Approved stress scenarios for the portfolio check-up (Phase 2, P2-3). Drafts never leave the
review app. The check-up itself runs in the browser; nothing a visitor types reaches this API.
"""

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import Response

from api.common import send
from api.deps import DB, Cache
from api.schemas import StressScenariosOut
from core.models import StressScenarioSet
from core.planning.stress import approved

router = APIRouter(tags=["planning"])


def _send(request: Request, cache: Cache, row: StressScenarioSet | None, label: str) -> Response:
    if row is None:
        raise HTTPException(404, f"no approved stress scenarios {label}")

    def build() -> StressScenariosOut:
        doc = {
            **row.payload,
            "approved_at": row.approved_at,
            "payload_sha256": row.payload_sha256,
        }
        return StressScenariosOut.model_validate(doc)

    return send(request, cache, build)


@router.get(
    "/planning/stress-scenarios/latest",
    response_model=StressScenariosOut,
    summary="The latest approved stress scenarios",
)
def latest(request: Request, session: DB, cache: Cache) -> Response:
    """Historical scenarios (2008, 2011, 2022): each asset class's total return over the window,
    in VND. Hand-entered figures are flagged as estimates with their source. Not a forecast and
    not investment advice."""
    return _send(request, cache, approved(session), "yet")


@router.get(
    "/planning/stress-scenarios/{version}",
    response_model=StressScenariosOut,
    summary="One version of the stress scenarios",
)
def by_version(request: Request, version: str, session: DB, cache: Cache) -> Response:
    return _send(request, cache, approved(session, version), f"v{version}")
