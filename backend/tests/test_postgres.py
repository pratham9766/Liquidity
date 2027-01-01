"""Optional PostgreSQL verification against a disposable CI database."""

import os
import subprocess
import sys
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, delete, select, text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session, sessionmaker

from app.dependencies import database
from app.entities import Activity, Repository, User
from app.jobs import claim
from app.main import app
from app.models import Run, Strategy, Version
from app.providers import reserve_request

URL = os.environ.get("TEST_POSTGRES_URL")


@pytest.mark.skipif(not URL, reason="Disposable PostgreSQL URL not configured")
def test_postgres_constraints_and_locking():
    engine = create_engine(URL)
    try:
        with engine.connect() as connection:
            transaction = connection.begin()
            with Session(bind=connection, join_transaction_mode="create_savepoint") as db:
                user = User(email=f"{uuid4()}@example.com", password_hash="test-only")
                db.add(user)
                db.flush()
                repo = Repository(owner_id=user.id, name="Test")
                db.add(repo)
                db.flush()
                strategy = Strategy(repository_id=repo.id, name="Test")
                db.add(strategy)
                db.flush()
                version = Version(strategy_id=strategy.id, number=1, spec={})
                db.add(version)
                db.flush()
                assert (
                    db.scalar(
                        select(Repository)
                        .where(Repository.id == repo.id)
                        .with_for_update(skip_locked=True)
                    )
                    is not None
                )
                with pytest.raises(DBAPIError), db.begin_nested():
                    db.execute(
                        text("UPDATE strategy_versions SET notes='changed' WHERE id=:id"),
                        {"id": version.id},
                    )
            transaction.rollback()
    finally:
        engine.dispose()


@pytest.mark.skipif(not URL, reason="Disposable PostgreSQL URL not configured")
def test_postgres_api_and_worker(monkeypatch, tmp_path):
    """Requires a migrated, disposable database. Immutable versions are retained."""
    from app import ingestion

    engine = create_engine(URL)
    sessions = sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(ingestion, "ROOT", tmp_path / "datasets")

    def pg_database():
        with sessions() as db:
            yield db

    app.dependency_overrides[database] = pg_database
    try:
        with TestClient(app) as client:

            def user():
                name = "pg" + uuid4().hex[:16]
                password = "a long verification password"
                response = client.post(
                    "/api/v1/auth/register",
                    json={"email": name + "@example.com", "username": name, "password": password},
                )
                assert response.status_code == 201, response.text
                login = client.post(
                    "/api/v1/auth/login",
                    json={"email": name + "@example.com", "password": password},
                )
                assert login.status_code == 200
                return response.json()["id"], {
                    "Authorization": "Bearer " + login.json()["access_token"]
                }

            owner_id, owner = user()
            outsider_id, outsider = user()
            repo = client.post(
                "/api/v1/repositories", headers=owner, json={"name": "PG test"}
            ).json()["id"]
            assert client.get(f"/api/v1/repositories/{repo}", headers=outsider).status_code == 404
            invitation = client.post(
                f"/api/v1/repositories/{repo}/invitations",
                headers=owner,
                json={"user_id": outsider_id, "role": "VIEWER"},
            )
            assert invitation.status_code == 201
            assert (
                client.post(
                    f"/api/v1/invitations/{invitation.json()['id']}/accept", headers=outsider
                ).status_code
                == 200
            )
            assert client.get(f"/api/v1/repositories/{repo}", headers=outsider).status_code == 200
            assert (
                client.put(
                    f"/api/v1/repositories/{repo}", headers=outsider, json={"name": "Forbidden"}
                ).status_code
                == 403
            )
            spec = {
                "symbol": "EURUSD",
                "timeframe": "M15",
                "entry": [
                    {
                        "operator": "above",
                        "left": {"kind": "close"},
                        "right": {"kind": "constant", "value": 0},
                    }
                ],
            }
            strategy = client.post(
                f"/api/v1/repositories/{repo}/strategies",
                headers=owner,
                json={"name": "PG", "spec": spec},
            )
            assert strategy.status_code == 201, strategy.text
            csv = (
                "timestamp,open,high,low,close,volume\n"
                "2026-01-01T00:00:00Z,1.1,1.1,1.1,1.1,1\n"
                "2026-01-01T00:15:00Z,1.1,1.103,1.0995,1.102,2\n"
                "2026-01-01T00:30:00Z,1.102,1.102,1.102,1.102,3\n"
            )
            datasets = []
            for headers in (owner, outsider):
                response = client.post(
                    "/api/v1/datasets",
                    headers=headers,
                    data={"symbol": "EURUSD", "timeframe": "M15"},
                    files={"file": ("x.csv", csv)},
                )
                assert response.status_code == 201, response.text
                datasets.append(response.json()["id"])
            assert datasets[0] != datasets[1]
            assert (
                client.get(f"/api/v1/datasets/{datasets[0]}", headers=outsider).status_code == 404
            )
            body = {
                "dataset_id": datasets[0],
                "version_id": strategy.json()["version"]["id"],
                "config": {"account_currency": "USD", "capital": 10000},
            }
            response = client.post("/api/v1/backtests", headers=owner, json=body)
            assert response.status_code == 202, response.text
            run_id = response.json()["id"]
            assert client.get(f"/api/v1/backtests/{run_id}", headers=outsider).status_code == 200
            assert (
                client.get(f"/api/v1/backtests/{run_id}/candles", headers=outsider).status_code
                == 403
            )
            with sessions() as locked:
                locked.execute(select(Run).where(Run.id == run_id).with_for_update()).scalar_one()
                with sessions() as competing:
                    assert claim(competing) is None
                locked.rollback()
            worker = subprocess.run(
                [sys.executable, "-m", "app.worker", "--once"],
                cwd=Path(__file__).resolve().parents[1],
                env={**os.environ, "DATABASE_URL": URL, "DATASET_STORAGE": str(ingestion.ROOT)},
                capture_output=True,
                text=True,
                timeout=30,
            )
            assert worker.returncode == 0, worker.stderr
            result = client.get(f"/api/v1/backtests/{run_id}/summary", headers=owner)
            assert result.status_code == 200, result.text
            assert result.json()["user_id"] == owner_id
            assert (
                client.get(f"/api/v1/backtests/{run_id}/series", headers=owner).status_code == 200
            )
            for endpoint in (
                "candles",
                "indicators",
                "markers",
                "drawdown",
                "monthly",
                "distribution",
            ):
                chart = client.get(f"/api/v1/backtests/{run_id}/{endpoint}", headers=owner)
                assert chart.status_code == 200, chart.text
                expected = 403 if endpoint in ("candles", "indicators") else 200
                assert (
                    client.get(
                        f"/api/v1/backtests/{run_id}/{endpoint}", headers=outsider
                    ).status_code
                    == expected
                )
            try:
                with sessions() as db:
                    reserve_request(db, owner_id)
                with sessions() as db, pytest.raises(HTTPException) as limited:
                    reserve_request(db, owner_id)
                assert limited.value.status_code == 429
            finally:
                with sessions.begin() as db:
                    db.execute(
                        delete(Activity).where(
                            Activity.actor_id == owner_id,
                            Activity.kind == "provider.alphavantage.request",
                        )
                    )
    finally:
        app.dependency_overrides.pop(database, None)
        engine.dispose()
