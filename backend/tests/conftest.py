"""Use a disposable database for tests, never the developer database."""

import os
from pathlib import Path
from tempfile import TemporaryDirectory

_test_dir = TemporaryDirectory()
os.environ["DATABASE_URL"] = "sqlite:///" + (Path(_test_dir.name) / "test.db").as_posix()


def pytest_sessionfinish(session, exitstatus):
    from app.db import engine

    engine.dispose()
    _test_dir.cleanup()
