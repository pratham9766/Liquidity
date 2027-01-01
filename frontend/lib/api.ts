import type { ApiErrorBody, Dataset, Invitation, Job, Member, Profile, PublicProfile, Repository, Strategy, StrategyCreate, StrategyVersion, VersionDiff, ExecutionConfig, Result, Page, Candle, SeriesPoint, Trade, Marker, Indicators, Monthly, Bin } from "./types";
import type { StrategySpec } from "./strategy-schema";

export class ApiError extends Error {
  constructor(message: string, public status: number, public fields: { field: string; message: string }[] = []) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, method = "GET", data?: unknown, signal?: AbortSignal, key?: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/gateway/${path}`, {
      method, credentials: "same-origin", cache: "no-store", signal,
      headers: { ...(data !== undefined && !(data instanceof FormData) ? { "Content-Type": "application/json" } : {}), ...(key ? { "Idempotency-Key": key } : {}) },
      body: data === undefined ? undefined : data instanceof FormData ? data : JSON.stringify(data),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new ApiError("Connection lost. Check the workspace before retrying a save.", 0);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as ApiErrorBody;
    throw new ApiError(body.error?.message || "Request failed. Please try again.", response.status, body.error?.field_errors);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

const page = (offset = 0, limit = 100) => `offset=${offset}&limit=${limit}`;
export const api = {
  login: (email: string, password: string) => request<{ ok: boolean }>("auth/login", "POST", { email, password }),
  register: (email: string, username: string, password: string) => request<Profile>("auth/register", "POST", { email, username, password }),
  logout: () => request<void>("auth/logout", "POST"),
  me: (signal?: AbortSignal) => request<Profile>("users/me", "GET", undefined, signal),
  updateProfile: (username: string, bio: string) => request<Profile>("users/me", "PUT", { username, bio }),
  repositories: (signal?: AbortSignal, offset = 0) => request<Repository[]>(`repositories?${page(offset)}`, "GET", undefined, signal),
  repository: (id: string, signal?: AbortSignal) => request<Repository>(`repositories/${id}`, "GET", undefined, signal),
  createRepository: (name: string, description: string) => request<Repository>("repositories", "POST", { name, description }),
  updateRepository: (id: string, name: string, description: string) => request<Repository>(`repositories/${id}`, "PUT", { name, description }),
  members: (id: string, signal?: AbortSignal) => request<Member[]>(`repositories/${id}/members`, "GET", undefined, signal),
  invite: (id: string, user_id: string, role: "COLLABORATOR" | "VIEWER") =>
    request<{ id: string; status: string }>(`repositories/${id}/invitations`, "POST", { user_id, role }),
  invitations: (signal?: AbortSignal) => request<Invitation[]>(`invitations?${page()}`, "GET", undefined, signal),
  respond: (id: string, action: "accept" | "reject") => request<{ id: string; status: string }>(`invitations/${id}/${action}`, "POST"),
  strategies: (id: string, signal?: AbortSignal) => request<Strategy[]>(`repositories/${id}/strategies?${page()}`, "GET", undefined, signal),
  strategyPage: (id: string, offset: number, signal?: AbortSignal) => request<Strategy[]>(`repositories/${id}/strategies?${page(offset)}`, "GET", undefined, signal),
  strategy: (id: string, signal?: AbortSignal) => request<Strategy>(`strategies/${id}`, "GET", undefined, signal),
  createStrategy: (repo: string, body: StrategyCreate) => request<Strategy & { version: StrategyVersion }>(`repositories/${repo}/strategies`, "POST", body),
  updateStrategy: (id: string, name: string, description: string) => request<Strategy>(`strategies/${id}`, "PUT", { name, description }),
  archiveStrategy: (id: string) => request<void>(`strategies/${id}`, "DELETE"),
  validateStrategy: (repo: string, spec: StrategySpec) => request<{ spec: StrategySpec }>(`repositories/${repo}/strategy-validation`, "POST", { spec }),
  versions: (id: string, offset = 0, signal?: AbortSignal) => request<StrategyVersion[]>(`strategies/${id}/versions?${page(offset)}`, "GET", undefined, signal),
  version: (id: string, signal?: AbortSignal) => request<StrategyVersion>(`strategy-versions/${id}`, "GET", undefined, signal),
  createVersion: (id: string, spec: StrategySpec, notes: string, base_version_id: string) =>
    request<StrategyVersion>(`strategies/${id}/versions`, "POST", { spec, notes, base_version_id }),
  compareVersions: (id: string, left: string, right: string, signal?: AbortSignal) =>
    request<VersionDiff>(`strategies/${id}/versions/compare?${new URLSearchParams({ left, right })}`, "GET", undefined, signal),
  publicProfile: (id: string, signal?: AbortSignal) => request<PublicProfile>(`users/${id}`, "GET", undefined, signal),
  jobs: (id: string, signal?: AbortSignal) => request<Job[]>(`repositories/${id}/backtests?${page()}`, "GET", undefined, signal),
  datasets: (signal?: AbortSignal) => request<Dataset[]>(`datasets?${page()}`, "GET", undefined, signal),
  uploadDataset: (data: FormData) => request<Dataset>("datasets", "POST", data),
  datasetCandles: (id: string, offset = 0, limit = 2000, signal?: AbortSignal) =>
    request<Page<Candle>>(`datasets/${id}/candles?${page(offset, limit)}`, "GET", undefined, signal),
  submitBacktest: (version_id: string, dataset_id: string, config: ExecutionConfig, key: string) =>
    request<Job>("backtests", "POST", { version_id, dataset_id, config }, undefined, key),
  job: (id: string, signal?: AbortSignal) => request<Job>(`backtests/${id}`, "GET", undefined, signal),
  cancelJob: (id: string) => request<Job>(`backtests/${id}/cancel`, "POST"),
  result: (id: string, signal?: AbortSignal) => request<Result>(`backtests/${id}/results`, "GET", undefined, signal),
  series: (id: string, offset = 0, signal?: AbortSignal) => request<Page<SeriesPoint>>(`backtests/${id}/series?${page(offset, 2000)}`, "GET", undefined, signal),
  candles: (id: string, offset = 0, signal?: AbortSignal) => request<Page<Candle>>(`backtests/${id}/candles?${page(offset, 2000)}`, "GET", undefined, signal),
  indicators: (id: string, offset = 0, signal?: AbortSignal) => request<Indicators>(`backtests/${id}/indicators?${page(offset, 2000)}`, "GET", undefined, signal),
  markers: (id: string, offset = 0, signal?: AbortSignal) => request<{ items: Marker[]; next_offset: number | null }>(`backtests/${id}/markers?${page(offset, 1000)}`, "GET", undefined, signal),
  trades: (id: string, offset = 0, signal?: AbortSignal) => request<Trade[]>(`backtests/${id}/trades?${page(offset, 100)}`, "GET", undefined, signal),
  monthly: (id: string, signal?: AbortSignal) => request<Monthly[]>(`backtests/${id}/monthly`, "GET", undefined, signal),
  distribution: (id: string, signal?: AbortSignal) => request<Bin[]>(`backtests/${id}/distribution`, "GET", undefined, signal),
  logs: (id: string, signal?: AbortSignal) => request<{ message: string; created_at: string }[]>(`backtests/${id}/logs`, "GET", undefined, signal),
  compareRuns: (left: string, right: string, signal?: AbortSignal) => request<{
    left: Job & { metrics: Record<string, number | null> }; right: Job & { metrics: Record<string, number | null> };
    same_dataset: boolean; same_config: boolean; source_diff: string[]; left_spec: StrategySpec; right_spec: StrategySpec;
  }>(`analytics/compare?${new URLSearchParams({ left, right })}`, "GET", undefined, signal),
};
