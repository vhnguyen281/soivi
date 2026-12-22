"""Core/Satellite model portfolios (Phase 2, F4): tilts from the SoiVí view, payload v2."""

import itertools
from typing import Any

import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from core.cma.portfolios import PortfolioError, approve, build, tilted, view_tilts
from core.models import CmaPortfolioSet, CmaRelease, HouseViewRelease
from pipeline.fetch.storage import MemoryStore
from tests.cma.test_portfolios import quick, release_doc

WIDE = [(0.0, 1.0)] * 3
CALM = np.diag([0.01, 0.01, 0.01]) ** 2


def vol(pct: list[int], cov: np.ndarray) -> float:
    w = np.array(pct) / 100
    return float(np.sqrt(w @ cov @ w))


def test_no_tilt_is_the_core() -> None:
    assert tilted([60, 20, 20], [0, 0, 0], WIDE, CALM, 0.5) == [60, 20, 20]


def test_neutral_classes_absorb_in_proportion() -> None:
    # +5 on the middle class; the others give 5 back in the ratio 60:20 (3.75 and 1.25).
    assert tilted([60, 20, 20], [0, 1, 0], WIDE, CALM, 0.5) == [56, 25, 19]
    assert tilted([60, 20, 20], [0, -1, 0], WIDE, CALM, 0.5) == [64, 15, 21]


def test_balanced_tilts_leave_neutral_classes_alone() -> None:
    assert tilted([60, 20, 20], [1, -1, 0], WIDE, CALM, 0.5) == [65, 15, 20]


def test_bounds_and_a_neutral_class_at_zero() -> None:
    bounds = [(0.0, 1.0), (0.0, 0.22), (0.0, 1.0)]
    assert tilted([60, 20, 20], [0, 1, 0], bounds, CALM, 0.5)[1] == 22  # capped by its maximum
    assert tilted([80, 20, 0], [0, -1, 0], WIDE, CALM, 0.5) == [85, 15, 0]  # 0% stays 0%


def test_neutral_classes_full_shrink_the_larger_side() -> None:
    # Only one neutral class, at its +5 limit after absorbing: two underweights of 5 shrink.
    out = tilted([40, 30, 30], [0, -1, -1], WIDE, CALM, 0.5)
    assert out == [45, 28, 27] or out == [45, 27, 28]


def test_volatility_cap_shrinks_every_move() -> None:
    cov = np.diag([0.005, 0.25, 0.01]) ** 2
    core = [80, 10, 10]
    cap = vol(core, cov) + 0.008  # room for a little more risk, not a full +5
    out = tilted(core, [0, 1, 0], WIDE, cov, cap)
    assert 10 < out[1] < 15 and vol(out, cov) <= cap + 1e-9


def test_every_tilt_combination_respects_the_rules() -> None:
    cfg = quick(3)
    base = build(release_doc(), cfg)
    classes = cfg.classes
    for combo in itertools.product([-1, 0, 1], repeat=len(classes)):
        view = {
            "version": "2027Q1",
            "tilts": [{"asset_class": c, "tilt": t} for c, t in zip(classes, combo, strict=True)],
        }
        doc = build(release_doc(), cfg, view, base["portfolios"])
        for core, sat in zip(doc["portfolios"], doc["satellite"]["portfolios"], strict=True):
            assert sum(w["percent"] for w in sat["weights"]) == 100
            cap = max(float(sat["target_volatility"]), float(core["volatility"]))
            assert float(sat["volatility"]) <= cap + 0.005
            for w, c, t in zip(sat["weights"], core["weights"], combo, strict=True):
                lo, hi = cfg.bounds[w["asset_class"]]
                assert w["change"] == w["percent"] - c["percent"] and abs(w["change"]) <= 5
                assert w["change"] * t >= 0  # never against the view
                assert t != 0 or c["percent"] > 0 or w["change"] == 0
                assert w["change"] == 0 or round(100 * lo) <= w["percent"] <= round(100 * hi)


