"""Stress scenarios for the portfolio check-up (Phase 2, P2-3): config, computation, approval."""

import copy
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import pytest
import yaml
from fastapi.testclient import TestClient
from sqlalchemy import Connection, text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from core.cma.config import parse_config as parse_cma
from core.cma.release import approve as approve_release
from core.cma.run import create_run
from core.config import Settings
from core.planning.stress import (
    CLASSES,
    StressError,
    approve,
    build,
    load_config,
    parse_config,
    window_return,
)
from pipeline.fetch.storage import MemoryStore
from review_app.app import create_app
from tests.cma.test_blocks import DOC
from tests.cma.test_run import market_data, store

CONFIG: dict[str, Any] = yaml.safe_load(
    Path("data/planning/stress_scenarios.yaml").read_text("utf-8")
)
RELEASE = {"version": "2027.1", "as_of": "2026-10-31"}


def frame() -> pd.DataFrame:
    """Monthly log returns 2021-01..2023-06: every class 1% a month, gold missing 2022-05."""
    idx = pd.date_range("2021-01-31", "2023-06-30", freq="ME")
    cols = ["cash_vnd", "gov_bond", "corp_bond", "eq_large", "eq_midsmall", "gold", "usd"]
    f = pd.DataFrame(np.log1p(0.01), index=idx, columns=cols)
    f.loc["2022-05-31", "gold"] = np.nan
    f.loc["2022-01-31":"2022-12-31", "eq_large"] = np.log1p(-0.05)  # type: ignore[misc]
    return f


def edited(change: Any) -> dict[str, Any]:
    doc = copy.deepcopy(CONFIG)
    change(doc)
    return doc


def scenario(doc: dict[str, Any], sid: str) -> dict[str, Any]:
    return next(s for s in doc["scenarios"] if s["id"] == sid)


def eq08(doc: dict[str, Any]) -> dict[str, Any]:
    """The 2008 large-cap shock, a typical manual entry."""
    shock: dict[str, Any] = scenario(doc, "2008")["shocks"]["eq_large"]
    return shock


# --------------------------------------------------------------------------- config


def test_the_shipped_config_parses() -> None:
    cfg = load_config()
    assert cfg.version == "1"
    assert [s.id for s in cfg.scenarios] == ["2008", "2011", "2022"]
    assert {s.method for s in cfg.scenarios} == {"manual", "data"}
    for s in cfg.scenarios:
        for shock in s.shocks.values():
            assert shock.source.startswith("http") and shock.retrieved
    assert len(cfg.sha256) == 64


@pytest.mark.parametrize(
    ("change", "message"),
    [
        (lambda d: eq08(d).pop("source"), "source"),
        (lambda d: eq08(d).update(source="VDSC"), "URL"),
        (lambda d: eq08(d).update(retrieved="hôm nay"), "date"),
        (lambda d: eq08(d).update(percent="-66"), "number"),
        (lambda d: eq08(d).update(percent=-100), "100%"),
        (lambda d: scenario(d, "2008")["shocks"].update(bitcoin=eq08(d)), "unknown"),
        (lambda d: scenario(d, "2008")["shocks"].update(real_estate=eq08(d)), "never"),
        (lambda d: scenario(d, "2008").update(shocks={}), "needs shocks"),
        (
            lambda d: scenario(d, "2022").update(shocks={"eq_large": {"percent": -30}}),
            "hand-entered",
        ),
        (lambda d: scenario(d, "2022").update(method="guess"), "method"),
        (lambda d: scenario(d, "2022").update({"from": "2022-12", "to": "2022-01"}), "from <= to"),
        (lambda d: scenario(d, "2022").update({"from": "2022-13"}), "YYYY-MM"),
        (lambda d: scenario(d, "2011").update(id="2008"), "duplicate"),
        (lambda d: d.pop("version"), "version"),
        (lambda d: d.update(scenarios=[]), "at least one"),
    ],
)
def test_malformed_configs_are_refused(change: Any, message: str) -> None:
    with pytest.raises(StressError, match=message):
        parse_config(edited(change))


# --------------------------------------------------------------------------- computation


def test_window_return_compounds_and_refuses_gaps() -> None:
    f = frame()
    assert window_return(f["cash_vnd"], "2022-01", "2022-12") == pytest.approx(1.01**12 - 1)
    assert window_return(f["eq_large"], "2022-01", "2022-12") == pytest.approx(0.95**12 - 1)
    assert window_return(f["gold"], "2022-01", "2022-12") is None  # one month missing
    assert window_return(f["gold"], "2022-06", "2022-12") == pytest.approx(1.01**7 - 1)
    assert window_return(f["cash_vnd"], "2019-01", "2019-12") is None  # before the data


