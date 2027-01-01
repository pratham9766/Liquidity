"""Hand-calculated reference scenarios. All candles are synthetic test fixtures."""

from datetime import datetime, timedelta, timezone

import pytest

from app.engine import ExecutionConfig, analytics, indicator_values, simulate
from app.ingestion import normalize
from app.strategy_schema import StrategyDSL


def candles(prices):
    start = datetime(2026, 1, 1, tzinfo=timezone.utc)
    return [[(start + timedelta(minutes=15 * i)).isoformat(), *p] for i, p in enumerate(prices)]


def strategy(symbol="EURUSD", side="long", stop=10, exit_rules=None):
    return StrategyDSL.model_validate(
        {
            "symbol": symbol,
            "timeframe": "M15",
            "side": side,
            "entry": [
                {
                    "operator": "above",
                    "left": {"kind": "close"},
                    "right": {"kind": "constant", "value": 0},
                }
            ],
            "exit": exit_rules or [],
            "risk": {"risk_percent": 1, "stop_pips": stop, "reward_multiple": 2},
        }
    )


def config(currency="USD", **kwargs):
    return ExecutionConfig(
        account_currency=currency, capital=10000, spread_pips=0, leverage=100, **kwargs
    )


def test_spread_slippage_commission_target():
    rows = candles([(1.1, 1.1, 1.1, 1.1), (1.1, 1.1024, 1.0995, 1.102)])
    rows += candles([(1.102, 1.102, 1.102, 1.102)] * 3)[2:]
    cfg = ExecutionConfig(
        account_currency="USD",
        capital=10000,
        spread_pips=2,
        slippage_pips=1,
        commission_per_lot_side=2,
        leverage=100,
    )
    result = simulate(strategy(), cfg, rows)
    trade = result["trades"][0]
    # 100 USD risk / (0.001 * 100,000) = 1 lot.
    # Buy at 1.1002, target at 1.1022, 200 USD gross less 4 USD commission.
    assert trade["entry_price"] == pytest.approx(1.1002)
    assert trade["exit_price"] == pytest.approx(1.1022)
    assert trade["lots"] == pytest.approx(1)
    assert trade["reason"] == "target"
    assert trade["net_pnl"] == pytest.approx(196)
    assert trade["spread_cost"] == pytest.approx(20)
    assert trade["slippage_cost"] == pytest.approx(10)


def test_signal_exit_fills_next_open_not_signal_close():
    rows = candles(
        [(1.1, 1.1, 1.1, 1.1), (1.1, 1.1005, 1.0995, 1.0995), (1.0993, 1.1, 1.0992, 1.0998)]
    )
    exit_rules = [
        {
            "operator": "below",
            "left": {"kind": "close"},
            "right": {"kind": "constant", "value": 1.0999},
        }
    ]
    result = simulate(strategy(stop=100, exit_rules=exit_rules), config(), rows)
    trade = result["trades"][0]
    # 0.1 lot = 10,000 units. Exit at 1.0993 produces a 7 USD loss.
    assert trade["reason"] == "signal"
    assert trade["lots"] == pytest.approx(0.1)
    assert trade["exit_price"] == pytest.approx(1.0993)
    assert trade["net_pnl"] == pytest.approx(-7)


def test_short_jpy_pip_value_in_quote_currency():
    rows = candles(
        [(150, 150, 150, 150), (150, 150.01, 149.79, 149.9), (149.9, 149.9, 149.9, 149.9)]
    )
    cfg = ExecutionConfig(account_currency="JPY", capital=100000, spread_pips=0, leverage=100)
    trade = simulate(strategy("USDJPY", "short"), cfg, rows)["trades"][0]
    # 10 pips = 0.10 JPY. Risk 1,000 JPY gives 0.1 lot or 10,000 USD.
    assert trade["lots"] == pytest.approx(0.1)
    assert trade["exit_price"] == pytest.approx(149.8)
    assert trade["net_pnl"] == pytest.approx(2000)


def test_gold_contract_and_margin_cap():
    rows = candles(
        [
            (2000, 2000, 2000, 2000),
            (2000, 2000.21, 1999.95, 2000.1),
            (2000.1, 2000.1, 2000.1, 2000.1),
        ]
    )
    trade = simulate(strategy("XAUUSD"), config(), rows)["trades"][0]
    # Risk permits 10 lots, margin permits 10,000 * 100 / (2,000 * 100) = 5 lots.
    assert trade["lots"] == pytest.approx(5)
    assert trade["net_pnl"] == pytest.approx(100)


def test_mark_to_market_drawdown():
    rows = candles(
        [(1.1, 1.1, 1.1, 1.1), (1.1, 1.1005, 1.0995, 1.0995), (1.0995, 1.1, 1.099, 1.099)]
    )
    result = simulate(strategy(stop=100), config(), rows)
    # 0.1 lot * 100,000 * 0.001 = 10 USD.
    assert result["metrics"]["max_drawdown_amount"] == pytest.approx(10)
    assert result["metrics"]["max_drawdown_pct"] == pytest.approx(0.1)
    assert result["metrics"]["final_equity"] == pytest.approx(9990)


def test_profit_factor_and_streaks():
    pnls = [100, -50, 30, -20, -10, 40]
    trades = [{"net_pnl": x, "gross_pnl": x, "commission": 0, "swap": 0} for x in pnls]
    metrics = analytics(trades, 1000, 1090, 5)
    assert metrics["profit_factor"] == pytest.approx(170 / 80)
    assert metrics["win_rate_pct"] == 50
    assert metrics["consecutive_losses"] == 2
    assert metrics["average_trade"] == 15


def test_gap_is_reported_without_fabrication():
    raw = b"timestamp,open,high,low,close,volume\n2026-01-01T00:00:00Z,1,1,1,1,1\n2026-01-01T00:30:00Z,2,2,2,2,1\n"
    mapping = {k: k for k in ("timestamp", "open", "high", "low", "close", "volume")}
    rows, report = normalize(raw, mapping, "UTC", "M15")
    assert len(rows) == 2
    assert report["gap_examples"][0]["seconds"] == 1800


def test_prefix_causality_and_reproducibility():
    rows = candles(
        [
            (1.1, 1.1002, 1.0998, 1.1),
            (1.1, 1.1005, 1.0995, 1.1002),
            (1.1002, 1.1007, 1.0998, 1.1004),
            (1.1004, 1.101, 1.1, 1.1008),
        ]
    )
    spec, cfg = strategy(stop=100), config()
    full = simulate(spec, cfg, rows)
    assert full == simulate(spec, cfg, rows)
    prefix = simulate(spec, cfg, rows[:3])
    assert full["equity"][:2] == prefix["equity"][:2]
    closes = [r[4] for r in rows]
    assert indicator_values(closes, "ema", 2)[:3] == indicator_values(closes[:3], "ema", 2)
