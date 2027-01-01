from functools import lru_cache
from pathlib import Path

from alembic.script import ScriptDirectory
from fastapi import APIRouter
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from .db import engine

router = APIRouter(tags=["health"])


@lru_cache
def expected_revision() -> str | None:
    migrations = Path(__file__).resolve().parents[1] / "migrations"
    return ScriptDirectory(str(migrations)).get_current_head()


@router.get("/api/health")
@router.get("/api/health/live")
def liveness() -> dict[str, str]:
    """Report process health without requiring a database connection."""
    return {"status": "ok"}


@router.get("/api/health/ready", response_model=None)
def readiness() -> dict[str, str] | JSONResponse:
    """Require a reachable database with the expected migration revision."""
    try:
        with engine.connect() as connection:
            revision = connection.execute(text("SELECT version_num FROM alembic_version")).scalar()
        if revision != expected_revision():
            return JSONResponse(status_code=503, content={"status": "not_ready"})
    except SQLAlchemyError:
        return JSONResponse(status_code=503, content={"status": "not_ready"})
    return {"status": "ready"}
