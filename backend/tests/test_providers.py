import io
import json

import pytest
from fastapi import HTTPException

from app.db import Session
from app.entities import User
from app.providers import AlphaVantageProvider, ProviderError, ProviderRequest, reserve_request


def test_alpha_adapter_validates_and_preserves_missing_volume(monkeypatch):
    body = {
        "Meta Data": {
            "2. From Symbol": "EUR",
            "3. To Symbol": "USD",
            "5. Interval": "15min",
            "6. Time Zone": "UTC",
        },
        "Time Series FX (15min)": {
            "2026-01-01 00:15:00": {
                "1. open": "1.1",
                "2. high": "1.2",
                "3. low": "1.0",
                "4. close": "1.15",
            },
            "2026-01-01 00:00:00": {
                "1. open": "1.0",
                "2. high": "1.1",
                "3. low": "0.9",
                "4. close": "1.1",
            },
        },
    }

    class Opener:
        def open(self, url, timeout):
            assert url.startswith("https://www.alphavantage.co/query?")
            assert timeout == 10
            return io.BytesIO(json.dumps(body).encode())

    monkeypatch.setattr("app.providers.build_opener", lambda *_: Opener())
    result = AlphaVantageProvider("secret-key-test").load(ProviderRequest("EURUSD", "M15"))
    assert result.rows[0][0] < result.rows[1][0]
    assert result.rows[0][5] is None
    assert result.metadata["source_type"] == "ALPHAVANTAGE"
    body["Meta Data"]["2. From Symbol"] = "GBP"
    with pytest.raises(ProviderError):
        AlphaVantageProvider("secret-key-test").load(ProviderRequest("EURUSD", "M15"))


def test_provider_quota_is_reserved_before_network():
    with Session.begin() as db:
        user = User(email="provider-quota@example.com", password_hash="test-only")
        db.add(user)
        db.flush()
        user_id = user.id
    with Session() as db:
        reserve_request(db, user_id)
        with pytest.raises(HTTPException) as exc:
            reserve_request(db, user_id)
        assert exc.value.status_code == 429
