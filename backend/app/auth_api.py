"""Authentication and profile endpoints."""

import re
from collections import defaultdict, deque
from threading import Lock
from time import monotonic

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import Field, SecretStr, field_validator
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .api_schemas import ProfileResponse, TokenResponse
from .dependencies import bearer, current_user, database
from .domain import Strict
from .entities import LoginSession, Profile, User
from .security import (
    hash_password,
    issue_session,
    rotate_session,
    token_hash,
    utcnow,
    verify_password,
)

router = APIRouter(prefix="/api/v1", tags=["identity"])
_attempts: dict[str, deque[float]] = defaultdict(deque)
_lock = Lock()


def limit_auth(request: Request) -> None:
    # Local process limit. Shared deployments need a trusted reverse proxy or shared limiter.
    key = request.client.host if request.client else "unknown"
    now = monotonic()
    with _lock:
        for stale in list(_attempts):
            if not _attempts[stale] or now - _attempts[stale][-1] > 60:
                del _attempts[stale]
        if key not in _attempts and len(_attempts) >= 4096:
            raise HTTPException(429, "Too many authentication attempts")
        bucket = _attempts[key]
        while bucket and now - bucket[0] > 60:
            bucket.popleft()
        if len(bucket) >= 20:
            raise HTTPException(
                429, "Too many authentication attempts", headers={"Retry-After": "60"}
            )
        bucket.append(now)


class Registration(Strict):
    email: str = Field(max_length=254)
    username: str = Field(pattern=r"^[a-zA-Z0-9_]{3,40}$")
    password: SecretStr

    @field_validator("email")
    @classmethod
    def email_format(cls, value: str) -> str:
        value = value.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("Invalid email address")
        return value

    @field_validator("password")
    @classmethod
    def password_length(cls, value: SecretStr) -> SecretStr:
        if not 12 <= len(value.get_secret_value()) <= 128:
            raise ValueError("Password must contain 12 to 128 characters")
        return value


class Login(Strict):
    email: str = Field(min_length=3, max_length=254)
    password: SecretStr

    @field_validator("password")
    @classmethod
    def bounded_password(cls, value: SecretStr) -> SecretStr:
        if len(value.get_secret_value()) > 128:
            raise ValueError("Password is too long")
        return value


class Refresh(Strict):
    refresh_token: SecretStr = Field(min_length=32, max_length=256)


class ProfileUpdate(Strict):
    username: str = Field(pattern=r"^[a-zA-Z0-9_]{3,40}$")
    bio: str = Field(default="", max_length=1000)


def profile_data(db: Session, user: User) -> dict:
    profile = db.get(Profile, user.id)
    if not profile:
        raise HTTPException(404, "Profile not found")
    return {"id": user.id, "email": user.email, "username": profile.username, "bio": profile.bio}


@router.post(
    "/auth/register",
    status_code=201,
    dependencies=[Depends(limit_auth)],
    response_model=ProfileResponse,
)
def register(body: Registration, db: Session = Depends(database)) -> dict:
    user = User(email=body.email, password_hash=hash_password(body.password.get_secret_value()))
    db.add(user)
    try:
        db.flush()
        db.add(Profile(user_id=user.id, username=body.username.lower()))
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Email or username is already registered") from None
    return profile_data(db, user)


@router.post("/auth/login", dependencies=[Depends(limit_auth)], response_model=TokenResponse)
def login(body: Login, db: Session = Depends(database)) -> dict:
    user = db.scalar(select(User).where(User.email == body.email.strip().lower()))
    if (
        not verify_password(body.password.get_secret_value(), user.password_hash if user else None)
        or not user
        or not user.active
    ):
        raise HTTPException(401, "Invalid credentials")
    tokens = issue_session(db, user)
    db.commit()
    return tokens


@router.post("/auth/refresh", dependencies=[Depends(limit_auth)], response_model=TokenResponse)
def refresh(body: Refresh, db: Session = Depends(database)) -> dict:
    tokens = rotate_session(db, body.refresh_token.get_secret_value())
    if not tokens:
        db.rollback()
        raise HTTPException(401, "Invalid or expired refresh token")
    db.commit()
    return tokens


@router.post("/auth/logout", status_code=204)
def logout(
    user: User = Depends(current_user), credentials=Depends(bearer), db: Session = Depends(database)
) -> None:
    db.execute(
        update(LoginSession)
        .where(
            LoginSession.user_id == user.id,
            LoginSession.access_hash == token_hash(credentials.credentials),
        )
        .values(revoked_at=utcnow())
    )
    db.commit()


@router.get("/users/me", response_model=ProfileResponse)
def me(user: User = Depends(current_user), db: Session = Depends(database)) -> dict:
    return profile_data(db, user)


@router.put("/users/me", response_model=ProfileResponse)
def update_profile(
    body: ProfileUpdate, user: User = Depends(current_user), db: Session = Depends(database)
) -> dict:
    profile = db.get(Profile, user.id)
    if not profile:
        raise HTTPException(404, "Profile not found")
    profile.username, profile.bio = body.username.lower(), body.bio
    profile.updated_at = utcnow()
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Username is already in use") from None
    return profile_data(db, user)
