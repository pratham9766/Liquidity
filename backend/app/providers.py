"""Market-data adapters. External access is opt-in and never required for CSV."""

import json
import math
import os
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from threading import Lock
from typing import Literal, Protocol
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, build_opener
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from .dependencies import current_user, database
from .domain import Strict
from .entities import Activity, User
from .security import utcnow

router = APIRouter(prefix="/api/v1", tags=["market data providers"])
_local_lock = Lock()
_intervals = {"M1": "1min", "M5": "5min", "M15": "15min", "H1": "60min"}
_pairs = {"EURUSD", "GBPUSD", "USDJPY"}


@dataclass(frozen=True)
class ProviderRequest:
    symbol: str
    timeframe: str
    raw: bytes = field(default=b"", repr=False)
    mapping: dict[str, str] = field(default_factory=dict)
    timezone: str = "UTC"


@dataclass(frozen=True)
class ProviderData:
    raw: bytes = field(repr=False)
    rows: list = field(repr=False)
    timezone: str
    metadata: dict
    suffix: str


class MarketDataProvider(Protocol):
    def load(self, request: ProviderRequest) -> ProviderData: ...


class CSVProvider:
    def load(self, request: ProviderRequest) -> ProviderData:
        from .ingestion import normalize

        rows, report = normalize(request.raw, request.mapping, request.timezone, request.timeframe)
        return ProviderData(
            request.raw,
            rows,
            request.timezone,
            {"source_type": "CSV", "mapping": request.mapping, **report},
            ".csv",
        )


class ProviderError(Exception):
    """Safe error message without upstream URLs, credentials or response bodies."""


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class AlphaVantageProvider:
    def __init__(self, key: str):
        self._key = key

    def load(self, request: ProviderRequest) -> ProviderData:
        if request.symbol not in _pairs or request.timeframe not in _intervals:
            raise ProviderError("Unsupported pair or timeframe")
        params = urlencode(
            {
                "function": "FX_INTRADAY",
                "from_symbol": request.symbol[:3],
                "to_symbol": request.symbol[3:],
                "interval": _intervals[request.timeframe],
                "outputsize": "full",
                "apikey": self._key,
            }
        )
        try:
            opener = build_opener(NoRedirect())
            with opener.open("https://www.alphavantage.co/query?" + params, timeout=10) as response:
                raw = response.read(5_000_001)
        except (HTTPError, URLError, TimeoutError, OSError):
            raise ProviderError("Market data provider is unavailable") from None
        if len(raw) > 5_000_000 or self._key.encode() in raw:
            raise ProviderError("Invalid provider response")
        try:
            body = json.loads(raw)
            metadata = next(v for k, v in body.items() if k == "Meta Data")
            base = next(v for k, v in metadata.items() if "From Symbol" in k)
            quote = next(v for k, v in metadata.items() if "To Symbol" in k)
            interval = next(v for k, v in metadata.items() if "Interval" in k)
            if base + quote != request.symbol or interval != _intervals[request.timeframe]:
                raise ValueError()
            zone = next(v for k, v in metadata.items() if "Time Zone" in k)
            tz = ZoneInfo(zone)
            series = next(v for k, v in body.items() if k.startswith("Time Series FX"))
            if not isinstance(series, dict) or not 2 <= len(series) <= 100_000:
                raise ValueError()
            rows = []
            for stamp, candle in series.items():
                dt = datetime.fromisoformat(stamp)
                if dt.tzinfo is None:
                    first, second = dt.replace(tzinfo=tz, fold=0), dt.replace(tzinfo=tz, fold=1)
                    if first.utcoffset() != second.utcoffset():
                        raise ValueError()
                    dt = first
                dt = dt.astimezone(timezone.utc)
                op, high, low, close = (
                    float(candle[k]) for k in ("1. open", "2. high", "3. low", "4. close")
                )
                if (
                    dt.microsecond
                    or not all(
                        math.isfinite(x) and 0 < x <= 100_000_000 for x in (op, high, low, close)
                    )
                    or high < max(op, close)
                    or low > min(op, close)
                ):
                    raise ValueError()
                rows.append([dt.isoformat(), op, high, low, close, None])
            rows.sort(key=lambda row: str(row[0]))
            if len({r[0] for r in rows}) != len(rows):
                raise ValueError()
            expected = {"M1": 60, "M5": 300, "M15": 900, "H1": 3600}[request.timeframe]
            gaps: list[dict[str, object]] = []
            for previous, current in zip(rows, rows[1:]):
                seconds = (
                    datetime.fromisoformat(str(current[0]))
                    - datetime.fromisoformat(str(previous[0]))
                ).total_seconds()
                if seconds != expected and len(gaps) < 100:
                    gaps.append({"after": previous[0], "seconds": seconds})
        except (
            ValueError,
            TypeError,
            KeyError,
            StopIteration,
            AttributeError,
            RecursionError,
            ZoneInfoNotFoundError,
        ):
            raise ProviderError("Provider returned no usable FX series") from None
        return ProviderData(
            raw,
            rows,
            zone,
            {
                "source_type": "ALPHAVANTAGE",
                "volume_available": False,
                "chart_sharing_allowed": False,
                "gap_examples": gaps,
                "gap_examples_capped": len(gaps) == 100,
            },
            ".json",
        )


def reserve_request(db: Session, user_id: str) -> None:
    # A transaction-scoped PostgreSQL lock serializes the quota across API processes.
    with _local_lock:
        if db.get_bind().dialect.name == "postgresql":
            db.execute(text("SELECT pg_advisory_xact_lock(73192241)"))
        now = utcnow()
        kind = "provider.alphavantage.request"
        day_count = (
            db.scalar(
                select(func.count())
                .select_from(Activity)
                .where(Activity.kind == kind, Activity.created_at > now - timedelta(days=1))
            )
            or 0
        )
        recent = db.scalar(
            select(Activity.id)
            .where(Activity.kind == kind, Activity.created_at > now - timedelta(minutes=1))
            .limit(1)
        )
        if day_count >= 20 or recent:
            db.rollback()
            raise HTTPException(
                429,
                "Provider request limit reached",
                headers={"Retry-After": "86400" if day_count >= 20 else "60"},
            )
        db.add(Activity(actor_id=user_id, kind=kind))
        db.commit()


class ProviderImport(Strict):
    symbol: Literal["EURUSD", "GBPUSD", "USDJPY"]
    timeframe: Literal["M1", "M5", "M15", "H1"]


@router.post("/datasets/import/alphavantage", status_code=201)
def import_alpha_vantage(
    body: ProviderImport, user: User = Depends(current_user), db: Session = Depends(database)
) -> dict:
    from .ingestion import persist_dataset

    key = os.environ.get("ALPHAVANTAGE_API_KEY", "")
    if (
        not key
        or os.environ.get("ALPHAVANTAGE_ENABLED", "").lower() != "true"
        or os.environ.get("ALPHAVANTAGE_LICENSE_CONFIRMED", "").lower() != "true"
    ):
        raise HTTPException(503, "External provider is not configured")
    if body.symbol not in _pairs or body.timeframe not in _intervals:
        raise HTTPException(422, "Unsupported pair or timeframe")
    reserve_request(db, user.id)
    try:
        payload = AlphaVantageProvider(key).load(ProviderRequest(body.symbol, body.timeframe))
    except ProviderError as exc:
        raise HTTPException(502, str(exc)) from None
    return persist_dataset(db, user.id, body.symbol, body.timeframe, payload)
