# Strategy schema baseline

The current local prototype accepts a strict Pydantic specification with a name, fast EMA period and slow EMA period. Unknown fields are rejected. Periods must satisfy 2 ≤ fast ≤ 200, 3 ≤ slow ≤ 500 and fast < slow.

```json
{"name": "EMA crossover", "fast": 12, "slow": 26}
```

The engine initializes both EMAs at the first close, evaluates crossings after the slow-period warmup and fills at the next candle open. It holds at most one long position and applies a per-order fee in basis points. Open positions are marked at the final close. A signal on the last candle has no subsequent fill.

This is a prototype contract. The engine milestone will introduce an explicit schema version, typed operators, instrument metadata, execution assumptions and regression fixtures. Existing saved specifications must remain readable or receive an explicit migration.
