"""Quarterly SoiVí view (Phase 2, P2-5): draft checks, review flow, append-only, API."""

import datetime as dt
from collections.abc import Iterator
from pathlib import Path
from typing import Any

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
from core.house_view.draft import HouseViewError, next_version, parse, quarter_label, skeleton
from pipeline.fetch.storage import MemoryStore
from review_app.app import create_app
from tests.cma.test_blocks import DOC
from tests.cma.test_run import market_data, store

CLASSES = ["cash_vnd", "eq_large", "gold"]


def filled(classes: list[str] = CLASSES) -> dict[str, Any]:
    doc: dict[str, Any] = yaml.safe_load(skeleton("2027Q1", [(c, c) for c in classes], "Hùng"))
    doc["title"] = "Lãi suất chạm đáy"
    doc["summary"] = "Đoạn một.\n\nĐoạn hai."
    doc["tilts"]["eq_large"] = {"tilt": 1, "reason": "Định giá thấp so với lịch sử."}
    for i, s in enumerate(doc["scenarios"]):
        s["text"] = f"Kịch bản {i + 1}."
    return doc


# --------------------------------------------------------------------------- drafts


def test_quarters() -> None:
    assert quarter_label("2027Q1") == "Quý 1/2027"
    assert quarter_label("2027Q1", "en") == "Q1 2027"
    assert next_version("2027Q4", dt.date(2027, 1, 1)) == "2028Q1"
    assert next_version("2027Q2", dt.date(2027, 1, 1)) == "2027Q3"
    assert next_version(None, dt.date(2026, 12, 22)) == "2027Q1"
    assert next_version(None, dt.date(2027, 5, 1)) == "2027Q3"
    with pytest.raises(HouseViewError):
        quarter_label("2027-Q1")


def test_a_filled_skeleton_parses() -> None:
    draft = parse(filled(), CLASSES)
    assert draft.version == "2027Q1" and draft.author == "Hùng"
    assert [(t.asset_class, t.tilt) for t in draft.tilts] == [
        ("cash_vnd", 0),
        ("eq_large", 1),
        ("gold", 0),
    ]
    assert [s.probability for s in draft.scenarios] == [60, 20, 20]


def test_the_empty_skeleton_is_not_publishable() -> None:
    doc = yaml.safe_load(skeleton("2027Q1", [(c, c) for c in CLASSES]))
    with pytest.raises(HouseViewError, match=r"author|title"):
        parse(doc, CLASSES)


def _set(path: str, value: Any) -> Any:
    def change(d: dict[str, Any]) -> None:
        *keys, last = path.split(".")
        node: Any = d
        for k in keys:
            node = node[int(k)] if isinstance(node, list) else node[k]
        if value is _DROP:
            del node[last]
        elif isinstance(node, list):
            node[int(last)] = value
        else:
            node[last] = value

    return change


_DROP = object()


@pytest.mark.parametrize(
    ("change", "message"),
    [
        (_set("version", "2027-1"), "2027Q1"),
        (_set("tilts.gold", _DROP), "tilts.gold"),
        (_set("tilts.bitcoin", {"tilt": 0, "reason": ""}), "không có trong VNCMA"),
        (_set("tilts.gold", {"tilt": 2, "reason": "x"}), "-1, 0 hoặc 1"),
        (_set("tilts.gold", {"tilt": True, "reason": "x"}), "-1, 0 hoặc 1"),
        (_set("tilts.gold", {"tilt": -1, "reason": ""}), "tilts.gold.reason"),
        (_set("scenarios.0.probability", 70), "110%"),
        (_set("scenarios.0.probability", 0), "1 đến 99"),
        (_set("scenarios.2", _DROP), "đúng 3"),
        (_set("scenarios.1.text", ""), "scenarios\\[2\\].text"),
        (_set("summary", "  "), "summary"),
    ],
)
def test_bad_drafts_are_refused(change: Any, message: str) -> None:
    doc = filled()
    if message == "đúng 3":
        doc["scenarios"].pop()
    else:
        change(doc)
    with pytest.raises(HouseViewError, match=message):
        parse(doc, CLASSES)


# --------------------------------------------------------------------------- review and API


@pytest.fixture
def released(db: Session) -> str:
    store(db, market_data())
    run = create_run(db, parse_cma(DOC), "QA")
    approve_release(db, run.id, "2027.1", "Nguyễn Văn A")
    db.flush()
    return "2027.1"


