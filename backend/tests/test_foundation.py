from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from app import health
from app.main import app


@pytest.fixture(scope="module")
def migrated_database():
    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    config.set_main_option(
        "script_location", str(Path(__file__).resolve().parents[1] / "migrations")
    )
    command.upgrade(config, "head")
    command.check(config)


def test_liveness_and_ui():
    with TestClient(app) as client:
        assert client.get("/api/health/live").json() == {"status": "ok"}
        assert client.get("/").status_code == 200


def test_readiness_requires_migration(migrated_database):
    with TestClient(app) as client:
        assert client.get("/api/health/ready").json() == {"status": "ready"}


def test_readiness_hides_database_errors(monkeypatch):
    class Unavailable:
        def connect(self):
            raise SQLAlchemyError("sensitive connection details")

    monkeypatch.setattr(health, "engine", Unavailable())
    with TestClient(app) as client:
        response = client.get("/api/health/ready")
        assert response.status_code == 503
        assert response.json() == {"status": "not_ready"}
        assert client.get("/api/health/live").status_code == 200


def test_readiness_rejects_outdated_migration(migrated_database, monkeypatch):
    monkeypatch.setattr(health, "expected_revision", lambda: "future")
    with TestClient(app) as client:
        assert client.get("/api/health/ready").status_code == 503


def test_local_research_flow(migrated_database):
    from datetime import datetime, timedelta, timezone

    start = datetime(2026, 1, 1, tzinfo=timezone.utc)
    lines = ["timestamp,open,high,low,close"]
    for i, price in enumerate([10, 9, 8, 7, 8, 9, 10, 11, 10, 9, 8, 7]):
        stamp = (start + timedelta(minutes=15 * i)).isoformat()
        lines.append(f"{stamp},{price},{price},{price},{price}")
    with TestClient(app) as client:
        dataset = client.post(
            "/api/datasets",
            data={"symbol": "EURUSD", "timeframe": "M15"},
            files={"file": ("test.csv", "\n".join(lines).encode(), "text/csv")},
        )
        assert dataset.status_code == 201
        strategy = client.post("/api/strategies", json={"name": "Test", "fast": 2, "slow": 3})
        assert strategy.status_code == 201
        config = {"dataset_id": dataset.json()["id"], "version_id": strategy.json()["version_id"]}
        first = client.post("/api/backtests", json=config)
        second = client.post("/api/backtests", json=config)
        assert first.status_code == second.status_code == 201
        assert first.json()["result"] == second.json()["result"]
        assert len(client.get("/api/backtests").json()) == 2
