"""Password and opaque session primitives."""

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from threading import BoundedSemaphore

from sqlalchemy import update
from sqlalchemy.orm import Session

from .entities import LoginSession, User

ACCESS_LIFETIME = timedelta(minutes=15)
REFRESH_LIFETIME = timedelta(days=7)
_hash_slots = BoundedSemaphore(2)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _derive(password: str, salt: bytes) -> bytes:
    with _hash_slots:
        return hashlib.scrypt(
            password.encode(), salt=salt, n=2**17, r=8, p=1, maxmem=256 * 1024 * 1024, dklen=32
        )


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    return "scrypt-v1$" + salt.hex() + "$" + _derive(password, salt).hex()


def verify_password(password: str, stored: str | None) -> bool:
    try:
        if stored:
            scheme, salt_hex, digest_hex = stored.split("$")
            if scheme != "scrypt-v1":
                return False
            salt, expected = bytes.fromhex(salt_hex), bytes.fromhex(digest_hex)
        else:
            salt, expected = bytes(16), bytes(32)
        return hmac.compare_digest(_derive(password, salt), expected) and stored is not None
    except (ValueError, TypeError):
        return False


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _tokens() -> tuple[str, str]:
    return secrets.token_urlsafe(32), secrets.token_urlsafe(48)


def issue_session(db: Session, user: User) -> dict:
    access, refresh = _tokens()
    now = utcnow()
    db.add(
        LoginSession(
            user_id=user.id,
            access_hash=token_hash(access),
            refresh_hash=token_hash(refresh),
            access_expires=now + ACCESS_LIFETIME,
            refresh_expires=now + REFRESH_LIFETIME,
        )
    )
    return {
        "access_token": access,
        "refresh_token": refresh,
        "token_type": "bearer",
        "expires_in": int(ACCESS_LIFETIME.total_seconds()),
    }


def rotate_session(db: Session, refresh_token: str) -> dict | None:
    access, refresh = _tokens()
    now = utcnow()
    # The conditional update makes refresh tokens single-use even under concurrent requests.
    row = db.execute(
        update(LoginSession)
        .where(
            LoginSession.refresh_hash == token_hash(refresh_token),
            LoginSession.refresh_expires > now,
            LoginSession.revoked_at.is_(None),
        )
        .values(
            access_hash=token_hash(access),
            refresh_hash=token_hash(refresh),
            access_expires=now + ACCESS_LIFETIME,
            refresh_expires=now + REFRESH_LIFETIME,
        )
        .returning(LoginSession.user_id)
    ).first()
    user = db.get(User, row[0]) if row else None
    if not user or not user.active:
        return None
    return {
        "access_token": access,
        "refresh_token": refresh,
        "token_type": "bearer",
        "expires_in": int(ACCESS_LIFETIME.total_seconds()),
    }
