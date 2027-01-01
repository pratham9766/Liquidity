"""Private API, authorization, job, and migration integration tests."""

from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text, update
from sqlalchemy.exc import DBAPIError

from app.db import Session
from app.entities import LoginSession
from app.jobs import claim, run_claimed
from app.main import app
from app.security import token_hash, utcnow

PASSWORD = "a long test password"
SPEC = {
    "symbol": "EURUSD",
    "timeframe": "M15",
    "entry": [
        {
            "operator": "crosses_above",
            "left": {"kind": "close"},
            "right": {"kind": "constant", "value": 1.1},
        }
    ],
    "risk": {"risk_percent": 1, "stop_pips": 10, "reward_multiple": 2},
}
CSV = """timestamp,open,high,low,close,volume
2026-01-01T00:00:00Z,1.1,1.1001,1.0999,1.1,10
2026-01-01T00:15:00Z,1.1,1.1002,1.0999,1.1001,11
2026-01-01T00:30:00Z,1.1,1.103,1.0995,1.101,12
"""


def test_strategy_lab_validation_and_version_metadata(client, make_user):
    owner_id, owner, _ = make_user("labowner")
    viewer_id, viewer, _ = make_user("labviewer")
    repo = client.post("/api/v1/repositories", headers=owner, json={"name": "Lab"}).json()["id"]
    invite = client.post(
        f"/api/v1/repositories/{repo}/invitations",
        headers=owner,
        json={"user_id": viewer_id, "role": "VIEWER"},
    ).json()["id"]
    assert client.post(f"/api/v1/invitations/{invite}/accept", headers=viewer).status_code == 200
    validate = f"/api/v1/repositories/{repo}/strategy-validation"
    response = client.post(validate, headers=owner, json={"spec": SPEC})
    assert response.status_code == 200, response.text
    assert response.json()["spec"]["side"] == "long"
    assert client.post(validate, headers=viewer, json={"spec": SPEC}).status_code == 403
    invalid = {
        **SPEC,
        "entry": [{"operator": "or", "left": {"kind": "close"}, "right": {"kind": "close"}}],
    }
    assert client.post(validate, headers=owner, json={"spec": invalid}).status_code == 422
    assert client.get(f"/api/v1/repositories/{repo}/strategies", headers=owner).json() == []
    created = client.post(
        f"/api/v1/repositories/{repo}/strategies", headers=owner, json={"name": "Lab", "spec": SPEC}
    ).json()
    assert created["creator_id"] == owner_id and created["current_version"] == 1
    sid = created["id"]
    version = client.post(
        f"/api/v1/strategies/{sid}/versions",
        headers=owner,
        json={"spec": {**SPEC, "side": "short"}, "notes": "Short side"},
    )
    assert version.status_code == 201
    stale = client.post(
        f"/api/v1/strategies/{sid}/versions",
        headers=owner,
        json={"spec": SPEC, "base_version_id": created["version"]["id"]},
    )
    assert stale.status_code == 409
    current = client.get(f"/api/v1/strategies/{sid}", headers=viewer).json()
    assert current["current_version"] == 2 and current["current_version_id"] == version.json()["id"]
    assert (
        client.post(
            f"/api/v1/strategies/{sid}/versions", headers=viewer, json={"spec": SPEC}
        ).status_code
        == 403
    )
    assert client.delete(f"/api/v1/strategies/{sid}", headers=viewer).status_code == 403
    comparison = client.get(
        f"/api/v1/strategies/{sid}/versions/compare",
        headers=viewer,
        params={"left": created["version"]["id"], "right": version.json()["id"]},
    )
    assert comparison.status_code == 200 and comparison.json()["diff"]


@pytest.fixture
def client():
    with TestClient(app, raise_server_exceptions=True) as c:
        yield c


@pytest.fixture
def make_user(client):
    def create(name):
        registered = client.post(
            "/api/v1/auth/register",
            json={"email": name + "@example.com", "username": name, "password": PASSWORD},
        )
        assert registered.status_code == 201, registered.text
        login = client.post(
            "/api/v1/auth/login", json={"email": name + "@example.com", "password": PASSWORD}
        )
        assert login.status_code == 200, login.text
        tokens = login.json()
        return (
            registered.json()["id"],
            {"Authorization": "Bearer " + tokens["access_token"]},
            tokens,
        )

    return create


