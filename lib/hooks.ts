"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, ApiError } from "./api/client";
import type { CourseDto, DashboardDto, Health, OccurrenceDto, SettingsDto, TaskDto, WorkLogDto } from "./types";


export interface TaskQuery {
  courseId?: string;
  type?: string;
  status?: string;
  dueFrom?: string;
  dueTo?: string;
  q?: string;
  open?: boolean;
}

function qs(params: Record<string, string | boolean | undefined>): string {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "" && v !== false) u.set(k, v === true ? "1" : v);
  const s = u.toString();
  return s ? `?${s}` : "";
}

export const useDashboard = (initial?: DashboardDto) =>
  useQuery({ queryKey: ["dashboard"], queryFn: () => api<DashboardDto>("/api/dashboard"), initialData: initial, refetchInterval: 60_000 });

export const useTasks = (f: TaskQuery = {}, initial?: TaskDto[]) =>
  useQuery({
    queryKey: ["tasks", f],
    queryFn: async () => (await api<{ tasks: TaskDto[] }>(`/api/tasks${qs({ ...f })}`)).tasks,
    initialData: Object.keys(f).length === 0 ? initial : undefined,
    placeholderData: keepPreviousData,
  });

export const useCourses = (initial?: CourseDto[]) =>
  useQuery({ queryKey: ["courses"], queryFn: async () => (await api<{ courses: CourseDto[] }>("/api/courses")).courses, initialData: initial });

export const useSettings = (initial?: SettingsDto) =>
  useQuery({ queryKey: ["settings"], queryFn: () => api<SettingsDto>("/api/settings"), initialData: initial });

export const useWorkLogs = (from?: string, to?: string) =>
  useQuery({
    queryKey: ["worklogs", from, to],
    queryFn: async () => (await api<{ logs: WorkLogDto[] }>(`/api/worklogs${qs({ from, to })}`)).logs,
  });

export const useEvents = (from: string, to: string) =>
  useQuery({
    queryKey: ["events", from, to],
    queryFn: () => api<{ occurrences: OccurrenceDto[]; conflicts: [string, string][] }>(`/api/events?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
    placeholderData: keepPreviousData,
  });

export const useAiHealth = () =>
  useQuery({
    queryKey: ["health"],
    queryFn: () => api<Health>("/api/ai/health"),
    refetchInterval: 30_000,
    staleTime: 15_000,
    retry: false,
  });

/** Everything except AI health and cached briefings is refreshed after a write. */
export function useInvalidateData() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "health" && q.queryKey[0] !== "briefing" });
}

export function useApiMutation<TVars, TOut>(fn: (v: TVars) => Promise<TOut>, opts: { success?: string; silent?: boolean } = {}) {
  const invalidate = useInvalidateData();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      if (opts.success) toast.success(opts.success);
      void invalidate();
    },
    onError: (err) => {
      if (!opts.silent) toast.error(err instanceof ApiError ? err.message : "Something went wrong.");
    },
  });
}
