"""Market indicators (Phase 2, P2-4): percentiles, bands, sentences, approval. No network."""

import copy
import json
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

from core.config import Settings
from core.indicators.compute import (
    IndicatorError,
    band_of,
    build,
    change_12m,
    formatted,
    load_config,
    parse_config,
    percentile,
    real_rate,
)
from core.indicators.release import approve
from pipeline.fetch.storage import MemoryStore
from pipeline.market.monthly import MonthlyReport, message
from review_app.app import create_app
from tests.cma.test_run import store

CONFIG: dict[str, Any] = yaml.safe_load(Path("data/indicators/config.yaml").read_text("utf-8"))
IDX = pd.date_range("2016-01-31", "2026-10-31", freq="ME")


def ramp(lo: float, hi: float, idx: pd.DatetimeIndex = IDX) -> pd.Series:
    return pd.Series(np.linspace(lo, hi, len(idx)), index=idx)


def obs() -> dict[str, pd.Series]:
    return {
        "cpi_total_yoy": ramp(1.0, 5.0),  # rising: latest is the highest
        "pe_vn30": ramp(20.0, 10.0)[IDX >= "2017-12-31"],  # falling: latest is the lowest
        "usdvnd_central": pd.Series(23000.0, index=IDX[IDX >= "2020-01-31"]),  # flat
        "hnx_par_10y": ramp(3.0, 5.0)[::-1].set_axis(IDX).where(IDX < "2026-08-31"),  # ends 2026-07
    }


def edited(change: Any) -> dict[str, Any]:
    doc = copy.deepcopy(CONFIG)
    change(doc)
    return doc


# --------------------------------------------------------------------------- arithmetic


def test_percentile_is_mid_rank() -> None:
    h = pd.Series([1.0, 2.0, 3.0, 4.0])
    assert percentile(h, 4.0) == pytest.approx(87.5)
    assert percentile(h, 1.0) == pytest.approx(12.5)
    assert percentile(pd.Series([2.0, 2.0, 2.0]), 2.0) == pytest.approx(50)
    assert band_of(10, (25, 75)) == "low"
    assert band_of(25, (25, 75)) == "middle"
    assert band_of(75.1, (25, 75)) == "high"


def test_change_12m_and_real_rate() -> None:
    levels = pd.Series(
        [100.0] * 12 + [110.0], index=pd.date_range("2020-01-31", periods=13, freq="ME")
    )
    ch = change_12m(levels)
    assert list(ch.index) == [pd.Timestamp("2021-01-31")]
    assert ch.iloc[0] == pytest.approx(10.0)
    gap = levels.drop(pd.Timestamp("2020-01-31"))
    assert change_12m(gap).empty  # no value a year earlier: nothing, not a guess
    rr = real_rate(
        pd.Series([6.0, 6.5], index=levels.index[:2]), pd.Series([4.0], index=levels.index[1:2])
    )
    assert rr.to_dict() == {levels.index[1]: pytest.approx(2.5)}


def test_formatting_in_both_languages() -> None:
    assert formatted(1234.5, "pct", "vi") == "1.234,50%"
    assert formatted(1234.5, "pct", "en") == "1,234.50%"
    assert formatted(11.36, "ratio", "vi") == "11,4 lần"
    assert formatted(-0.5, "pp", "vi") == "-0,50 điểm %"
    assert formatted(0.7, "pp", "en") == "0.70 pp"


# --------------------------------------------------------------------------- config


def test_the_shipped_config_parses() -> None:
    cfg = load_config()
    assert [i.id for i in cfg.indicators] == [
        "cpi",
        "real_rate",
        "pe_vn30",
        "usdvnd_12m",
        "gov_10y",
    ]
    assert cfg.bands == (25, 75)
    for i in cfg.indicators:
        assert i.source_url.startswith("https://")


@pytest.mark.parametrize(
    ("change", "message_"),
    [
        (lambda d: d.update(bands=[75, 25]), "bands"),
        (lambda d: d["indicators"][0].update(kind="forecast"), "kind"),
        (lambda d: d["indicators"][0].update(lights=["green", "blue", "red"]), "lights"),
        (lambda d: d["indicators"][0].update(source_url="GSO"), "URL"),
        (lambda d: d["indicators"][0]["text_vi"].pop("high"), "exactly"),
        (lambda d: d["indicators"][0]["text_vi"].update(low="{guess}"), "placeholder"),
        (lambda d: d["indicators"][0].update(min_history=200), "min_history"),
        (lambda d: d["indicators"][1].update(id="cpi"), "duplicate"),
    ],
)
def test_malformed_configs_are_refused(change: Any, message_: str) -> None:
    with pytest.raises(IndicatorError, match=message_):
        parse_config(edited(change))


# --------------------------------------------------------------------------- build


