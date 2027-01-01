# Market data providers

CSV is the default offline source. The MarketDataProvider protocol and CSVProvider normalize user-supplied files. The optional AlphaVantageProvider imports FX intraday OHLC for EURUSD, GBPUSD and USDJPY at M1, M5, M15 or H1. Gold and other intervals are unsupported by this adapter.

## Opt-in

Set ALPHAVANTAGE_ENABLED=true, ALPHAVANTAGE_LICENSE_CONFIRMED=true and ALPHAVANTAGE_API_KEY in the server environment or private .env. The license flag is an operator assertion that the intended use is permitted. Do not enable it without confirming entitlement. Never send the key to a browser.

POST /api/v1/datasets/import/alphavantage with `{"symbol":"EURUSD","timeframe":"M15"}` while authenticated. The adapter uses the fixed Alpha Vantage HTTPS endpoint, rejects redirects, limits response size and time, and never returns upstream error bodies or URLs. The response has no volume, so volume is null. No data is synthesized. The provider is disabled by default.

## Limits and licensing

The local safeguard allows one request per minute and 20 per rolling 24 hours across the deployment. PostgreSQL advisory locking serializes reservations. A failed upstream request still consumes the local allowance. These limits are conservative application limits, not a provider entitlement. Alpha Vantage identifies FX_INTRADAY as a premium endpoint. Its published standard limit is 25 requests per day, and plans and terms can change. Confirm the applicable plan and usage rights before enabling it.

Provider data cannot be shared using the CSV chart-sharing option. Results and derived analytics may also be subject to licensing terms. Review the provider agreement before sharing any results or deploying to multiple users. No live provider request was made during verification because no licensed API key was supplied.

Sources

- [Alpha Vantage API documentation](https://www.alphavantage.co/documentation/)
- [Premium plans and limits](https://www.alphavantage.co/premium/)
- [Terms of service](https://www.alphavantage.co/terms_of_service/)
