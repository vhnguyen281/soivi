"""Fixtures shared by the VNCMA model-portfolio tests."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Connection
from sqlalchemy.orm import Session

from core.cma.config import parse_config as parse_cma
from core.cma.release import approve as approve_release
from core.cma.run import create_run
from core.config import Settings
from pipeline.fetch.storage import MemoryStore
from review_app.app import create_app
from tests.cma.test_blocks import DOC
from tests.cma.test_run import market_data, store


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
