"""Private strategy lifecycle and append-only versions."""

import difflib
import json
from datetime import timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .dependencies import current_user, database, repository_access
from .domain import Strict
from .entities import Profile, Repository, User
from .models import Strategy, Version
from .repository_api import event
from .security import utcnow
from .strategy_schema import StrategyDSL, StrategyInput, VersionInput

router = APIRouter(prefix="/api/v1", tags=["strategies"])


class StrategyMetadata(Strict):
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=2000)


class StrategyValidation(Strict):
    spec: StrategyDSL


def strategy_access(
    db: Session, strategy_id: str, user_id: str, role: str = "VIEWER", lock: bool = False
) -> tuple[Strategy, Repository]:
    query = select(Strategy).where(Strategy.id == strategy_id, Strategy.deleted_at.is_(None))
    if lock:
        query = query.with_for_update()
    strategy = db.scalar(query)
    if not strategy or not strategy.repository_id:
        raise HTTPException(404, "Strategy not found")
    repo = repository_access(db, strategy.repository_id, user_id, role, lock=lock)
    return strategy, repo


def version_data(v: Version, include_source: bool = True) -> dict:
    data = {
        "id": v.id,
        "strategy_id": v.strategy_id,
        "number": v.number,
        "author_id": v.author_id,
        "created_at": v.created_at,
        "notes": v.notes,
        "schema_version": v.schema_version,
        "spec": v.spec,
    }
    if include_source:
        data["source"] = v.source
    return data


def strategy_data(s: Strategy) -> dict:
    return {
        "id": s.id,
        "repository_id": s.repository_id,
        "name": s.name,
        "description": s.description,
        "execution_type": s.execution_type,
        "created_at": s.created_at,
        "updated_at": s.updated_at,
    }


def with_version_metadata(db: Session, strategies: list[Strategy]) -> list[dict]:
    """Return existing authors and latest versions in one query for the whole page."""
    if not strategies:
        return []

    def version_field(field, descending=True):
        order = Version.number.desc() if descending else Version.number.asc()
        return (
            select(field)
            .where(Version.strategy_id == Strategy.id)
            .order_by(order)
            .limit(1)
            .correlate(Strategy)
            .scalar_subquery()
        )

    rows = db.execute(
        select(
            Strategy.id,
            version_field(Version.id).label("current_version_id"),
            version_field(Version.number).label("current_version"),
            version_field(Version.created_at).label("current_version_created_at"),
            version_field(Version.spec).label("current_spec"),
            version_field(Version.author_id, descending=False).label("creator_id"),
            (
                select(Profile.username)
                .join(Version, Version.author_id == Profile.user_id)
                .where(Version.strategy_id == Strategy.id)
                .order_by(Version.number.asc())
                .limit(1)
                .correlate(Strategy)
                .scalar_subquery()
            ).label("creator_username"),
        ).where(Strategy.id.in_([s.id for s in strategies]))
    )
    metadata = {
        row.id: {
            "current_version_id": row.current_version_id,
            "current_version": row.current_version,
            "current_version_created_at": row.current_version_created_at,
            "creator_id": row.creator_id,
            "creator_username": row.creator_username,
            "symbol": (row.current_spec or {}).get("symbol"),
            "timeframe": (row.current_spec or {}).get("timeframe"),
            "side": (row.current_spec or {}).get("side"),
        }
        for row in rows
    }

    def utc_key(stamp):
        return stamp.replace(tzinfo=timezone.utc) if stamp.tzinfo is None else stamp

    result = []
    for strategy in strategies:
        info = metadata[strategy.id]
        last_version = info["current_version_created_at"]
        updated = (
            max(strategy.updated_at, last_version, key=utc_key)
            if last_version
            else strategy.updated_at
        )
        result.append({**strategy_data(strategy), **info, "updated_at": updated})
    return result


@router.post("/repositories/{repo_id}/strategy-validation")
def validate_strategy(
    repo_id: str,
    body: StrategyValidation,
    user: User = Depends(current_user),
    db: Session = Depends(database),
) -> dict:
    repository_access(db, repo_id, user.id, "COLLABORATOR")
    return {"spec": body.spec.model_dump()}


@router.post("/repositories/{repo_id}/strategies", status_code=201)
def create_strategy(
    repo_id: str,
    body: StrategyInput,
    user: User = Depends(current_user),
    db: Session = Depends(database),
) -> dict:
    repo = repository_access(db, repo_id, user.id, "COLLABORATOR", lock=True)
    s = Strategy(
        repository_id=repo.id,
        name=body.name,
        description=body.description,
        execution_type=body.execution_type,
    )
    db.add(s)
    db.flush()
    v = Version(
        strategy_id=s.id,
        number=1,
        spec=body.spec,
        source=body.source,
        author_id=user.id,
        notes="Initial version",
    )
    db.add(v)
    event(db, user, repo, "strategy.created")
    db.commit()
    return {**with_version_metadata(db, [s])[0], "version": version_data(v)}


