import csv
import hashlib
import io
import math
from datetime import datetime, timezone
from typing import Any, Self

from pydantic import BaseModel, ConfigDict, Field


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Spec(Strict):
    name: str = Field(min_length=1, max_length=120)
    fast: int = Field(default=12, ge=2, le=200)
    slow: int = Field(default=26, ge=3, le=500)

    def check(self) -> Self:
        if self.fast >= self.slow:
            raise ValueError("Fast period must be smaller than slow period")
        return self


class RunConfig(Strict):
    dataset_id: str
    version_id: str
    capital: float = Field(default=10000, gt=0, le=1e9)
    fee_bps: float = Field(default=2, ge=0, le=1000)


def parse_csv(raw: bytes) -> tuple[list[list[Any]], str]:
    if len(raw) > 10_000_000:
        raise ValueError("File exceeds 10 MB")
    try:
        reader = csv.DictReader(io.StringIO(raw.decode("utf-8-sig")))
        if not reader.fieldnames or not {"timestamp", "open", "high", "low", "close"} <= set(
            reader.fieldnames
        ):
            raise ValueError("Required columns: timestamp, open, high, low, close")
        rows = []
        previous = None
        for line, row in enumerate(reader, 2):
            if line > 100001:
                raise ValueError("Maximum 100,000 candles")
            try:
                stamp = datetime.fromisoformat(row["timestamp"].replace("Z", "+00:00"))
                if stamp.tzinfo is None:
                    raise ValueError()
                stamp = stamp.astimezone(timezone.utc)
                o, h, low, c = (float(row[k]) for k in ("open", "high", "low", "close"))
                if (
                    not all(math.isfinite(v) and v > 0 for v in (o, h, low, c))
                    or h < max(o, c)
                    or low > min(o, c)
                ):
                    raise ValueError()
                if previous and stamp <= previous:
                    raise ValueError()
            except (ValueError, TypeError, KeyError, AttributeError):
                raise ValueError(f"Invalid OHLC or timestamp order at row {line}") from None
            previous = stamp
            rows.append([stamp.isoformat(), o, h, low, c])
        if len(rows) < 2:
            raise ValueError("At least two candles required")
        return rows, hashlib.sha256(raw).hexdigest()
    except UnicodeDecodeError:
        raise ValueError("CSV must be UTF-8") from None


def simulate(rows: list[list[Any]], spec: Spec, config: RunConfig) -> dict[str, Any]:
    spec.check()
    if len(rows) < spec.slow + 2:
        raise ValueError("Dataset too short for the slow period")
    fast = slow = rows[0][4]
    cash = config.capital
    units = 0.0
    trades = []
    equity = []
    peak = cash
    drawdown = 0.0
    pending = None
    for i, row in enumerate(rows):
        stamp, op, _, _, close = row
        if pending == "buy" and not units:
            units = cash / (op * (1 + config.fee_bps / 10000))
            cash = 0
            trades.append({"time": stamp, "side": "buy", "price": op})
        elif pending == "sell" and units:
            cash = units * op * (1 - config.fee_bps / 10000)
            units = 0
            trades.append({"time": stamp, "side": "sell", "price": op})
        old_fast, old_slow = fast, slow
        fast += 2 / (spec.fast + 1) * (close - fast)
        slow += 2 / (spec.slow + 1) * (close - slow)
        pending = None
        if i >= spec.slow:
            if old_fast <= old_slow and fast > slow:
                pending = "buy"
            elif old_fast >= old_slow and fast < slow:
                pending = "sell"
        value = cash + units * close
        peak = max(peak, value)
        drawdown = max(drawdown, (peak - value) / peak)
        equity.append([stamp, round(value, 4)])
    return {
        "final_equity": round(value, 4),
        "return_pct": round((value / config.capital - 1) * 100, 4),
        "max_drawdown_pct": round(drawdown * 100, 4),
        "orders": trades,
        "equity": equity[:: max(1, len(equity) // 500)] + [equity[-1]],
        "open_units": units,
    }