def test_build_values_percentiles_lights_and_sentences() -> None:
    savings = pd.Series(6.0, index=IDX[-3:])  # approved rates: the last three months only
    spliced = pd.Series(4.0, index=IDX).combine_first(savings)
    spliced.loc[savings.index] = savings
    doc = build(load_config(), obs(), spliced, savings)
    by = {r["id"]: r for r in doc["indicators"]}
    assert doc["version"] == "2026-10"

    cpi = by["cpi"]
    assert (cpi["value"], cpi["period"], cpi["band"], cpi["light"]) == (
        "5.00",
        "2026-10",
        "high",
        "red",
    )
    assert cpi["history"] == {"start": "2016-11", "end": "2026-10", "months": 120}
    assert cpi["text"].startswith("Lạm phát 5,00%, cao hơn phần lớn 10 năm qua")

    pe = by["pe_vn30"]
    assert (pe["band"], pe["light"], pe["history"]["months"]) == ("low", "green", 107)
    assert "9 năm" in pe["text"]

    fx = by["usdvnd_12m"]  # flat: every 12-month change is 0, so the middle
    assert (fx["value"], fx["percentile"], fx["band"]) == ("0.00", "50", "middle")

    rr = by["real_rate"]  # the current value uses the approved rate: 6 - 5 = 1
    assert rr["value"] == "1.00" and rr["period"] == "2026-10"

    ten = by["gov_10y"]  # three months behind (more than stale_months = 2): shown, no light
    assert ten["period"] == "2026-07" and ten["stale"] is True and ten["light"] is None

    blob = json.dumps(doc)
    assert "23000" not in blob  # no raw series in the payload (vnstock licence)
    assert build(load_config(), obs(), spliced, savings) == doc


def test_short_history_and_missing_data() -> None:
    short = {"cpi_total_yoy": ramp(1, 2, IDX[-20:])}
    doc = build(load_config(), short, pd.Series(dtype=float), pd.Series(dtype=float))
    by = {r["id"]: r for r in doc["indicators"]}
    assert by["cpi"]["percentile"] is None and "20 tháng" in by["cpi"]["text"]
    assert by["pe_vn30"]["value"] is None and by["real_rate"]["value"] is None
    with pytest.raises(IndicatorError, match="no indicator has data"):
        build(load_config(), {}, pd.Series(dtype=float), pd.Series(dtype=float))


def test_monthly_message_mentions_the_indicator_draft() -> None:
    text = message(MonthlyReport(indicators_as_of="2026-10"), "http://r")
    assert "Market indicators 2026-10: draft ready" in text and "http://r/indicators" in text
    assert "already approved" in message(
        MonthlyReport(indicators_as_of="2026-10", indicators_approved=True), "http://r"
    )
    failed = MonthlyReport(indicators_error="boom")
    assert not failed.ok and "Market indicators failed: boom" in message(failed, "http://r")


# --------------------------------------------------------------------------- database


@pytest.fixture
def stored(db: Session) -> None:
    store(db, obs())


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
def test_approve_needs_a_reviewer(db: Session, stored: None) -> None:
    with pytest.raises(IndicatorError, match="reviewer"):
        approve(db, " ")


@pytest.mark.db
def test_review_app_approves_once_and_the_api_serves_it(
    db: Session, stored: None, review: TestClient
) -> None:
    page = review.get("/indicators")
    assert page.status_code == 200 and "Bản nháp" in page.text and "Lạm phát" in page.text
    hx = {"HX-Request": "true"}
    assert (
        review.post("/indicators/approve", data={"reviewer_name": " "}, headers=hx).status_code
        == 409
    )
    ok = review.post("/indicators/approve", data={"reviewer_name": "Nguyễn Văn A"}, headers=hx)
    assert ok.status_code == 204
    assert "Đã duyệt" in review.get("/indicators").text
    again = review.post("/indicators/approve", data={"reviewer_name": "B"}, headers=hx)
    assert again.status_code == 409 and "already approved" in again.text
    with pytest.raises(DBAPIError, match="append-only"), db.begin_nested():
        db.execute(text("UPDATE indicator_release SET approved_by = 'x'"))
    with pytest.raises(DBAPIError, match="append-only"), db.begin_nested():
        db.execute(text("DELETE FROM indicator_release"))

    from tests.api.conftest import Clock, make_client

    with make_client(db, MemoryStore(), Clock()) as api:
        body = api.get("/indicators/latest").json()
        assert body["version"] == "2026-10" and body["approved_by"] == "Nguyễn Văn A"
        cpi = next(i for i in body["indicators"] if i["id"] == "cpi")
        assert cpi["light"] == "red" and cpi["history"]["start"] == "2016-11"
        assert api.get("/indicators/2026-10").status_code == 200
        assert api.get("/indicators/2026-09").status_code == 404


@pytest.mark.db
def test_api_answers_404_before_any_approval(db: Session) -> None:
    from tests.api.conftest import Clock, make_client

    with make_client(db, MemoryStore(), Clock()) as api:
        assert api.get("/indicators/latest").status_code == 404
