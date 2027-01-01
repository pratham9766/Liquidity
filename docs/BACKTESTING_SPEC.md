# Backtesting specification

The engine processes UTC OHLC candles sequentially. Signals use completed candles and fill at the next candle open. Only one long or short position can be open. Entry conditions are ANDed. Exit conditions are ANDed and fill at the next open. A position still open at the end is closed at the final close.

## Prices and costs

Input OHLC prices are treated as mid prices. Market buys use mid plus half spread plus slippage. Market sells use mid minus half spread minus slippage. Stop and target checks use the executable bid or ask derived from the candle range. A gap through a stop fills at the opening executable price with slippage. A target fills at its limit without favorable price improvement. If both levels are touched after the open and their order is unknown, the stop wins.

Commission is charged per lot per side. Swap is a nonnegative cost per lot per elapsed day, prorated by seconds. Spread and slippage are already embedded in execution prices. The reported cost fields describe their assumed amounts and must not be subtracted a second time.

## Sizing and currencies

Risk percentage is applied to current balance divided by stop distance times contract size. Size is rounded down to the lot step and capped by the configured leverage margin. A signal is skipped when size falls below the minimum. Risk sizing excludes costs and gap losses.

Instrument assumptions are fixed in engine.py. EURUSD and GBPUSD use 100,000 base units per lot and a 0.0001 pip. USDJPY uses 100,000 base units and a 0.01 pip. XAUUSD uses 100 ounces and a 0.01 pip. These are research assumptions and may differ from broker specifications.

The account currency must equal the instrument quote currency. Cross-currency conversion, variable spreads, margin liquidation, partial fills, tick ordering and financing calendars are unsupported. Results are unsuitable for broker-equivalent performance claims.

## Metrics

Net profit is final equity minus initial capital. Gross profit and loss sum positive and negative executed-price P&L before commission and swap. Win rate and streaks use net closed-trade P&L. Profit factor divides positive net trade P&L by the absolute negative net trade P&L. Undefined ratios return null. Maximum drawdown uses the peak and marked liquidation equity at candle closes. Equity includes estimated closing commission and accrued swap. All positions close at the dataset boundary.

The engine version, immutable strategy version, dataset checksum and configuration identify the simulation. Missing intervals are reported during import and never filled. Results may reflect gaps in the supplied data.