def test_auth_lifecycle(client, make_user):
    uid, headers, tokens = make_user("alice")
    assert client.get("/api/v1/users/me").status_code == 401
    me = client.get("/api/v1/users/me", headers=headers)
    assert me.json()["id"] == uid and "password" not in me.text
    assert (
        client.post(
            "/api/v1/auth/login", json={"email": "alice@example.com", "password": "wrong"}
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/v1/auth/register",
            json={"email": "alice@example.com", "username": "alice2", "password": PASSWORD},
        ).status_code
        == 409
    )
    rotated = client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert rotated.status_code == 200
    assert (
        client.post(
            "/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]}
        ).status_code
        == 401
    )
    assert client.get("/api/v1/users/me", headers=headers).status_code == 401
    new = rotated.json()
    new_headers = {"Authorization": "Bearer " + new["access_token"]}
    assert client.post("/api/v1/auth/logout", headers=new_headers).status_code == 204
    assert client.get("/api/v1/users/me", headers=new_headers).status_code == 401
    assert (
        client.post(
            "/api/v1/auth/refresh", json={"refresh_token": new["refresh_token"]}
        ).status_code
        == 401
    )


def test_expiration_and_validation(client, make_user):
    _, headers, tokens = make_user("expired")
    with Session.begin() as db:
        db.execute(
            update(LoginSession)
            .where(LoginSession.access_hash == token_hash(tokens["access_token"]))
            .values(access_expires=utcnow() - timedelta(seconds=1))
        )
    assert client.get("/api/v1/users/me", headers=headers).status_code == 401
    bad = client.post(
        "/api/v1/auth/register", json={"email": "bad", "username": "x", "password": "secret"}
    )
    assert bad.status_code == 422 and "secret" not in bad.text
    assert client.get("/api/strategies").status_code == 410
    assert client.get("/api/health/ready").status_code == 200
    with Session.begin() as db:
        db.execute(
            update(LoginSession)
            .where(LoginSession.refresh_hash == token_hash(tokens["refresh_token"]))
            .values(refresh_expires=utcnow() - timedelta(seconds=1))
        )
    assert (
        client.post(
            "/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]}
        ).status_code
        == 401
    )


def test_private_roles_and_versions(client, make_user):
    _, owner, _ = make_user("owner")
    collaborator_id, collaborator, _ = make_user("collab")
    viewer_id, viewer, _ = make_user("viewer")
    repo = client.post("/api/v1/repositories", headers=owner, json={"name": "Private"}).json()["id"]
    path = "/api/v1/repositories/" + repo
    assert client.get(path, headers=viewer).status_code == 404
    assert client.get("/api/v1/repositories", headers=viewer).json() == []
    for uid, role in [(collaborator_id, "COLLABORATOR"), (viewer_id, "VIEWER")]:
        invitation = client.post(
            path + "/invitations", headers=owner, json={"user_id": uid, "role": role}
        )
        assert invitation.status_code == 201
        invite_id = invitation.json()["id"]
        assert (
            client.post(
                "/api/v1/invitations/" + invite_id + "/accept",
                headers=collaborator if uid == collaborator_id else viewer,
            ).status_code
            == 200
        )
    assert client.get(path, headers=viewer).status_code == 200
    assert client.put(path, headers=collaborator, json={"name": "No"}).status_code == 403
    assert (
        client.post(
            path + "/strategies", headers=viewer, json={"name": "No", "spec": SPEC}
        ).status_code
        == 403
    )
    strategy = client.post(
        path + "/strategies", headers=collaborator, json={"name": "Cross", "spec": SPEC}
    )
    assert strategy.status_code == 201, strategy.text
    sid, first = strategy.json()["id"], strategy.json()["version"]["id"]
    second = client.post(
        "/api/v1/strategies/" + sid + "/versions",
        headers=collaborator,
        json={"spec": SPEC, "notes": "Second"},
    )
    assert second.status_code == 201
    assert client.get("/api/v1/strategy-versions/" + first, headers=viewer).json()["number"] == 1
    with pytest.raises(DBAPIError), Session.begin() as db:
        db.execute(text("UPDATE strategy_versions SET notes='changed' WHERE id=:id"), {"id": first})
    assert client.post(path + "/comments", headers=viewer, json={"body": "No"}).status_code == 403
    assert (
        client.post(
            path + "/comments", headers=collaborator, json={"body": "Review", "strategy_id": sid}
        ).status_code
        == 201
    )
    assert client.put(path + "/star", headers=viewer).status_code == 204
    assert client.put(path + "/star", headers=viewer).status_code == 204
    assert client.delete(path + "/members/" + viewer_id, headers=owner).status_code == 204
    assert client.get("/api/v1/strategy-versions/" + first, headers=viewer).status_code == 404
    assert client.delete(path, headers=owner).status_code == 204
    assert client.get(path, headers=collaborator).status_code == 404


