"""Reference accounting, causal indicators, and CSV validation."""

import pytest
from pydantic import ValidationError

from app.engine import ExecutionConfig, indicator_values, simulate
from app.ingestion import normalize
from app.python_boundary import DisabledSandbox, SandboxRequest, validate_source
from app.strategy_schema import StrategyDSL

MAPPING = {k: k for k in ("timestamp", "open", "high", "low", "close", "volume")}


def spec(side="long"):
    return StrategyDSL.model_validate(
        {
            "symbol": "EURUSD",
            "timeframe": "M15",
            "side": side,
            "entry": [
                {
                    "operator": "above",
                    "left": {"kind": "close"},
                    "right": {"kind": "constant", "value": 0},
                }
            ],
            "risk": {"risk_percent": 1, "stop_pips": 10, "reward_multiple": 2},
        }
    )


def config():
    return ExecutionConfig(
        account_currency="USD",
        capital=10000,
        spread_pips=0,
        slippage_pips=0,
        commission_per_lot_side=2,
        leverage=100,
    )


def test_stop_wins_when_both_touched():
    rows = [
        ["2026-01-01T00:00:00+00:00", 1.1, 1.1, 1.1, 1.1],
        ["2026-01-01T00:15:00+00:00", 1.1, 1.103, 1.098, 1.1],
    ]
    # Add a third candle to meet the engine's minimum sample size.
    rows.append(["2026-01-01T00:30:00+00:00", 1.1, 1.1, 1.1, 1.1])
    result = simulate(spec(), config(), rows)
    first = result["trades"][0]
    assert first["reason"] == "stop"
    assert first["lots"] == pytest.approx(1)
    assert first["net_pnl"] == pytest.approx(-104)


@pytest.mark.parametrize("kind", ["ema", "sma", "rsi"])
def test_indicators_do_not_use_future(kind):
    closes = [1, 2, 1, 4, 3, 5, 2, 7]
    assert indicator_values(closes, kind, 3)[:5] == indicator_values(closes[:5], kind, 3)


def test_schema_rejects_unknown_rules():
    with pytest.raises(ValidationError):
        StrategyDSL.model_validate(
            {
                "symbol": "EURUSD",
                "timeframe": "M15",
                "entry": [
                    {
                        "operator": "eval",
                        "left": {"kind": "close"},
                        "right": {"kind": "constant", "value": 1},
                    }
                ],
            }
        )


def test_csv_gaps_duplicates_and_timezone():
    header = "timestamp,open,high,low,close,volume\n"
    rows = "2026-01-01T00:00:00,1,2,1,2,4\n2026-01-01T00:30:00,2,3,2,3,5\n"
    normalized, report = normalize((header + rows).encode(), MAPPING, "UTC", "M15")
    assert normalized[0][0].endswith("+00:00") and len(report["gap_examples"]) == 1
    with pytest.raises(ValueError, match="Duplicate"):
        normalize(
            (header + rows.splitlines()[0] + "\n" + rows.splitlines()[0] + "\n").encode(),
            MAPPING,
            "UTC",
            "M15",
        )
    with pytest.raises(ValueError):
        normalize((header + "2026-01-01T00:00:00,2,1,1,2,4\n").encode(), MAPPING, "UTC", "M15")


def test_python_boundary_is_disabled():
    validate_source("class Strategy:\n    def on_bar(self, bar): pass")
    with pytest.raises(ValueError):
        validate_source("print('invalid')")
    with pytest.raises(RuntimeError):
        DisabledSandbox().execute(SandboxRequest("class Strategy: pass", "input"))
