"""Shared transaction and authorization dependencies."""

from collections.abc import Iterator

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import Session as SessionFactory
from .entities import LoginSession, Member, Repository, User
from .security import token_hash, utcnow

bearer = HTTPBearer(auto_error=False)


def database() -> Iterator[Session]:
    with SessionFactory() as db:
        yield db


def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(database),
) -> User:
    if not credentials or len(credentials.credentials) > 256:
        raise HTTPException(401, "Authentication required", headers={"WWW-Authenticate": "Bearer"})
    user = db.scalar(
        select(User)
        .join(LoginSession, LoginSession.user_id == User.id)
        .where(
            LoginSession.access_hash == token_hash(credentials.credentials),
            LoginSession.access_expires > utcnow(),
            LoginSession.revoked_at.is_(None),
            User.active.is_(True),
        )
    )
    if not user:
        raise HTTPException(
            401, "Invalid or expired session", headers={"WWW-Authenticate": "Bearer"}
        )
    return user


def repository_access(
    db: Session, repository_id: str, user_id: str, required: str = "VIEWER", lock: bool = False
) -> Repository:
    query = select(Repository).where(
        Repository.id == repository_id, Repository.deleted_at.is_(None)
    )
    if lock:
        query = query.with_for_update()
    repo = db.scalar(query)
    if not repo:
        raise HTTPException(404, "Repository not found")
    role = (
        "OWNER"
        if repo.owner_id == user_id
        else db.scalar(
            select(Member.role).where(
                Member.repository_id == repository_id, Member.user_id == user_id
            )
        )
    )
    if not role:
        raise HTTPException(404, "Repository not found")
    ranks = {"VIEWER": 0, "COLLABORATOR": 1, "OWNER": 2}
    if ranks[role] < ranks[required]:
        raise HTTPException(403, "Insufficient repository permission")
    return repo
