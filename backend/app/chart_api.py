"""Authenticated chart and analytics contracts. Times are UTC Unix seconds."""

from datetime import datetime, timezone
from math import floor

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .backtest_api import accessible_run
from .dependencies import current_user, database
from .engine import indicator_values
from .entities import EquityPoint, Trade, User
from .ingestion import load_candles, owned_dataset
from .models import Dataset, Version
from .strategy_schema import Indicator, StrategyDSL

router = APIRouter(prefix="/api/v1", tags=["charts"])


def unix_time(value: str | datetime) -> int:
    stamp = datetime.fromisoformat(value) if isinstance(value, str) else value
    if stamp.tzinfo is None:
        stamp = stamp.replace(tzinfo=timezone.utc)
    if stamp.microsecond:
        raise HTTPException(409, "Chart timestamps must use whole seconds")
    return int(stamp.timestamp())


def page(items: list, offset: int, limit: int, total: int) -> dict:
    next_offset = offset + len(items)
    return {
        "items": items,
        "offset": offset,
        "limit": limit,
        "total": total,
        "next_offset": next_offset if next_offset < total else None,
    }


def candle_page(rows: list, offset: int, limit: int) -> dict:
    items = [
        {
            "time": unix_time(r[0]),
            "open": r[1],
            "high": r[2],
            "low": r[3],
            "close": r[4],
            "volume": r[5] if len(r) > 5 else None,
        }
        for r in rows[offset : offset + limit]
    ]
    return page(items, offset, limit, len(rows))


def chart_dataset(db: Session, run_id: str, user_id: str) -> tuple:
    run = accessible_run(db, run_id, user_id)
    dataset = db.get(Dataset, run.dataset_id)
    if not dataset:
        raise HTTPException(404, "Dataset not found")
    if dataset.owner_id != user_id:
        source = (dataset.metadata_json or {}).get("source_type", "CSV")
        if not run.config.get("share_chart_data") or source != "CSV":
            raise HTTPException(403, "Dataset chart sharing is not enabled")
    return run, dataset


@router.get("/datasets/{dataset_id}/candles")
def dataset_candles(
    dataset_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(database),
    offset: int = Query(0, ge=0),
    limit: int = Query(500, ge=1, le=2000),
) -> dict:
    owned_dataset(db, dataset_id, user.id)
    return candle_page(load_candles(db, dataset_id), offset, limit)


@router.get("/backtests/{run_id}/candles")
def run_candles(
    run_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(database),
    offset: int = Query(0, ge=0),
    limit: int = Query(500, ge=1, le=2000),
) -> dict:
    _, dataset = chart_dataset(db, run_id, user.id)
    return candle_page(load_candles(db, dataset.id), offset, limit)


@router.get("/backtests/{run_id}/indicators")
def indicators(
    run_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(database),
    offset: int = Query(0, ge=0),
    limit: int = Query(500, ge=1, le=2000),
) -> dict:
    run, dataset = chart_dataset(db, run_id, user.id)
    version = db.get(Version, run.version_id)
    if not version:
        raise HTTPException(404, "Version not found")
    spec = StrategyDSL.model_validate(version.spec)
    rows = load_candles(db, dataset.id)
    keys = sorted(
        {
            (operand.kind, operand.period)
            for condition in spec.entry + spec.exit
            for operand in (condition.left, condition.right)
            if isinstance(operand, Indicator)
        }
    )
    closes = [r[4] for r in rows]
    series = []
    for kind, period in keys:
        values = indicator_values(closes, kind, period)
        series.append(
            {
                "name": f"{kind}:{period}",
                "values": [
                    {"time": unix_time(rows[i][0]), "value": values[i]}
                    for i in range(offset, min(offset + limit, len(rows)))
                    if values[i] is not None
                ],
            }
        )
    return {
        "series": series,
        "offset": offset,
        "limit": limit,
        "total": len(rows),
        "next_offset": offset + limit if offset + limit < len(rows) else None,
    }


def completed_run(db: Session, run_id: str, user_id: str):
    run = accessible_run(db, run_id, user_id)
    if run.status != "COMPLETED":
        raise HTTPException(409, "Backtest is not complete")
    return run


