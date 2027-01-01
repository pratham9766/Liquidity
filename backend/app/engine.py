"""Deterministic single-position OHLC simulation using quote-currency accounting."""

import math
from collections import deque
from datetime import datetime
from typing import TypedDict

from pydantic import Field

from .domain import Strict
from .strategy_schema import Condition, Indicator, StrategyDSL


class Instrument(TypedDict):
    pip: float
    contract: float
    quote: str


class Position(TypedDict):
    time: str
    entry_price: float
    lots: float
    stop: float
    target: float


INSTRUMENTS: dict[str, Instrument] = {
    "EURUSD": {"pip": 0.0001, "contract": 100000, "quote": "USD"},
    "GBPUSD": {"pip": 0.0001, "contract": 100000, "quote": "USD"},
    "USDJPY": {"pip": 0.01, "contract": 100000, "quote": "JPY"},
    "XAUUSD": {"pip": 0.01, "contract": 100, "quote": "USD"},
}
ENGINE_VERSION = "ohlc-quote-v1"


class ExecutionConfig(Strict):
    account_currency: str = Field(pattern=r"^[A-Z]{3}$")
    capital: float = Field(gt=0, le=1e12)
    spread_pips: float = Field(default=1, ge=0, le=1000)
    slippage_pips: float = Field(default=0, ge=0, le=1000)
    commission_per_lot_side: float = Field(default=0, ge=0, le=100000)
    swap_per_lot_day: float = Field(default=0, ge=0, le=100000)
    leverage: float = Field(default=10, ge=1, le=100)
    lot_step: float = Field(default=0.01, ge=0.001, le=100)
    min_lots: float = Field(default=0.01, ge=0.001, le=100)
    share_chart_data: bool = False


def indicator_values(closes: list[float], kind: str, period: int) -> list[float | None]:
    result: list[float | None] = []
    window: deque[float] = deque()
    total = gains = losses = 0.0
    ema = None
    for i, close in enumerate(closes):
        if kind == "rsi":
            if i == 0:
                result.append(None)
                continue
            delta = close - closes[i - 1]
            gain, loss = max(delta, 0), max(-delta, 0)
            window.append(delta)
            gains += gain
            losses += loss
            if len(window) > period:
                old = window.popleft()
                gains -= max(old, 0)
                losses -= max(-old, 0)
            result.append(
                None
                if len(window) < period
                else (
                    50.0
                    if gains == losses == 0
                    else 100.0
                    if losses <= 1e-14
                    else 100 - 100 / (1 + gains / losses)
                )
            )
        else:
            window.append(close)
            total += close
            if len(window) > period:
                total -= window.popleft()
            if len(window) < period:
                result.append(None)
            elif kind == "sma":
                result.append(total / period)
            else:
                ema = total / period if ema is None else ema + 2 / (period + 1) * (close - ema)
                result.append(ema)
    return result


def validate_execution(
    spec: StrategyDSL, config: ExecutionConfig, symbol: str, timeframe: str
) -> None:
    if (spec.symbol, spec.timeframe) != (symbol, timeframe):
        raise ValueError("Strategy and dataset symbol/timeframe must match")
    if config.account_currency != INSTRUMENTS[symbol]["quote"]:
        raise ValueError("Account currency must match the instrument quote currency")
    if config.min_lots < config.lot_step or not math.isclose(
        config.min_lots / config.lot_step, round(config.min_lots / config.lot_step), abs_tol=1e-8
    ):
        raise ValueError("Minimum lots must be a multiple of the lot step")