def test_build_payload_version_2() -> None:
    cfg = quick(3)
    core_only = build(release_doc(), cfg)
    assert core_only["payload_version"] == 2 and core_only["satellite"] is None
    view = {
        "version": "2027Q1",
        "quarter": "Quý 1/2027",
        "quarter_en": "Q1 2027",
        "tilts": [
            {"asset_class": "eq_large", "tilt": 1},
            {"asset_class": "real_estate", "tilt": 1},
        ],
    }
    doc = build(release_doc(), cfg, view, core_only["portfolios"])
    assert doc["portfolios"] == core_only["portfolios"]  # the Core never moves
    sat = doc["satellite"]
    assert (
        sat["house_view"] == "2027Q1" and sat["max_tilt_pp"] == 5 and sat["quarter"] == "Quý 1/2027"
    )
    assert [w["tilt"] for w in sat["portfolios"][0]["weights"]] == [0, 0, 0, 1, 0, 0, 0]
    assert view_tilts(view, ["eq_large", "gold"]) == [1, 0]  # real_estate is not a model class
    bad = [dict(p, id="other") for p in core_only["portfolios"]]
    with pytest.raises(PortfolioError, match="does not match"):
        build(release_doc(), cfg, view, bad)


def add_view(db: Session, version: str, tilts: dict[str, int]) -> HouseViewRelease:
    cma = db.scalar(select(CmaRelease))
    assert cma is not None
    payload: dict[str, Any] = {
        "version": version,
        "quarter": f"Quý {version[-1]}/{version[:4]}",
        "quarter_en": f"Q{version[-1]} {version[:4]}",
        "tilts": [{"asset_class": c, "tilt": t} for c, t in tilts.items()],
    }
    row = HouseViewRelease(
        version=version,
        cma_release_id=cma.id,
        author="A",
        approved_by="A",
        payload=payload,
        payload_sha256="0" * 64,
    )
    db.add(row)
    db.flush()
    return row


@pytest.mark.db
def test_a_new_view_needs_a_new_approval(
    db: Session,
    released: str,
    review: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from core.cma import portfolios

    monkeypatch.setattr(portfolios, "load_config", lambda: quick(3))
    hx = {"HX-Request": "true"}
    url = f"/vncma/portfolios/{released}/approve"
    assert review.post(url, data={"reviewer_name": "Nguyễn Văn A"}, headers=hx).status_code == 204
    core = db.scalars(select(CmaPortfolioSet)).one()
    assert core.house_view_release_id is None and core.payload["satellite"] is None

    add_view(db, "2027Q1", {"eq_large": -1, "gov_bond": 1})
    page = review.get(f"/vncma/portfolios/{released}").text
    assert "Bản mới chờ duyệt" in page and "2027Q1" in page
    assert review.post(url, data={"reviewer_name": "Nguyễn Văn B"}, headers=hx).status_code == 204
    assert review.post(url, data={"reviewer_name": "C"}, headers=hx).status_code == 409
    sets = db.scalars(select(CmaPortfolioSet).order_by(CmaPortfolioSet.id)).all()
    assert len(sets) == 2 and sets[1].payload["portfolios"] == core.payload["portfolios"]
    page = review.get(f"/vncma/portfolios/{released}").text
    assert (
        "Satellite theo Góc nhìn" in page
        and "Các lần duyệt" in page
        and "Bản mới chờ duyệt" not in page
    )

    from tests.api.conftest import Clock, make_client

    with make_client(db, MemoryStore(), Clock()) as api:
        body = api.get("/vncma/latest/portfolios").json()
    assert body["payload_version"] == 2 and body["approved_by"] == "Nguyễn Văn B"
    sat = body["satellite"]
    assert sat["house_view"] == "2027Q1" and sat["max_tilt_pp"] == 5
    eq = next(w for w in sat["portfolios"][2]["weights"] if w["asset_class"] == "eq_large")
    assert eq["tilt"] == -1 and eq["change"] < 0

    with pytest.raises(IntegrityError), db.begin_nested():  # one set per release and view
        db.add(
            CmaPortfolioSet(
                release_id=core.release_id,
                house_view_release_id=None,
                methodology_version="1",
                config_sha256="x",
                code_version="x",
                approved_by="x",
                payload={},
                payload_sha256="x",
            )
        )
        db.flush()


@pytest.mark.db
def test_approve_without_a_view_twice_is_refused(db: Session, released: str) -> None:
    approve(db, released, "A", quick(2))
    with pytest.raises(PortfolioError, match="already approved"):
        approve(db, released, "B", quick(2))
