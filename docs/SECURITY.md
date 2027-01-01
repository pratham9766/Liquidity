# Security

## Authentication

Passwords are salted and hashed with scrypt using N=131072, r=8 and p=1. Access tokens expire after 15 minutes. Refresh tokens expire after seven days and rotate atomically. Logout revokes the session. Store tokens securely in the client and use HTTPS outside localhost. Do not log tokens, passwords or source code.

## Authorization

Every private route checks the authenticated user. Repository membership controls read and write access. Dataset ownership is separate from repository membership. Archived repositories and strategies are inaccessible. Version mutation is blocked by database triggers.

## Deployment

Bind local services to loopback. Before public deployment add a trusted TLS reverse proxy, shared rate limiting, request streaming limits, operational monitoring, database backups and restore drills. The in-process authentication limiter is intended for local development. Configure independent database roles and restrict filesystem access. Protect the dataset directory and its backups.

Python execution is disabled. Never run user source in the API process or ordinary worker. A future sandbox requires an independent security review and resource and isolation tests.

## Data handling

CSV files are bounded, checked for schema and numeric validity, and stored under generated keys. The server verifies normalized file checksums before execution. Invalid rows and gaps are reported without filling missing prices. Existing unowned records are never exposed to users.

Dataset chart access requires ownership or explicit CSV sharing on a repository run. External provider chart sharing is prohibited. Provider credentials stay on the server and requests are rate limited. See [Market data providers](MARKET_DATA_PROVIDERS.md) for licensing and operational constraints.
