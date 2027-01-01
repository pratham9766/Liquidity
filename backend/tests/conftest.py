"""Use disposable storage and a database for tests, never developer data."""

import os
from pathlib import Path
from tempfile import TemporaryDirectory

import pytest

_test_dir = TemporaryDirectory()
os.environ["DATABASE_URL"] = "sqlite:///" + (Path(_test_dir.name) / "test.db").as_posix()
os.environ["DATASET_STORAGE"] = str(Path(_test_dir.name) / "datasets")


@pytest.fixture(scope="session", autouse=True)
def schema():
    from alembic import command
    from alembic.config import Config

    root = Path(__file__).resolve().parents[1]
    config = Config(str(root / "alembic.ini"))
    config.set_main_option("script_location", str(root / "migrations"))
    command.upgrade(config, "head")
    command.check(config)


@pytest.fixture(autouse=True)
def reset_auth_limiter():
    from app.auth_api import _attempts

    _attempts.clear()


def pytest_sessionfinish(session, exitstatus):
    from app.db import engine

    engine.dispose()
    _test_dir.cleanup()
