"""Bounded CSV normalization and local dataset storage."""

import csv
import hashlib
import io
import json
import math
import os
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .dependencies import current_user, database
from .entities import DatasetFile, User
from .models import Dataset
from .strategy_schema import Symbol, Timeframe

router = APIRouter(prefix="/api/v1", tags=["datasets"])
MAX_BYTES = 10_000_000
FIELDS = ("timestamp", "open", "high", "low", "close", "volume")
INTERVALS = {"M1": 60, "M5": 300, "M15": 900, "H1": 3600, "H4": 14400, "D1": 86400}
ROOT = Path(
    os.environ.get("DATASET_STORAGE", Path(__file__).resolve().parents[2] / "storage" / "datasets")
).resolve()


def digest(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()


def storage_path(key: str) -> Path:
    path = (ROOT / key).resolve()
    if not path.is_relative_to(ROOT) or path == ROOT:
        raise ValueError("Invalid storage key")
    return path


def store(raw: bytes, suffix: str) -> str:
    ROOT.mkdir(parents=True, exist_ok=True)
    key = str(uuid4()) + suffix
    with storage_path(key).open("xb") as handle:
        handle.write(raw)
    return key


def normalize(raw: bytes, mapping: dict[str, str], zone: str, timeframe: str) -> tuple[list, dict]:
    if len(raw) > MAX_BYTES:
        raise ValueError("File exceeds 10 MB")
    if set(mapping) != set(FIELDS) or len(set(mapping.values())) != len(FIELDS):
        raise ValueError("Mapping must contain six distinct columns")
    try:
        tz = ZoneInfo(zone)
    except (ZoneInfoNotFoundError, ValueError):
        raise ValueError("Unknown timezone") from None
    try:
        reader = csv.DictReader(io.StringIO(raw.decode("utf-8-sig")), strict=True)
        if not reader.fieldnames or not set(mapping.values()) <= set(reader.fieldnames):
            raise ValueError("CSV is missing mapped columns")
        if len(set(reader.fieldnames)) != len(reader.fieldnames):
            raise ValueError("Duplicate CSV column names")
        rows: list = []
        errors: list = []
        gaps: list = []
        invalid_count = 0
        previous = None
        for line, row in enumerate(reader, 2):
            if line > 100001:
                raise ValueError("File exceeds 100,000 rows")
            try:
                stamp = datetime.fromisoformat(row[mapping["timestamp"]].replace("Z", "+00:00"))
                if stamp.tzinfo is None:
                    first = stamp.replace(tzinfo=tz, fold=0)
                    second = stamp.replace(tzinfo=tz, fold=1)
                    if first.utcoffset() != second.utcoffset():
                        raise ValueError("Ambiguous or nonexistent local timestamp")
                    stamp = first
                stamp = stamp.astimezone(timezone.utc)
                if stamp.microsecond:
                    raise ValueError("Timestamps must use whole seconds")
                prices = [float(row[mapping[k]]) for k in FIELDS[1:]]
                op, high, low, close, volume = prices
                if (
                    not all(math.isfinite(x) for x in prices)
                    or max(op, high, low, close) > 100_000_000
                    or volume > 1e18
                    or min(op, high, low, close) <= 0
                    or volume < 0
                ):
                    raise ValueError("Invalid numeric value")
                if high < max(op, close) or low > min(op, close):
                    raise ValueError("Inconsistent OHLC")
                if previous is not None:
                    seconds = (stamp - previous).total_seconds()
                    if seconds <= 0:
                        raise ValueError("Duplicate or out-of-order timestamp")
                    if seconds != INTERVALS[timeframe] and len(gaps) < 100:
                        gaps.append({"after": previous.isoformat(), "seconds": seconds})
                previous = stamp
                rows.append([stamp.isoformat(), op, high, low, close, volume])
            except (ValueError, TypeError, KeyError, AttributeError, OverflowError) as exc:
                invalid_count += 1
                if len(errors) < 20:
                    errors.append(
                        {
                            "row": line,
                            "reason": str(exc)
                            if isinstance(exc, ValueError)
                            and str(exc)
                            in {
                                "Invalid numeric value",
                                "Inconsistent OHLC",
                                "Duplicate or out-of-order timestamp",
                                "Ambiguous or nonexistent local timestamp",
                                "Timestamps must use whole seconds",
                            }
                            else "Invalid timestamp or number",
                        }
                    )
        if invalid_count:
            raise ValueError(json.dumps({"invalid_rows": invalid_count, "examples": errors}))
        if len(rows) < 2:
            raise ValueError("At least two candles required")
        return rows, {"gap_examples": gaps, "gap_examples_capped": len(gaps) == 100}
    except (UnicodeDecodeError, csv.Error):
        raise ValueError("Invalid UTF-8 CSV format") from None


def dataset_data(d: Dataset) -> dict:
    return {
        "id": d.id,
        "symbol": d.symbol,
        "timeframe": d.timeframe,
        "checksum": d.checksum,
        "source_timezone": d.source_timezone,
        "row_count": d.row_count,
        "start": d.start_time,
        "end": d.end_time,
        "metadata": d.metadata_json,
        "created_at": d.created_at,
    }


def owned_dataset(db: Session, dataset_id: str, user_id: str) -> Dataset:
    d = db.scalar(select(Dataset).where(Dataset.id == dataset_id, Dataset.owner_id == user_id))
    if not d:
        raise HTTPException(404, "Dataset not found")
    return d


def load_candles(db: Session, dataset_id: str) -> list:
    file = db.scalar(
        select(DatasetFile).where(
            DatasetFile.dataset_id == dataset_id, DatasetFile.kind == "NORMALIZED"
        )
    )
    if not file:
        raise ValueError("Normalized dataset file missing")
    raw = storage_path(file.storage_key).read_bytes()
    if digest(raw) != file.checksum:
        raise ValueError("Dataset checksum mismatch")
    return json.loads(raw)


@router.post("/datasets", status_code=201)
def upload_dataset(
    file: UploadFile = File(),
    symbol: Symbol = Form(),
    timeframe: Timeframe = Form(),
    source_timezone: str = Form("UTC", max_length=64),
    column_mapping: str | None = Form(None, max_length=4096),
    user: User = Depends(current_user),
    db: Session = Depends(database),
) -> dict:
    raw = file.file.read(MAX_BYTES + 1)
    try:
        from .providers import CSVProvider, ProviderRequest

        mapping = json.loads(column_mapping) if column_mapping else {k: k for k in FIELDS}
        if not isinstance(mapping, dict) or not all(isinstance(v, str) for v in mapping.values()):
            raise ValueError("Invalid column mapping")
        payload = CSVProvider().load(
            ProviderRequest(symbol, timeframe, raw, mapping, source_timezone)
        )
    except (ValueError, TypeError) as exc:
        raise HTTPException(422, str(exc)) from None
    return persist_dataset(db, user.id, symbol, timeframe, payload)


def persist_dataset(db: Session, user_id: str, symbol: str, timeframe: str, payload) -> dict:
    raw, rows = payload.raw, payload.rows
    checksum = digest(raw)
    existing = db.scalar(
        select(Dataset).where(
            Dataset.owner_id == user_id,
            Dataset.symbol == symbol,
            Dataset.timeframe == timeframe,
            Dataset.checksum == checksum,
        )
    )
    if existing:
        raise HTTPException(409, "Dataset already imported")
    d = Dataset(
        owner_id=user_id,
        symbol=symbol,
        timeframe=timeframe,
        checksum=checksum,
        candles=[],
        source_timezone=payload.timezone,
        row_count=len(rows),
        start_time=datetime.fromisoformat(rows[0][0]),
        end_time=datetime.fromisoformat(rows[-1][0]),
        metadata_json=payload.metadata,
    )
    db.add(d)
    keys = []
    try:
        db.flush()
        for kind, data, suffix in (
            ("SOURCE", raw, payload.suffix),
            ("NORMALIZED", json.dumps(rows, separators=(",", ":")).encode(), ".json"),
        ):
            key = store(data, suffix)
            keys.append(key)
            db.add(
                DatasetFile(
                    dataset_id=d.id,
                    storage_key=key,
                    checksum=digest(data),
                    kind=kind,
                    size_bytes=len(data),
                )
            )
        db.commit()
    except Exception as exc:
        db.rollback()
        for key in keys:
            storage_path(key).unlink(missing_ok=True)
        if isinstance(exc, IntegrityError):
            raise HTTPException(409, "Dataset already imported") from None
        raise
    return dataset_data(d)


@router.get("/datasets")
def list_datasets(
    user: User = Depends(current_user),
    db: Session = Depends(database),
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
) -> list:
    return [
        dataset_data(d)
        for d in db.scalars(
            select(Dataset)
            .where(Dataset.owner_id == user.id)
            .order_by(Dataset.created_at.desc())
            .offset(offset)
            .limit(limit)
        )
    ]


@router.get("/datasets/{dataset_id}")
def get_dataset(
    dataset_id: str, user: User = Depends(current_user), db: Session = Depends(database)
) -> dict:
    return dataset_data(owned_dataset(db, dataset_id, user.id))
