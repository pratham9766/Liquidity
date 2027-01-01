"use client";

import { useQuery, useQueries } from "@tanstack/react-query";
import { api } from "./api";

export const keys = {
  me: ["me"] as const, repos: ["repositories"] as const, invites: ["invitations"] as const,
  repo: (id: string) => ["repository", id] as const,
  members: (id: string) => ["members", id] as const,
  strategies: (id: string) => ["strategies", id] as const,
  jobs: (id: string) => ["jobs", id] as const,
  datasets: ["datasets"] as const,
};
export const useMe = () => useQuery({ queryKey: keys.me, queryFn: ({ signal }) => api.me(signal) });
export const useRepos = () => useQuery({ queryKey: keys.repos, queryFn: ({ signal }) => api.repositories(signal) });
export const useInvites = () => useQuery({ queryKey: keys.invites, queryFn: ({ signal }) => api.invitations(signal) });
export const useDatasets = () => useQuery({ queryKey: keys.datasets, queryFn: ({ signal }) => api.datasets(signal) });
export const useRepo = (id: string) => useQuery({ queryKey: keys.repo(id), queryFn: ({ signal }) => api.repository(id, signal) });
export const useMembers = (id: string, enabled = true) => useQuery({ queryKey: keys.members(id), enabled, queryFn: ({ signal }) => api.members(id, signal) });
export function useRepoActivity(ids: string[]) {
  const strategies = useQueries({ queries: ids.map(id => ({
    queryKey: keys.strategies(id), queryFn: ({ signal }: { signal: AbortSignal }) => api.strategies(id, signal),
  })) });
  const jobs = useQueries({ queries: ids.map(id => ({
    queryKey: keys.jobs(id), queryFn: ({ signal }: { signal: AbortSignal }) => api.jobs(id, signal),
  })) });
  return { strategies, jobs };
}
