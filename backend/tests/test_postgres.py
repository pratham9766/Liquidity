"""Optional PostgreSQL verification against a disposable CI database."""

import os
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, select, text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from app.entities import Repository, User
from app.models import Strategy, Version

URL = os.environ.get("TEST_POSTGRES_URL")


@pytest.mark.skipif(not URL, reason="Disposable PostgreSQL URL not configured")
def test_postgres_constraints_and_locking():
    engine = create_engine(URL)
    try:
        with engine.connect() as connection:
            transaction = connection.begin()
            with Session(bind=connection, join_transaction_mode="create_savepoint") as db:
                user = User(email=f"{uuid4()}@example.com", password_hash="test-only")
                db.add(user)
                db.flush()
                repo = Repository(owner_id=user.id, name="Test")
                db.add(repo)
                db.flush()
                strategy = Strategy(repository_id=repo.id, name="Test")
                db.add(strategy)
                db.flush()
                version = Version(strategy_id=strategy.id, number=1, spec={})
                db.add(version)
                db.flush()
                assert (
                    db.scalar(
                        select(Repository)
                        .where(Repository.id == repo.id)
                        .with_for_update(skip_locked=True)
                    )
                    is not None
                )
                with pytest.raises(DBAPIError), db.begin_nested():
                    db.execute(
                        text("UPDATE strategy_versions SET notes='changed' WHERE id=:id"),
                        {"id": version.id},
                    )
            transaction.rollback()
    finally:
        engine.dispose()