def test_backtest_pipeline(client, make_user):
    _, owner, _ = make_user("researcher")
    repo = client.post("/api/v1/repositories", headers=owner, json={"name": "Research"}).json()[
        "id"
    ]
    strategy = client.post(
        f"/api/v1/repositories/{repo}/strategies",
        headers=owner,
        json={"name": "Cross", "spec": SPEC},
    )
    assert strategy.status_code == 201, strategy.text
    version = strategy.json()["version"]["id"]
    dataset = client.post(
        "/api/v1/datasets",
        headers=owner,
        data={"symbol": "EURUSD", "timeframe": "M15"},
        files={"file": ("test.csv", CSV, "text/csv")},
    )
    assert dataset.status_code == 201, dataset.text
    body = {
        "dataset_id": dataset.json()["id"],
        "version_id": version,
        "config": {
            "account_currency": "USD",
            "capital": 10000,
            "spread_pips": 0,
            "slippage_pips": 0,
            "commission_per_lot_side": 2,
            "leverage": 100,
        },
    }
    headers = {**owner, "Idempotency-Key": "test-run"}
    submitted = client.post("/api/v1/backtests", headers=headers, json=body)
    assert submitted.status_code == 202, submitted.text
    run_id = submitted.json()["id"]
    assert client.post("/api/v1/backtests", headers=headers, json=body).json()["id"] == run_id
    assert client.get(f"/api/v1/backtests/{run_id}/results", headers=owner).status_code == 409
    with Session() as db:
        assert claim(db) == run_id
        assert claim(db) is None
        run_claimed(db, run_id)
    result = client.get(f"/api/v1/backtests/{run_id}/results", headers=owner)
    assert result.status_code == 200, result.text
    assert result.json()["metrics"]["total_trades"] == 1
    assert result.json()["metrics"]["net_profit"] == pytest.approx(196)
    trades = client.get(f"/api/v1/backtests/{run_id}/trades", headers=owner).json()
    assert trades[0]["reason"] == "target"
    assert len(client.get(f"/api/v1/backtests/{run_id}/equity", headers=owner).json()) == 3
    assert len(client.get(f"/api/v1/backtests/{run_id}/logs", headers=owner).json()) == 3
    assert client.get(
        "/api/v1/analytics/compare", headers=owner, params={"left": run_id, "right": run_id}
    ).json()["same_dataset"]
    chart = client.get(
        f"/api/v1/backtests/{run_id}/candles", headers=owner, params={"limit": 2}
    ).json()
    assert len(chart["items"]) == 2 and chart["next_offset"] == 2
    assert isinstance(chart["items"][0]["time"], int)
    series = client.get(f"/api/v1/backtests/{run_id}/drawdown", headers=owner).json()["items"]
    assert len(series) == 3 and all(p["drawdown_pct"] >= 0 for p in series)
    assert (
        len(client.get(f"/api/v1/backtests/{run_id}/markers", headers=owner).json()["items"]) == 2
    )
    assert (
        client.get(f"/api/v1/backtests/{run_id}/monthly", headers=owner).json()[0]["month"]
        == "2026-01"
    )
    assert (
        sum(
            b["count"]
            for b in client.get(f"/api/v1/backtests/{run_id}/distribution", headers=owner).json()
        )
        == 1
    )
    viewer_id, viewer, _ = make_user("chartviewer")
    invite = client.post(
        f"/api/v1/repositories/{repo}/invitations",
        headers=owner,
        json={"user_id": viewer_id, "role": "VIEWER"},
    ).json()["id"]
    assert client.post(f"/api/v1/invitations/{invite}/accept", headers=viewer).status_code == 200
    assert client.get(f"/api/v1/backtests/{run_id}/candles", headers=viewer).status_code == 403
    shared_body = {**body, "config": {**body["config"], "share_chart_data": True}}
    shared_id = client.post("/api/v1/backtests", headers=owner, json=shared_body).json()["id"]
    assert client.get(f"/api/v1/backtests/{shared_id}/candles", headers=viewer).status_code == 200
    assert (
        client.get(f"/api/v1/datasets/{body['dataset_id']}/candles", headers=viewer).status_code
        == 404
    )
    assert client.post(f"/api/v1/backtests/{shared_id}/cancel", headers=owner).status_code == 200
    ema_spec = {
        **SPEC,
        "entry": [
            {
                "operator": "above",
                "left": {"kind": "ema", "period": 2},
                "right": {"kind": "constant", "value": 0},
            }
        ],
    }
    new_version = client.post(
        f"/api/v1/strategies/{strategy.json()['id']}/versions",
        headers=owner,
        json={"spec": ema_spec},
    ).json()["id"]
    chart_run = client.post(
        "/api/v1/backtests", headers=owner, json={**body, "version_id": new_version}
    ).json()["id"]
    series = client.get(f"/api/v1/backtests/{chart_run}/indicators", headers=owner).json()["series"]
    assert series[0]["name"] == "ema:2"
    assert series[0]["values"][0]["value"] == pytest.approx(1.10005)
    assert client.post(f"/api/v1/backtests/{chart_run}/cancel", headers=owner).status_code == 200
    again = client.post("/api/v1/backtests", headers=owner, json=body).json()["id"]
    third = client.post("/api/v1/backtests", headers=owner, json=body).json()["id"]
    assert client.post("/api/v1/backtests", headers=owner, json=body).status_code == 429
    assert (
        client.post(f"/api/v1/backtests/{again}/cancel", headers=owner).json()["status"]
        == "CANCELLED"
    )
    assert (
        client.post(f"/api/v1/backtests/{third}/cancel", headers=owner).json()["status"]
        == "CANCELLED"
    )


