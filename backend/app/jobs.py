"""Durable PostgreSQL job queue and worker orchestration."""

import logging
from datetime import datetime, timedelta

from sqlalchemy import insert, select, update
from sqlalchemy.orm import Session

from .engine import ExecutionConfig, simulate, validate_execution
from .entities import BacktestResult, EquityPoint, ExecutionLog, Trade
from .ingestion import load_candles
from .models import Dataset, Run, Strategy, Version
from .security import utcnow
from .strategy_schema import StrategyDSL

log = logging.getLogger(__name__)
ACTIVE = ("PENDING", "QUEUED", "RUNNING")


def log_event(db: Session, run_id: str, message: str) -> None:
    db.add(ExecutionLog(run_id=run_id, message=message))


def claim(db: Session) -> str | None:
    candidate = db.scalar(
        select(Run.id)
        .where(Run.status == "QUEUED", Run.user_id.is_not(None))
        .order_by(Run.created_at, Run.id)
        .with_for_update(skip_locked=True)
        .limit(1)
    )
    if not candidate:
        db.rollback()
        return None
    changed = db.execute(
        update(Run)
        .where(Run.id == candidate, Run.status == "QUEUED")
        .values(status="RUNNING", started_at=utcnow())
        .returning(Run.id)
    ).scalar_one_or_none()
    if changed:
        log_event(db, changed, "Worker started")
    db.commit()
    return changed


def run_claimed(db: Session, run_id: str) -> None:
    try:
        run = db.get(Run, run_id)
        if not run or run.status != "RUNNING":
            return
        dataset = db.get(Dataset, run.dataset_id)
        version = db.get(Version, run.version_id)
        if not dataset or not version or not run.repository_id or not run.user_id:
            raise ValueError("Incomplete job references")
        strategy = db.get(Strategy, version.strategy_id)
        if not dataset or not version or not strategy or strategy.execution_type != "DSL":
            raise ValueError("Unsupported execution")
        # Recheck access at execution time after membership revocation.
        from .dependencies import repository_access

        repository_access(db, run.repository_id, run.user_id, "COLLABORATOR")
        if dataset.owner_id != run.user_id:
            raise ValueError("Dataset ownership changed")
        spec = StrategyDSL.model_validate(version.spec)
        config = ExecutionConfig.model_validate(run.config)
        validate_execution(spec, config, dataset.symbol, dataset.timeframe)
        rows = load_candles(db, dataset.id)
        checksum, repository_id, user_id = dataset.checksum, run.repository_id, run.user_id
        db.rollback()
        result = simulate(spec, config, rows)
        current = db.scalar(select(Run).where(Run.id == run_id).with_for_update())
        if not current or current.status != "RUNNING":
            db.rollback()
            return
        repository_access(db, repository_id, user_id, "COLLABORATOR")
        db.add(BacktestResult(run_id=run_id, metrics=result["metrics"], dataset_checksum=checksum))
        for start in range(0, len(result["trades"]), 1000):
            batch = []
            for i, trade in enumerate(result["trades"][start : start + 1000], start):
                batch.append(
                    {
                        **trade,
                        "run_id": run_id,
                        "sequence": i,
                        "entry_time": datetime.fromisoformat(trade["entry_time"]),
                        "exit_time": datetime.fromisoformat(trade["exit_time"]),
                    }
                )
            db.execute(insert(Trade), batch)
        for start in range(0, len(result["equity"]), 1000):
            batch = [
                {
                    "run_id": run_id,
                    "sequence": i,
                    "timestamp": datetime.fromisoformat(stamp),
                    "equity": equity,
                }
                for i, (stamp, equity) in enumerate(result["equity"][start : start + 1000], start)
            ]
            db.execute(insert(EquityPoint), batch)
        current.status, current.finished_at = "COMPLETED", utcnow()
        log_event(db, run_id, "Simulation completed")
        db.commit()
    except Exception:
        db.rollback()
        log.exception("Backtest failed run_id=%s", run_id)
        changed = db.execute(
            update(Run)
            .where(Run.id == run_id, Run.status == "RUNNING")
            .values(status="FAILED", error_code="EXECUTION_FAILED", finished_at=utcnow())
            .returning(Run.id)
        ).scalar_one_or_none()
        if changed:
            log_event(db, run_id, "Simulation failed; consult server logs")
        db.commit()


def expire_abandoned(db: Session) -> None:
    # A crashed worker cannot finish a stale job. Never automatically replay it.
    stale = list(
        db.scalars(
            update(Run)
            .where(Run.status == "RUNNING", Run.started_at < utcnow() - timedelta(hours=1))
            .values(status="FAILED", error_code="WORKER_TIMEOUT", finished_at=utcnow())
            .returning(Run.id)
        )
    )
    for run_id in stale:
        log_event(db, run_id, "Worker lease expired")
    db.commit()