def test_build_data_and_manual_scenarios() -> None:
    doc = build(load_config(), frame(), RELEASE)
    assert doc["release"] == "2027.1" and doc["classes"] == list(CLASSES)
    by = {s["id"]: {r["asset_class"]: r for r in s["shocks"]} for s in doc["scenarios"]}

    y2022 = by["2022"]
    assert y2022["eq_large"]["percent"] == f"{100 * (0.95**12 - 1):.2f}"
    assert y2022["cash_vnd"]["percent"] == f"{100 * (1.01**12 - 1):.2f}"
    assert y2022["eq_large"]["estimate"] is False
    assert y2022["gold"]["percent"] is None and "Không đủ dữ liệu" in y2022["gold"]["note"]
    assert y2022["eq_global"]["percent"] is None  # no column at all
    assert "quỹ trái phiếu" in y2022["corp_bond"]["note"]  # per-class note from the config

    y2008 = by["2008"]
    assert y2008["eq_large"]["percent"] == "-65.95" and y2008["eq_large"]["estimate"] is True
    assert y2008["eq_large"]["source"].startswith("https://")
    assert y2008["gold"]["percent"] is None and "Không có số liệu" in y2008["gold"]["note"]

    for s in doc["scenarios"]:  # property is recorded, never stressed
        re_row = next(r for r in s["shocks"] if r["asset_class"] == "real_estate")
        assert re_row["percent"] is None
    assert "không phải lời khuyên đầu tư" in doc["disclaimer"]["vi"]
    assert build(load_config(), frame(), RELEASE) == doc  # deterministic


# --------------------------------------------------------------------------- database


@pytest.fixture
def released(db: Session) -> str:
    store(db, market_data())
    run = create_run(db, parse_cma(DOC), "QA")
    approve_release(db, run.id, "2027.1", "Nguyễn Văn A")
    db.flush()
    return "2027.1"


@pytest.fixture
def review(db: Session) -> Iterator[TestClient]:
    conn = db.connection()
    assert isinstance(conn, Connection)
    app = create_app(
        Settings(review_username="r", review_password="p", site_revalidate_url=""),
        session_factory=lambda: Session(bind=conn, join_transaction_mode="create_savepoint"),
        store=MemoryStore(),
    )
    with TestClient(app) as c:
        c.auth = ("r", "p")
        yield c


@pytest.mark.db
def test_approve_needs_a_release_and_a_reviewer(db: Session) -> None:
    with pytest.raises(StressError, match="reviewer"):
        approve(db, "  ", frame=frame())
    with pytest.raises(StressError, match="no VNCMA release"):
        approve(db, "A", frame=frame())


@pytest.mark.db
def test_review_app_approves_once_and_the_api_serves_it(
    db: Session, released: str, review: TestClient
) -> None:
    page = review.get("/planning/stress")
    assert page.status_code == 200 and "Bản nháp" in page.text and "ước tính" in page.text
    hx = {"HX-Request": "true"}
    url = "/planning/stress/approve"
    assert review.post(url, data={"reviewer_name": " "}, headers=hx).status_code == 409
    assert review.post(url, data={"reviewer_name": "Nguyễn Văn A"}, headers=hx).status_code == 204
    assert "Đã duyệt" in review.get("/planning/stress").text
    again = review.post(url, data={"reviewer_name": "B"}, headers=hx)
    assert again.status_code == 409 and "bump the version" in again.text
    with pytest.raises(DBAPIError, match="append-only"), db.begin_nested():
        db.execute(text("UPDATE stress_scenario_set SET approved_by = 'x'"))
    with pytest.raises(DBAPIError, match="append-only"), db.begin_nested():
        db.execute(text("DELETE FROM stress_scenario_set"))

    from tests.api.conftest import Clock, make_client

    with make_client(db, MemoryStore(), Clock()) as api:
        body = api.get("/planning/stress-scenarios/latest").json()
        assert body["version"] == "1" and body["release"] == released
        assert body["approved_by"] == "Nguyễn Văn A" and len(body["payload_sha256"]) == 64
        ids = [s["id"] for s in body["scenarios"]]
        assert ids == ["2008", "2011", "2022"]
        y2022 = {r["asset_class"]: r for r in body["scenarios"][2]["shocks"]}
        assert y2022["eq_large"]["percent"] is not None  # computed from the stored series
        assert body["scenarios"][0]["start"] == "2008-01"
        assert api.get("/planning/stress-scenarios/1").status_code == 200
        assert api.get("/planning/stress-scenarios/9").status_code == 404


@pytest.mark.db
def test_api_answers_404_before_any_approval(db: Session) -> None:
    from tests.api.conftest import Clock, make_client

    with make_client(db, MemoryStore(), Clock()) as api:
        assert api.get("/planning/stress-scenarios/latest").status_code == 404
