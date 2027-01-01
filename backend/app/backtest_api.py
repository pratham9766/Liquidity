"""Authenticated backtest submission, results, and comparisons."""

import difflib
import math
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .api_schemas import JobResponse, ResultResponse
from .dependencies import current_user, database, repository_access
from .domain import Strict
from .engine import ENGINE_VERSION, ExecutionConfig, validate_execution
from .entities import BacktestResult, EquityPoint, ExecutionLog, Trade, User
from .ingestion import owned_dataset
from .jobs import ACTIVE, log_event
from .models import Run, Version
from .security import utcnow
from .strategy_api import strategy_access
from .strategy_schema import StrategyDSL

router = APIRouter(prefix="/api/v1", tags=["backtests"])


class Submit(Strict):
    dataset_id: str = Field(min_length=1, max_length=36)
    version_id: str = Field(min_length=1, max_length=36)
    config: ExecutionConfig


def run_data(run: Run) -> dict:
    return {
        "id": run.id,
        "user_id": run.user_id,
        "repository_id": run.repository_id,
        "dataset_id": run.dataset_id,
        "version_id": run.version_id,
        "engine_version": run.engine_version,
        "config": run.config,
        "status": run.status,
        "error_code": run.error_code,
        "created_at": run.created_at,
        "started_at": run.started_at,
        "finished_at": run.finished_at,
    }


def accessible_run(db: Session, run_id: str, user_id: str) -> Run:
    run = db.get(Run, run_id)
    if not run or not run.repository_id:
        raise HTTPException(404, "Backtest not found")
    repository_access(db, run.repository_id, user_id)
    return run


@router.post("/backtests", status_code=202, response_model=JobResponse)
def submit(
    body: Submit,
    user: User = Depends(current_user),
    db: Session = Depends(database),
    idempotency_key: str | None = Header(None, max_length=80),
) -> dict:
    # Serialize submissions for one user when PostgreSQL is used.
    db.scalar(select(User).where(User.id == user.id).with_for_update())
    if idempotency_key:
        existing = db.scalar(
            select(Run).where(Run.user_id == user.id, Run.request_key == idempotency_key)
        )
        if existing:
            if (
                existing.dataset_id,
                existing.version_id,
                ExecutionConfig.model_validate(existing.config).model_dump(),
            ) != (
                body.dataset_id,
                body.version_id,
                body.config.model_dump(),
            ):
                raise HTTPException(409, "Idempotency key used for a different request")
            accessible_run(db, existing.id, user.id)
            return run_data(existing)
    version = db.get(Version, body.version_id)
    if not version:
        raise HTTPException(404, "Version not found")
    strategy, repo = strategy_access(db, version.strategy_id, user.id, "COLLABORATOR")
    if strategy.execution_type != "DSL":
        raise HTTPException(503, "Python sandbox is not available")
    dataset = owned_dataset(db, body.dataset_id, user.id)
    if (
        body.config.share_chart_data
        and (dataset.metadata_json or {}).get("source_type", "CSV") != "CSV"
    ):
        raise HTTPException(403, "External provider data cannot be shared")
    try:
        validate_execution(
            StrategyDSL.model_validate(version.spec), body.config, dataset.symbol, dataset.timeframe
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
    count = db.scalar(
        select(func.count()).select_from(Run).where(Run.user_id == user.id, Run.status.in_(ACTIVE))
    )
    if (count or 0) >= 2:
        raise HTTPException(429, "At most two active backtests are allowed")
    run = Run(
        user_id=user.id,
        repository_id=repo.id,
        dataset_id=dataset.id,
        version_id=version.id,
        engine_version=ENGINE_VERSION,
        config=body.config.model_dump(),
        result={},
        status="QUEUED",
        request_key=idempotency_key,
    )
    db.add(run)
    try:
        db.flush()
        log_event(db, run.id, "Queued")
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Duplicate submission") from None
    return run_data(run)


@router.get("/repositories/{repo_id}/backtests")
def list_runs(
    repo_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(database),
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    status: Literal["QUEUED", "RUNNING", "COMPLETED", "FAILED", "CANCELLED"] | None = None,
) -> list:
    repository_access(db, repo_id, user.id)
    query = select(Run).where(Run.repository_id == repo_id)
    if status:
        query = query.where(Run.status == status)
    return [
        run_data(r)
        for r in db.scalars(query.order_by(Run.created_at.desc()).offset(offset).limit(limit))
    ]


@router.get("/backtests/{run_id}", response_model=JobResponse)
def get_run(
    run_id: str, user: User = Depends(current_user), db: Session = Depends(database)
) -> dict:
    return run_data(accessible_run(db, run_id, user.id))


@router.post("/backtests/{run_id}/cancel", response_model=JobResponse)
def cancel(
    run_id: str, user: User = Depends(current_user), db: Session = Depends(database)
) -> dict:
    run = accessible_run(db, run_id, user.id)
    assert run.repository_id is not None
    repository_access(db, run.repository_id, user.id, "COLLABORATOR")
    locked = db.scalar(select(Run).where(Run.id == run_id).with_for_update())
    if not locked:
        raise HTTPException(404, "Backtest not found")
    run = locked
    if run.status not in ("QUEUED", "RUNNING"):
        raise HTTPException(409, "Job cannot be cancelled")
    run.status, run.finished_at = "CANCELLED", utcnow()
    log_event(db, run.id, "Cancelled; an active calculation may finish in the worker")
    db.commit()
    return run_data(run)


@router.get("/backtests/{run_id}/results", response_model=ResultResponse)
@router.get("/backtests/{run_id}/summary", response_model=ResultResponse)
def results(
    run_id: str, user: User = Depends(current_user), db: Session = Depends(database)
) -> dict:
    run = accessible_run(db, run_id, user.id)
    result = db.get(BacktestResult, run_id)
    if run.status != "COMPLETED" or not result:
        raise HTTPException(409, "Result is not available")
    version = db.get(Version, run.version_id)
    if not version:
        raise HTTPException(404, "Version not found")
    return {
        **run_data(run),
        "strategy_id": version.strategy_id,
        "dataset_checksum": result.dataset_checksum,
        "execution_type": "DSL",
        "metrics": result.metrics,
    }


@router.get("/backtests/{run_id}/trades")
def trades(
    run_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(database),
    offset: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=1000),
) -> list:
    accessible_run(db, run_id, user.id)
    return [
        {
            "entry_time": t.entry_time,
            "exit_time": t.exit_time,
            "side": t.side,
            "lots": t.lots,
            "entry_price": t.entry_price,
            "exit_price": t.exit_price,
            "gross_pnl": t.gross_pnl,
            "commission": t.commission,
            "swap": t.swap,
            "spread_cost": t.spread_cost,
            "slippage_cost": t.slippage_cost,
            "net_pnl": t.net_pnl,
            "reason": t.reason,
        }
        for t in db.scalars(
            select(Trade)
            .where(Trade.run_id == run_id)
            .order_by(Trade.sequence)
            .offset(offset)
            .limit(limit)
        )
    ]


