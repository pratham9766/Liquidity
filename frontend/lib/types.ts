import type { StrategySpec } from "./strategy-schema";

export type Profile = { id: string; email: string; username: string; bio: string };
export type Repository = {
  id: string; owner_id: string; name: string; description: string;
  visibility: string; created_at: string; updated_at: string;
};
export type Role = "OWNER" | "COLLABORATOR" | "VIEWER";
export type Member = { user_id: string; role: Role };
export type Invitation = { id: string; repository_id: string; role: Exclude<Role, "OWNER">; status: string };
export type Strategy = {
  id: string; repository_id: string; name: string; description: string;
  execution_type: "DSL" | "PYTHON"; created_at: string;
  updated_at: string; creator_id: string | null; current_version: number | null;
  current_version_id: string | null; current_version_created_at: string | null;
  creator_username: string | null; symbol: string | null; timeframe: string | null; side: string | null;
};
export type StrategyVersion = {
  id: string; strategy_id: string; number: number; author_id: string | null;
  created_at: string; notes: string; schema_version: string; spec: StrategySpec;
  source?: string | null;
};
export type StrategyCreate = { name: string; description: string; execution_type: "DSL"; spec: StrategySpec };
export type PublicProfile = { id: string; username: string; bio: string };
export type VersionDiff = { left: string; right: string; diff: string[] };
export type Dataset = {
  id: string; symbol: string; timeframe: string; row_count: number;
  start: string; end: string; created_at: string;
  checksum: string; source_timezone: string; metadata: { gap_examples?: unknown[]; gap_examples_capped?: boolean };
};
export type ExecutionConfig = {
  account_currency: string; capital: number; spread_pips: number; slippage_pips: number;
  commission_per_lot_side: number; swap_per_lot_day: number; leverage: number;
  lot_step: number; min_lots: number; share_chart_data: boolean;
};
export type Job = {
  id: string; repository_id: string | null; version_id: string; dataset_id: string;
  status: "PENDING" | "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED";
  created_at: string; error_code: string | null;
  config: ExecutionConfig; engine_version: string; started_at: string | null; finished_at: string | null;
};
export type Result = Job & { strategy_id: string; dataset_checksum: string; metrics: Record<string, number | null> };
export type Page<T> = { items: T[]; offset: number; limit: number; total: number; next_offset: number | null };
export type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number | null };
export type SeriesPoint = { time: number; equity: number; drawdown_amount: number; drawdown_pct: number };
export type Trade = { entry_time: string; exit_time: string; side: string; lots: number; entry_price: number;
  exit_price: number; net_pnl: number; commission: number; spread_cost: number; slippage_cost: number; swap: number; reason: string };
export type Marker = { time: number; position: "belowBar" | "aboveBar"; shape: "arrowUp" | "arrowDown" | "circle";
  color: string; text: string; sequence: number };
export type Indicators = { series: { name: string; values: { time: number; value: number }[] }[];
  offset: number; limit: number; total: number; next_offset: number | null };
export type Monthly = { month: string; opening_equity: number; closing_equity: number; net_change: number; return_pct: number | null };
export type Bin = { lower: number; upper: number; count: number };
export type ApiErrorBody = {
  error?: { code: string; message: string; field_errors: { field: string; message: string }[]; request_id: string | null };
};
