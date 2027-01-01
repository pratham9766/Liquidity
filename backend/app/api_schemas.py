"""Stable response contracts for authentication and backtest clients."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class ProfileResponse(BaseModel):
    id: str
    email: str
    username: str
    bio: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: Literal["bearer"]
    expires_in: int


class JobResponse(BaseModel):
    id: str
    user_id: str | None
    repository_id: str | None
    dataset_id: str
    version_id: str
    engine_version: str
    config: dict
    status: Literal["PENDING", "QUEUED", "RUNNING", "COMPLETED", "FAILED", "CANCELLED"]
    error_code: str | None
    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None


class ResultResponse(JobResponse):
    strategy_id: str
    dataset_checksum: str
    execution_type: Literal["DSL"]
    metrics: dict[str, float | int | None]