@router.get("/backtests/{run_id}/equity")
def equity(
    run_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(database),
    offset: int = Query(0, ge=0),
    limit: int = Query(500, ge=1, le=2000),
) -> list:
    accessible_run(db, run_id, user.id)
    return [
        {"timestamp": p.timestamp, "equity": p.equity}
        for p in db.scalars(
            select(EquityPoint)
            .where(EquityPoint.run_id == run_id)
            .order_by(EquityPoint.sequence)
            .offset(offset)
            .limit(limit)
        )
    ]


@router.get("/backtests/{run_id}/logs")
def logs(run_id: str, user: User = Depends(current_user), db: Session = Depends(database)) -> list:
    accessible_run(db, run_id, user.id)
    return [
        {"message": x.message, "created_at": x.created_at}
        for x in db.scalars(
            select(ExecutionLog)
            .where(ExecutionLog.run_id == run_id)
            .order_by(ExecutionLog.created_at)
            .limit(100)
        )
    ]


@router.get("/analytics/compare")
def compare(
    left: str, right: str, user: User = Depends(current_user), db: Session = Depends(database)
) -> dict:
    a, b = accessible_run(db, left, user.id), accessible_run(db, right, user.id)
    if a.repository_id != b.repository_id:
        raise HTTPException(422, "Compare runs in the same repository")
    ra, rb = db.get(BacktestResult, left), db.get(BacktestResult, right)
    if a.status != "COMPLETED" or b.status != "COMPLETED" or not ra or not rb:
        raise HTTPException(409, "Both results must be complete")
    va, vb = db.get(Version, a.version_id), db.get(Version, b.version_id)
    if not va or not vb:
        raise HTTPException(404, "Version not found")

    def curve(run_id: str) -> list:
        count = (
            db.scalar(
                select(func.count()).select_from(EquityPoint).where(EquityPoint.run_id == run_id)
            )
            or 0
        )
        step = max(1, math.ceil(count / 1000))
        points = db.scalars(
            select(EquityPoint)
            .where(
                EquityPoint.run_id == run_id,
                (EquityPoint.sequence % step == 0) | (EquityPoint.sequence == count - 1),
            )
            .order_by(EquityPoint.sequence)
        )
        return [{"timestamp": p.timestamp, "equity": p.equity} for p in points]

    source_diff = list(
        difflib.unified_diff(
            (va.source or "").splitlines(),
            (vb.source or "").splitlines(),
            fromfile=va.id,
            tofile=vb.id,
            lineterm="",
        )
    )
    return {
        "left": {**run_data(a), "metrics": ra.metrics, "checksum": ra.dataset_checksum},
        "right": {**run_data(b), "metrics": rb.metrics, "checksum": rb.dataset_checksum},
        "same_dataset": ra.dataset_checksum == rb.dataset_checksum,
        "same_config": a.config == b.config,
        "left_spec": va.spec,
        "right_spec": vb.spec,
        "source_changed": va.source != vb.source,
        "source_diff": source_diff,
        "left_equity": curve(left),
        "right_equity": curve(right),
    }