@router.get("/backtests/{run_id}/markers")
def markers(
    run_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(database),
    offset: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=1000),
) -> dict:
    completed_run(db, run_id, user.id)
    total = db.scalar(select(func.count()).select_from(Trade).where(Trade.run_id == run_id)) or 0
    trades = db.scalars(
        select(Trade)
        .where(Trade.run_id == run_id)
        .order_by(Trade.sequence)
        .offset(offset)
        .limit(limit)
    )
    items = []
    for trade in trades:
        long = trade.side == "long"
        items.extend(
            [
                {
                    "time": unix_time(trade.entry_time),
                    "position": "belowBar" if long else "aboveBar",
                    "shape": "arrowUp" if long else "arrowDown",
                    "color": "#22c55e" if long else "#ef4444",
                    "text": f"{trade.side} entry",
                    "sequence": trade.sequence,
                },
                {
                    "time": unix_time(trade.exit_time),
                    "position": "aboveBar" if long else "belowBar",
                    "shape": "circle",
                    "color": "#64748b",
                    "text": trade.reason,
                    "sequence": trade.sequence,
                },
            ]
        )
    items.sort(key=lambda item: item["time"])
    return {
        "items": items,
        "offset": offset,
        "limit": limit,
        "total_trades": total,
        "next_offset": offset + limit if offset + limit < total else None,
    }


@router.get("/backtests/{run_id}/series")
@router.get("/backtests/{run_id}/equity-series")
@router.get("/backtests/{run_id}/drawdown")
def equity_series(
    run_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(database),
    offset: int = Query(0, ge=0),
    limit: int = Query(500, ge=1, le=2000),
) -> dict:
    run = completed_run(db, run_id, user.id)
    total = (
        db.scalar(select(func.count()).select_from(EquityPoint).where(EquityPoint.run_id == run_id))
        or 0
    )
    rolling_peak = func.max(EquityPoint.equity).over(order_by=EquityPoint.sequence).label("peak")
    query = (
        select(EquityPoint.timestamp, EquityPoint.equity, rolling_peak, EquityPoint.sequence)
        .where(EquityPoint.run_id == run_id)
        .subquery()
    )
    rows = db.execute(
        select(query.c.timestamp, query.c.equity, query.c.peak)
        .order_by(query.c.sequence)
        .offset(offset)
        .limit(limit)
    )
    capital = float(run.config["capital"])
    items = []
    for stamp, value, peak in rows:
        value, peak = float(value), max(capital, float(peak))
        amount = max(0, peak - value)
        items.append(
            {
                "time": unix_time(stamp),
                "equity": value,
                "drawdown_amount": amount,
                "drawdown_pct": amount / peak * 100 if peak else 0,
            }
        )
    return page(items, offset, limit, total)


@router.get("/backtests/{run_id}/monthly")
def monthly(
    run_id: str, user: User = Depends(current_user), db: Session = Depends(database)
) -> list:
    run = completed_run(db, run_id, user.id)
    rows = db.execute(
        select(EquityPoint.timestamp, EquityPoint.equity)
        .where(EquityPoint.run_id == run_id)
        .order_by(EquityPoint.sequence)
        .execution_options(yield_per=1000)
    )
    closes: dict[str, float] = {}
    for stamp, equity in rows:
        if stamp.tzinfo is not None:
            stamp = stamp.astimezone(timezone.utc)
        closes[stamp.strftime("%Y-%m")] = float(equity)
    previous = float(run.config["capital"])
    result = []
    for month, closing in closes.items():
        change = closing - previous
        result.append(
            {
                "month": month,
                "opening_equity": previous,
                "closing_equity": closing,
                "net_change": change,
                "return_pct": change / previous * 100 if previous > 0 else None,
            }
        )
        previous = closing
    return result


@router.get("/backtests/{run_id}/distribution")
def distribution(
    run_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(database),
    bins: int = Query(10, ge=1, le=50),
) -> list:
    completed_run(db, run_id, user.id)
    values = [float(v) for v in db.scalars(select(Trade.net_pnl).where(Trade.run_id == run_id))]
    if not values:
        return []
    low, high = min(values), max(values)
    if low == high:
        return [{"lower": low, "upper": high, "count": len(values)}]
    width = (high - low) / bins
    counts = [0] * bins
    for value in values:
        counts[min(bins - 1, floor((value - low) / width))] += 1
    return [
        {"lower": low + i * width, "upper": low + (i + 1) * width, "count": count}
        for i, count in enumerate(counts)
    ]
