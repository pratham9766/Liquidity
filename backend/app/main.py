from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select

from .db import Session
from .domain import RunConfig, Spec, parse_csv, simulate
from .health import router as health_router
from .models import Dataset, Run, Strategy, Version

app = FastAPI(title="Liquidity Research API")
app.include_router(health_router)


def fail(message):
    raise HTTPException(422, detail=str(message))


@app.post("/api/datasets", status_code=201)
def upload(file: UploadFile = File(), symbol: str = Form(), timeframe: str = Form()):
    if symbol not in {"EURUSD", "GBPUSD", "USDJPY", "XAUUSD"} or timeframe not in {
        "M1",
        "M5",
        "M15",
        "H1",
        "H4",
        "D1",
    }:
        fail("Unsupported symbol or timeframe")
    try:
        rows, checksum = parse_csv(file.file.read(10_000_001))
    except ValueError as e:
        fail(e)
    with Session.begin() as db:
        existing = db.scalar(
            select(Dataset).where(
                Dataset.symbol == symbol,
                Dataset.timeframe == timeframe,
                Dataset.checksum == checksum,
            )
        )
        if existing:
            return {"id": existing.id, "duplicate": True}
        obj = Dataset(symbol=symbol, timeframe=timeframe, checksum=checksum, candles=rows)
        db.add(obj)
        db.flush()
        return {"id": obj.id, "rows": len(rows)}


@app.get("/api/datasets")
def datasets():
    with Session() as db:
        return [
            {
                "id": x.id,
                "symbol": x.symbol,
                "timeframe": x.timeframe,
                "rows": len(x.candles),
                "start": x.candles[0][0],
                "end": x.candles[-1][0],
            }
            for x in db.scalars(select(Dataset).order_by(Dataset.created_at.desc()).limit(100))
        ]


@app.post("/api/strategies", status_code=201)
def create_strategy(spec: Spec):
    try:
        spec.check()
    except ValueError as e:
        fail(e)
    with Session.begin() as db:
        s = Strategy(name=spec.name)
        db.add(s)
        db.flush()
        v = Version(strategy_id=s.id, number=1, spec=spec.model_dump())
        db.add(v)
        db.flush()
        return {"id": s.id, "version_id": v.id}


@app.get("/api/strategies")
def strategies():
    with Session() as db:
        return [
            {"id": v.id, "strategy_id": v.strategy_id, "number": v.number, **v.spec}
            for v in db.scalars(select(Version).order_by(Version.number.desc()).limit(100))
        ]


@app.post("/api/backtests", status_code=201)
def backtest(config: RunConfig):
    with Session.begin() as db:
        d, v = db.get(Dataset, config.dataset_id), db.get(Version, config.version_id)
        if not d or not v:
            raise HTTPException(404, "Dataset or strategy version not found")
        try:
            result = simulate(d.candles, Spec(**v.spec), config)
        except ValueError as e:
            fail(e)
        run = Run(
            dataset_id=d.id,
            version_id=v.id,
            engine_version="ema-long-v1",
            config=config.model_dump(),
            result=result,
        )
        db.add(run)
        db.flush()
        return {"id": run.id, "result": result}


@app.get("/api/backtests")
def runs():
    with Session() as db:
        return [
            {
                "id": r.id,
                "created_at": r.created_at,
                "result": {
                    k: r.result[k] for k in ("final_equity", "return_pct", "max_drawdown_pct")
                },
            }
            for r in db.scalars(select(Run).order_by(Run.created_at.desc()).limit(100))
        ]


app.mount(
    "/",
    StaticFiles(directory=Path(__file__).resolve().parents[1] / "frontend", html=True),
    name="ui",
)
