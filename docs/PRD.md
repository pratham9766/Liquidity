# Liquidity backend MVP

Liquidity is a free, private-by-default workspace for collaborative forex and gold strategy research. Users register, create private repositories, invite collaborators, version strategies, import historical candles and submit reproducible simulations.

## Boundaries

- Owners manage repository settings and membership. Collaborators create strategies and runs and participate in discussions. Viewers read repository information.
- Dataset files belong to their uploader. Repository members can inspect completed run results and provenance, but cannot download another user's source dataset.
- DSL strategies use a bounded, versioned schema. Python source can be stored privately, but execution remains unavailable until an independently verified isolation service exists.
- Historical simulations do not establish future performance. There is no live execution, broker integration, payment system or investment advice.
- Public discovery and leaderboards are outside this backend milestone. Follows expose no private repository activity.
