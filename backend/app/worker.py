"""Run with python -m app.worker. PostgreSQL is the durable queue."""

import argparse
import logging
import time

from sqlalchemy.exc import SQLAlchemyError

from .db import Session
from .jobs import claim, expire_abandoned, run_claimed


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--once", action="store_true", help="Process at most one queued job")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    delay = 2
    while True:
        try:
            with Session() as db:
                expire_abandoned(db)
                run_id = claim(db)
            if run_id:
                with Session() as db:
                    run_claimed(db, run_id)
            delay = 2
        except SQLAlchemyError:
            logging.exception("Worker database connection failed")
            if args.once:
                raise
            time.sleep(delay)
            delay = min(delay * 2, 60)
            continue
        if args.once:
            return
        if not run_id:
            time.sleep(2)


if __name__ == "__main__":
    main()
