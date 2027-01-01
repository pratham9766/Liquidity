# Strategy DSL 1.0

A strategy has a symbol, timeframe, side, entry conditions, optional exit conditions and risk settings. Unknown fields and operators are rejected. Up to ten entry and ten exit conditions and eight distinct indicators are supported.

```json
{
  "schema_version": "1.0",
  "symbol": "EURUSD",
  "timeframe": "M15",
  "side": "long",
  "entry": [{
    "operator": "crosses_above",
    "left": {"kind": "ema", "period": 20},
    "right": {"kind": "ema", "period": 50}
  }],
  "exit": [],
  "risk": {"risk_percent": 1, "stop_pips": 20, "reward_multiple": 2}
}
```

Supported operands are open, high, low, close, constant with value, and ema, sma or rsi with period from 2 to 500. Operators are above, below, crosses_above and crosses_below. Crossovers compare the previous and current completed bar. Indicator warmup produces no signal until enough history exists.

Conditions within each entry or exit list are combined with AND. MACD, OR groups and fixed-quantity sizing are unsupported. See [Strategy Lab](STRATEGY_LAB.md) for the authenticated validation and version workflow.

EMA is seeded with the first period's simple average and uses 2/(period+1) smoothing. RSI uses rolling simple average gains and losses, with 50 for a flat window. This differs from Wilder's smoothed RSI. The engine evaluates all conditions using data available at the current bar only.