@router.get("/repositories/{repo_id}/strategies")
def list_strategies(
    repo_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(database),
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
) -> list:
    repository_access(db, repo_id, user.id)
    strategies = list(
        db.scalars(
            select(Strategy)
            .where(Strategy.repository_id == repo_id, Strategy.deleted_at.is_(None))
            .order_by(Strategy.created_at.desc())
            .offset(offset)
            .limit(limit)
        )
    )
    return with_version_metadata(db, strategies)


@router.get("/strategies/{strategy_id}")
def get_strategy(
    strategy_id: str, user: User = Depends(current_user), db: Session = Depends(database)
) -> dict:
    strategy, _ = strategy_access(db, strategy_id, user.id)
    return with_version_metadata(db, [strategy])[0]


@router.put("/strategies/{strategy_id}")
def update_strategy(
    strategy_id: str,
    body: StrategyMetadata,
    user: User = Depends(current_user),
    db: Session = Depends(database),
) -> dict:
    strategy, repo = strategy_access(db, strategy_id, user.id, "COLLABORATOR", lock=True)
    strategy.name, strategy.description = body.name, body.description
    strategy.updated_at = utcnow()
    event(db, user, repo, "strategy.updated")
    db.commit()
    return with_version_metadata(db, [strategy])[0]


@router.delete("/strategies/{strategy_id}", status_code=204)
def archive_strategy(
    strategy_id: str, user: User = Depends(current_user), db: Session = Depends(database)
) -> None:
    strategy, repo = strategy_access(db, strategy_id, user.id, "OWNER", lock=True)
    strategy.deleted_at = utcnow()
    event(db, user, repo, "strategy.archived")
    db.commit()


@router.post("/strategies/{strategy_id}/versions", status_code=201)
def create_version(
    strategy_id: str,
    body: VersionInput,
    user: User = Depends(current_user),
    db: Session = Depends(database),
) -> dict:
    strategy, repo = strategy_access(db, strategy_id, user.id, "COLLABORATOR", lock=True)
    from pydantic import ValidationError

    try:
        checked = StrategyInput(
            name=strategy.name,
            execution_type="DSL" if strategy.execution_type == "DSL" else "PYTHON",
            spec=body.spec,
            source=body.source,
        )
    except ValidationError as exc:
        raise HTTPException(422, "Invalid strategy specification") from exc
    latest = db.scalar(
        select(Version)
        .where(Version.strategy_id == strategy.id)
        .order_by(Version.number.desc())
        .limit(1)
    )
    if body.base_version_id and (not latest or latest.id != body.base_version_id):
        raise HTTPException(409, "A newer version was published. Reload before publishing.")
    number = latest.number if latest else 0
    v = Version(
        strategy_id=strategy.id,
        number=number + 1,
        spec=checked.spec,
        source=checked.source,
        author_id=user.id,
        notes=body.notes,
    )
    db.add(v)
    strategy.updated_at = utcnow()
    event(db, user, repo, "strategy.version_created")
    db.commit()
    return version_data(v)


@router.get("/strategies/{strategy_id}/versions")
def list_versions(
    strategy_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(database),
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
) -> list:
    strategy_access(db, strategy_id, user.id)
    return [
        version_data(v, False)
        for v in db.scalars(
            select(Version)
            .where(Version.strategy_id == strategy_id)
            .order_by(Version.number.desc())
            .offset(offset)
            .limit(limit)
        )
    ]


@router.get("/strategy-versions/{version_id}")
def get_version(
    version_id: str, user: User = Depends(current_user), db: Session = Depends(database)
) -> dict:
    v = db.get(Version, version_id)
    if not v:
        raise HTTPException(404, "Version not found")
    strategy_access(db, v.strategy_id, user.id)
    return version_data(v)


@router.get("/strategies/{strategy_id}/versions/compare")
def compare_versions(
    strategy_id: str,
    left: str,
    right: str,
    user: User = Depends(current_user),
    db: Session = Depends(database),
) -> dict:
    strategy_access(db, strategy_id, user.id)
    versions = [
        db.scalar(select(Version).where(Version.id == v, Version.strategy_id == strategy_id))
        for v in (left, right)
    ]
    if not all(versions):
        raise HTTPException(404, "Version not found")

    def snapshot(v):
        return (v.source or json.dumps(v.spec, sort_keys=True, indent=2)).splitlines()

    diff = list(
        difflib.unified_diff(
            snapshot(versions[0]), snapshot(versions[1]), fromfile=left, tofile=right, lineterm=""
        )
    )
    return {"left": left, "right": right, "diff": diff}