@pytest.fixture
def review(db: Session, tmp_path: Path) -> Iterator[TestClient]:
    conn = db.connection()
    assert isinstance(conn, Connection)
    app = create_app(
        Settings(review_username="r", review_password="p", site_revalidate_url=""),
        session_factory=lambda: Session(bind=conn, join_transaction_mode="create_savepoint"),
        store=MemoryStore(),
        house_view_dir=tmp_path,
    )
    with TestClient(app) as c:
        c.auth = ("r", "p")
        yield c


HX = {"HX-Request": "true"}


@pytest.mark.db
def test_write_preview_approve_publish(
    db: Session, released: str, review: TestClient, tmp_path: Path
) -> None:
    index = review.get("/house-view")
    assert index.status_code == 200 and "2027Q1" in index.text  # suggested quarter

    made = review.post("/house-view/new", data={"version": "2027Q1", "author": "Hùng"}, headers=HX)
    assert made.status_code == 204 and made.headers["HX-Redirect"] == "/house-view/2027Q1"
    file = tmp_path / "2027Q1.yaml"
    skel = yaml.safe_load(file.read_text("utf-8"))
    assert skel["author"] == "Hùng" and "eq_large" in skel["tilts"]  # classes of the release
    again = review.post("/house-view/new", data={"version": "2027Q1", "author": "x"}, headers=HX)
    assert again.status_code == 409

    page = review.get("/house-view/2027Q1")
    assert "Bản nháp" in page.text and "title: cần nội dung" in page.text
    assert (
        review.post(
            "/house-view/2027Q1/approve", data={"reviewer_name": "A"}, headers=HX
        ).status_code
        == 409
    )

    doc = filled(list(skel["tilts"]))
    file.write_text(yaml.safe_dump(doc, allow_unicode=True), "utf-8")
    page = review.get("/house-view/2027Q1")
    assert "Lãi suất chạm đáy" in page.text and "Duyệt và phát hành" in page.text
    assert (
        review.post(
            "/house-view/2027Q1/approve", data={"reviewer_name": " "}, headers=HX
        ).status_code
        == 409
    )
    ok = review.post(
        "/house-view/2027Q1/approve", data={"reviewer_name": "Nguyễn Văn B"}, headers=HX
    )
    assert ok.status_code == 204
    assert "Đã duyệt" in review.get("/house-view/2027Q1").text

    file.write_text("version: broken", "utf-8")  # the published view no longer reads the file
    assert "Lãi suất chạm đáy" in review.get("/house-view/2027Q1").text
    dup = review.post("/house-view/2027Q1/approve", data={"reviewer_name": "C"}, headers=HX)
    assert dup.status_code == 409 and "đã được duyệt" in dup.text

    for table in ("house_view_release", "house_view_value"):
        with pytest.raises(DBAPIError, match="append-only"), db.begin_nested():
            db.execute(text(f"DELETE FROM {table}"))
    rows = db.execute(
        text("select asset_class, tilt from house_view_value order by asset_class")
    ).all()
    assert ("eq_large", 1) in rows and len(rows) == len(skel["tilts"])

    from tests.api.conftest import Clock, make_client

    with make_client(db, MemoryStore(), Clock()) as api:
        body = api.get("/house-view/latest").json()
        assert body["version"] == "2027Q1" and body["quarter"] == "Quý 1/2027"
        assert body["cma_release"] == released and body["approved_by"] == "Nguyễn Văn B"
        eq = next(t for t in body["tilts"] if t["asset_class"] == "eq_large")
        assert eq["tilt"] == 1 and eq["cma_expected_return"] is not None
        assert [r["version"] for r in api.get("/house-view/releases").json()["releases"]] == [
            "2027Q1"
        ]
        assert api.get("/house-view/2027Q1").status_code == 200
        assert api.get("/house-view/2026Q4").status_code == 404


@pytest.mark.db
def test_no_release_yet(db: Session, review: TestClient) -> None:
    assert "Chưa có bản VNCMA" in review.get("/house-view").text
    made = review.post("/house-view/new", data={"version": "2027Q1", "author": "x"}, headers=HX)
    assert made.status_code == 409
    assert review.get("/house-view/2027-1").status_code == 404

    from tests.api.conftest import Clock, make_client

    with make_client(db, MemoryStore(), Clock()) as api:
        assert api.get("/house-view/latest").status_code == 404
        assert api.get("/house-view/releases").json() == {"releases": []}
