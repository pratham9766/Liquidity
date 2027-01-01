import os
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker


class Base(DeclarativeBase):
    pass


load_dotenv(Path(__file__).resolve().parents[2] / ".env")
database_url = os.environ.get("DATABASE_URL")
if not database_url:
    raise RuntimeError("Set DATABASE_URL in the local .env file before starting the API")

engine_options: dict[str, Any] = {"pool_pre_ping": True, "hide_parameters": True}
if database_url.startswith("postgresql"):
    engine_options.update(connect_args={"connect_timeout": 3}, pool_timeout=3)
engine = create_engine(database_url, **engine_options)
Session = sessionmaker(engine, expire_on_commit=False)
