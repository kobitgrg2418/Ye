import type { DB } from "../db/client";
import { FIXED_EVENT_TYPES, isWorkTaskType } from "../constants";
import { mergeIntervals, subtractIntervals, type Interval } from "../scheduler";
import { addDaysKey, dayEndUtc, dayStartUtc, formatLocal, localDateKey, MINUTE, todayKey, zonedToUtc } from "../time";
import type { SettingsDto, TaskDto } from "../types";
import { getSettings, listTasks, loadOccurrences } from "./data";

export interface PlanDay {
  date: string;
  weekday: string;
  fixed: { start: number; end: number; title: string }[];
  free: Interval[];
  shiftFree: Interval[];
}

export interface PlanCtx {
  settings: SettingsDto;
  days: PlanDay[];
  tasks: TaskDto[];
  /** alias ("T1") -> real task id */
  alias: Map<string, string>;
  rev: Map<string, string>;
  fixedAll: Interval[];
  fixedNoShift: Interval[];
  windowFor: (ms: number) => Interval;
  notBefore: number;
  workTaskIds: Set<string>;
  knownTaskIds: Set<string>;
  budget: Record<string, number>;
}

export function makeWindowFor(s: SettingsDto) {
  return (ms: number): Interval => {
    const key = localDateKey(ms);
    return { start: zonedToUtc(key, s.workStart).getTime(), end: zonedToUtc(key, s.workEnd).getTime() };
  };
}

const isFixed = (type: string) => (FIXED_EVENT_TYPES as readonly string[]).includes(type);

/** Tasks worth showing to a small local model: open, and due soon (or important). */
export function relevantTasks(all: TaskDto[], horizonKey: string, limit = 20): TaskDto[] {
  const horizon = dayEndUtc(addDaysKey(horizonKey, 14)).toISOString();
  return all
    .filter((t) => t.status !== "done")
    .filter((t) => (t.dueAt ? t.dueAt <= horizon : t.priority <= 2 || t.status === "in_progress"))
    .slice(0, limit);
}

export function buildPlanCtx(db: DB, dates: string[], opts: { replan?: boolean } = {}): PlanCtx {
  const settings = getSettings(db);
  const windowFor = makeWindowFor(settings);
  const from = dayStartUtc(dates[0]).toISOString();
  const to = dayEndUtc(dates[dates.length - 1]).toISOString();
  const occ = loadOccurrences(db, from, to);
  const nowMs = Date.now();
  const notBefore = dates[0] <= todayKey() ? Math.ceil(nowMs / (5 * MINUTE)) * 5 * MINUTE : 0;

  const fixedOcc = occ.filter((o) => isFixed(o.type));
  const flexible = occ.filter((o) => !isFixed(o.type)).filter((o) => !(opts.replan && o.source === "ai" && Date.parse(o.start) > nowMs));
  const iv = (o: { start: string; end: string }): Interval => ({ start: Date.parse(o.start), end: Date.parse(o.end) });

  const fixedAll = mergeIntervals([...fixedOcc, ...flexible].map(iv));
  const fixedNoShift = mergeIntervals([...fixedOcc.filter((o) => o.type !== "internship_shift"), ...flexible].map(iv));

  const days: PlanDay[] = dates.map((date) => {
    const base = windowFor(dayStartUtc(date).getTime() + 12 * 3_600_000);
    const win = { start: Math.max(base.start, notBefore), end: base.end };
    const free = win.end > win.start ? subtractIntervals(win, fixedAll) : [];
    const workFree = win.end > win.start ? subtractIntervals(win, fixedNoShift) : [];
    const shiftFree = workFree.flatMap((w) => subtractIntervals(w, free)).filter((i) => i.end - i.start >= 15 * MINUTE);
    return {
      date,
      weekday: formatLocal(dayStartUtc(date).getTime() + 12 * 3_600_000, "EEE"),
      fixed: fixedOcc
        .filter((o) => localDateKey(o.start) === date)
        .map((o) => ({ ...iv(o), title: o.title })),
      free: free.filter((i) => i.end - i.start >= 15 * MINUTE),
      shiftFree,
    };
  });

  const tasks = relevantTasks(listTasks(db, { open: true }), dates[dates.length - 1]);
  const alias = new Map<string, string>();
  const rev = new Map<string, string>();
  tasks.forEach((t, i) => {
    alias.set(`T${i + 1}`, t.id);
    rev.set(t.id, `T${i + 1}`);
  });

  const scheduled: Record<string, number> = {};
  for (const o of flexible) if (o.taskId) scheduled[o.taskId] = (scheduled[o.taskId] ?? 0) + (Date.parse(o.end) - Date.parse(o.start)) / MINUTE;
  const budget: Record<string, number> = {};
  for (const t of tasks) budget[t.id] = Math.max(0, (t.estimatedHours - t.focusedHours) * 60 - (scheduled[t.id] ?? 0));

  return {
    settings,
    days,
    tasks,
    alias,
    rev,
    fixedAll,
    fixedNoShift,
    windowFor,
    notBefore,
    workTaskIds: new Set(tasks.filter((t) => isWorkTaskType(t.type)).map((t) => t.id)),
    knownTaskIds: new Set(tasks.map((t) => t.id)),
    budget,
  };
}
