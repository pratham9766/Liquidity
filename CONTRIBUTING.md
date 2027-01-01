# Contributing

Create a feature branch from main, make a focused change, and open a pull request. Use descriptive commits such as `feat: validate candle imports` or `fix: handle invalid timestamps`.

Run the backend tests from `backend` with `python -m pytest`. Include tests and a migration for database changes. Never commit credentials, imported market data or database dumps.

Request review from another contributor before merging. Repository maintainers should enable branch protection on main, require the Checks workflow and at least one approving review, and maintain at least two administrators. These settings must be configured in GitHub.