def test_python_is_never_executed(client, make_user):
    _, owner, _ = make_user("coder")
    repo = client.post("/api/v1/repositories", headers=owner, json={"name": "Code"}).json()["id"]
    source = "raise RuntimeError('must not execute')\nclass Strategy:\n    def on_bar(self, bar):\n        return None\n"
    strategy = client.post(
        f"/api/v1/repositories/{repo}/strategies",
        headers=owner,
        json={"name": "Python", "execution_type": "PYTHON", "source": source},
    )
    assert strategy.status_code == 201, strategy.text
    response = client.post(
        "/api/v1/backtests",
        headers=owner,
        json={
            "dataset_id": "unused",
            "version_id": strategy.json()["version"]["id"],
            "config": {"account_currency": "USD", "capital": 10000},
        },
    )
    assert response.status_code == 503


def test_request_size_limit(client):
    response = client.post(
        "/api/v1/auth/login", content=b"x" * 300_000, headers={"Content-Type": "application/json"}
    )
    assert response.status_code == 413
    streamed = client.post(
        "/api/v1/auth/login",
        content=iter([b"x" * 150_000, b"x" * 150_000]),
        headers={"Content-Type": "application/json"},
    )
    assert streamed.status_code == 413


def test_dataset_is_private(client, make_user):
    _, owner, _ = make_user("datasetowner")
    _, other, _ = make_user("outsider")
    response = client.post(
        "/api/v1/datasets",
        headers=owner,
        data={"symbol": "EURUSD", "timeframe": "M15"},
        files={"file": ("test.csv", CSV)},
    )
    assert response.status_code == 201
    dataset_id = response.json()["id"]
    assert client.get("/api/v1/datasets", headers=other).json() == []
    assert client.get("/api/v1/datasets/" + dataset_id, headers=other).status_code == 404