def simulate(spec: StrategyDSL, config: ExecutionConfig, rows: list[list]) -> dict:
    validate_execution(spec, config, spec.symbol, spec.timeframe)
    if len(rows) < 3:
        raise ValueError("At least three candles are required")
    closes = [row[4] for row in rows]
    cache = {}
    for condition in spec.entry + spec.exit:
        for operand in (condition.left, condition.right):
            if isinstance(operand, Indicator):
                key = (operand.kind, operand.period)
                if key not in cache:
                    cache[key] = indicator_values(closes, *key)

    def value(operand, index):
        if index < 0:
            return None
        if isinstance(operand, Indicator):
            return cache[(operand.kind, operand.period)][index]
        if operand.kind == "constant":
            return operand.value
        return rows[index][{"open": 1, "high": 2, "low": 3, "close": 4}[operand.kind]]

    def matches(condition: Condition, index: int) -> bool:
        a, b = value(condition.left, index), value(condition.right, index)
        if a is None or b is None:
            return False
        if condition.operator == "above":
            return a > b
        if condition.operator == "below":
            return a < b
        pa, pb = value(condition.left, index - 1), value(condition.right, index - 1)
        if pa is None or pb is None:
            return False
        return (
            (pa <= pb and a > b) if condition.operator == "crosses_above" else (pa >= pb and a < b)
        )

    instrument = INSTRUMENTS[spec.symbol]
    pip, contract = instrument["pip"], instrument["contract"]
    half_spread = config.spread_pips * pip / 2
    slip = config.slippage_pips * pip
    direction = 1 if spec.side == "long" else -1
    balance = config.capital
    peak = balance
    max_drawdown = 0.0
    max_drawdown_amount = 0.0
    position: Position | None = None
    pending = None
    trades, equity = [], []
    skipped = 0

    def close_position(stamp, price, reason, exit_slip):
        nonlocal balance, position
        p = position
        assert p is not None
        units = p["lots"] * contract
        gross = (price - p["entry_price"]) * direction * units
        commission = config.commission_per_lot_side * p["lots"] * 2
        days = max(
            0,
            (datetime.fromisoformat(stamp) - datetime.fromisoformat(p["time"])).total_seconds()
            / 86400,
        )
        swap = config.swap_per_lot_day * p["lots"] * days
        net = gross - commission - swap
        balance += net
        trades.append(
            {
                "entry_time": p["time"],
                "exit_time": stamp,
                "side": spec.side,
                "lots": p["lots"],
                "entry_price": p["entry_price"],
                "exit_price": price,
                "gross_pnl": gross,
                "commission": commission,
                "swap": swap,
                "spread_cost": 2 * half_spread * units,
                "slippage_cost": (slip + exit_slip) * units,
                "net_pnl": net,
                "reason": reason,
            }
        )
        position = None

    for index, row in enumerate(rows):
        stamp, op, high, low, close = row[:5]
        if pending == "exit" and position:
            close_position(stamp, op - direction * (half_spread + slip), "signal", slip)
        elif pending == "entry" and not position:
            entry = op + direction * (half_spread + slip)
            distance = spec.risk.stop_pips * pip
            stop = entry - direction * distance
            target = entry + direction * distance * spec.risk.reward_multiple
            if entry > 0 and stop > 0 and target > 0:
                risk_lots = balance * spec.risk.risk_percent / 100 / (distance * contract)
                margin_lots = balance * config.leverage / (entry * contract)
                lots = (
                    math.floor((min(risk_lots, margin_lots) + 1e-12) / config.lot_step)
                    * config.lot_step
                )
                if lots >= config.min_lots:
                    position = {
                        "time": stamp,
                        "entry_price": entry,
                        "lots": lots,
                        "stop": stop,
                        "target": target,
                    }
                else:
                    skipped += 1
            else:
                skipped += 1
        pending = None
        if position:
            stop, target = position["stop"], position["target"]
            bidask_open = op - direction * half_spread
            adverse = (low - half_spread) if direction == 1 else (high + half_spread)
            favorable = (high - half_spread) if direction == 1 else (low + half_spread)
            stop_hit = adverse <= stop if direction == 1 else adverse >= stop
            target_hit = favorable >= target if direction == 1 else favorable <= target
            open_stop = bidask_open <= stop if direction == 1 else bidask_open >= stop
            open_target = bidask_open >= target if direction == 1 else bidask_open <= target
            if open_stop:
                close_position(stamp, bidask_open - direction * slip, "stop", slip)
            elif open_target:
                close_position(stamp, target, "target", 0)
            elif stop_hit:
                base = min(stop, bidask_open) if direction == 1 else max(stop, bidask_open)
                close_position(stamp, base - direction * slip, "stop", slip)
            elif target_hit:
                close_position(stamp, target, "target", 0)
        if position and index == len(rows) - 1:
            close_position(stamp, close - direction * (half_spread + slip), "end", slip)
        if index < len(rows) - 1:
            if position and spec.exit and all(matches(c, index) for c in spec.exit):
                pending = "exit"
            elif not position and all(matches(c, index) for c in spec.entry):
                pending = "entry"
        marked = balance
        if position:
            units = position["lots"] * contract
            mark = close - direction * half_spread
            days = max(
                0,
                (
                    datetime.fromisoformat(stamp) - datetime.fromisoformat(position["time"])
                ).total_seconds()
                / 86400,
            )
            marked += (mark - position["entry_price"]) * direction * units
            marked -= config.commission_per_lot_side * position["lots"] * 2
            marked -= config.swap_per_lot_day * position["lots"] * days
        peak = max(peak, marked)
        drawdown = peak - marked
        max_drawdown_amount = max(max_drawdown_amount, drawdown)
        max_drawdown = max(max_drawdown, drawdown / peak * 100 if peak else 0)
        equity.append([stamp, marked])
    metrics = analytics(trades, config.capital, balance, max_drawdown)
    metrics["max_drawdown_amount"] = max_drawdown_amount
    metrics["skipped_entries"] = skipped
    return {
        "metrics": metrics,
        "trades": trades,
        "equity": equity,
        "skipped_entries": skipped,
    }


def analytics(trades: list[dict], capital: float, ending: float, max_drawdown: float) -> dict:
    wins = [t["net_pnl"] for t in trades if t["net_pnl"] > 0]
    losses = [t["net_pnl"] for t in trades if t["net_pnl"] < 0]
    gross_win, gross_loss = sum(wins), -sum(losses)
    streak_win = streak_loss = best_win = best_loss = 0
    for trade in trades:
        pnl = trade["net_pnl"]
        streak_win = streak_win + 1 if pnl > 0 else 0
        streak_loss = streak_loss + 1 if pnl < 0 else 0
        best_win, best_loss = max(best_win, streak_win), max(best_loss, streak_loss)
    avg_win = gross_win / len(wins) if wins else None
    avg_loss = gross_loss / len(losses) if losses else None
    return {
        "initial_equity": capital,
        "final_equity": ending,
        "net_profit": ending - capital,
        "return_pct": (ending / capital - 1) * 100,
        "gross_profit": sum(max(t["gross_pnl"], 0) for t in trades),
        "gross_loss": -sum(min(t["gross_pnl"], 0) for t in trades),
        "commission": sum(t["commission"] for t in trades),
        "swap": sum(t["swap"] for t in trades),
        "total_trades": len(trades),
        "win_rate_pct": len(wins) / len(trades) * 100 if trades else None,
        "profit_factor": gross_win / gross_loss if gross_loss else None,
        "average_trade": sum(t["net_pnl"] for t in trades) / len(trades) if trades else None,
        "average_win": avg_win,
        "average_loss": -avg_loss if avg_loss is not None else None,
        "risk_reward": avg_win / avg_loss if avg_win and avg_loss else None,
        "max_drawdown_pct": max_drawdown,
        "consecutive_wins": best_win,
        "consecutive_losses": best_loss,
    }
