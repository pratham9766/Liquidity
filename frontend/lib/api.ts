import type { ApiErrorBody, Dataset, Invitation, Job, Member, Profile, PublicProfile, Repository, Strategy, StrategyCreate, StrategyVersion, VersionDiff } from "./types";
import type { StrategySpec } from "./strategy-schema";

export class ApiError extends Error {
  constructor(message: string, public status: number, public fields: { field: string; message: string }[] = []) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, method = "GET", data?: unknown, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/gateway/${path}`, {
      method, credentials: "same-origin", cache: "no-store", signal,
      headers: data === undefined ? undefined : { "Content-Type": "application/json" },
      body: data === undefined ? undefined : JSON.stringify(data),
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
};
