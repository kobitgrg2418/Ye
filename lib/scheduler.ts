/**
 * Deterministic scheduling logic. The model only *proposes* blocks; everything here decides what is
 * actually valid: no overlap with fixed events, inside the working window, breaks enforced, per-task budgets.
 * All times are epoch milliseconds.
 */
import { MINUTE } from "./time";

export interface Interval {
  start: number;
  end: number;
}

export interface PlanBlock {
  taskId: string | null;
  title: string;
  start: number;
  end: number;
  kind: "focus" | "review" | "break";
  reason: string;
}

export interface Unscheduled {
  taskId: string | null;
  title: string;
  reason: string;
}

export function mergeIntervals(list: Interval[]): Interval[] {
  const sorted = list
    .filter((i) => i.end > i.start)
    .map((i) => ({ ...i }))
    .sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const i of sorted) {
    const last = out[out.length - 1];
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else out.push(i);
  }
  return out;
}

/** Free sub-intervals of `window` once `busy` is removed. */
export function subtractIntervals(window: Interval, busy: Interval[]): Interval[] {
  const free: Interval[] = [];
  let cursor = window.start;
  for (const b of mergeIntervals(busy)) {
    if (b.end <= cursor) continue;
    if (b.start >= window.end) break;
    if (b.start > cursor) free.push({ start: cursor, end: Math.min(b.start, window.end) });
    cursor = Math.max(cursor, b.end);
  }
  if (cursor < window.end) free.push({ start: cursor, end: window.end });
  return free;
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

export function totalMinutes(list: Interval[]): number {
  return list.reduce((n, i) => n + (i.end - i.start) / MINUTE, 0);
}

/** Pairs of overlapping items (by id). Used to warn when fixed events collide. */
export function findConflicts<T extends Interval & { id: string }>(items: T[]): [string, string][] {
  const sorted = [...items].sort((a, b) => a.start - b.start);
  const pairs: [string, string][] = [];
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      if (sorted[j].start >= sorted[i].end) break;
      if (sorted[i].id !== sorted[j].id) pairs.push([sorted[i].id, sorted[j].id]);
    }
  }
  return pairs;
}

export interface RepairOptions {
  /** Working window for the local day that contains the given instant. */
  windowFor: (ms: number) => Interval;
  /** Fixed events that block everything. */
  fixed: Interval[];
  /** Fixed events that block internship work (the internship shift itself is *not* in here). */
  fixedForWork?: Interval[];
  /** Task ids that count as internship work (allowed inside the shift). */
  workTaskIds?: Set<string>;
  /** If given, any block whose taskId is not in this set is rejected. */
  knownTaskIds?: Set<string>;
  /** Max schedulable minutes per task (remaining estimate). */
  taskBudgetMinutes?: Record<string, number>;
  breakMinutes: number;
  breakEveryMinutes: number;
  /** Nothing is placed before this instant (e.g. "now" when planning today). */
  notBefore?: number;
  /** Smallest block worth keeping after shrinking. */
  minBlockMinutes?: number;
}

export interface RepairResult {
  blocks: PlanBlock[];
  unscheduled: Unscheduled[];
  adjustments: string[];
  focusMinutes: number;
}

function firstFit(desired: number, dur: number, win: Interval, busy: Interval[]): number | null {
  let c = Math.max(desired, win.start);
  for (let guard = 0; guard < 500; guard++) {
    const hit = busy.find((b) => b.start < c + dur && c < b.end);
    if (!hit) return c + dur <= win.end ? c : null;
    c = hit.end;
  }
  return null;
}

function snap(ms: number, direction: "up" | "down" = "up"): number {
  const step = 5 * MINUTE;
  return direction === "up" ? Math.ceil(ms / step) * step : Math.floor(ms / step) * step;
}

/**
 * Take model-proposed blocks and make them valid. Never trusts the model:
 * - rejects unknown tasks and malformed times
 * - moves blocks out of fixed events / the working window (or shrinks / drops them)
 * - splits blocks longer than `breakEveryMinutes` and inserts breaks between long runs
 * - caps total time per task at its remaining estimate
 */
export function repairPlan(input: PlanBlock[], opts: RepairOptions): RepairResult {
  const adjustments: string[] = [];
  const unscheduled: Unscheduled[] = [];
  const minBlock = (opts.minBlockMinutes ?? 25) * MINUTE;
  const breakMs = opts.breakMinutes * MINUTE;
  const everyMs = opts.breakEveryMinutes * MINUTE;
  const fixed = mergeIntervals(opts.fixed);
  const fixedWork = mergeIntervals(opts.fixedForWork ?? opts.fixed);

  // 1. Sanitize and split long blocks
  const queue: PlanBlock[] = [];
  for (const b of [...input].filter((x) => x.kind !== "break").sort((a, c) => a.start - c.start)) {
    if (opts.knownTaskIds && b.taskId && !opts.knownTaskIds.has(b.taskId)) {
      unscheduled.push({ taskId: null, title: b.title, reason: "The plan referenced a task that does not exist, so it was dropped." });
      continue;
    }
    if (!Number.isFinite(b.start) || !Number.isFinite(b.end) || b.end <= b.start) {
      unscheduled.push({ taskId: b.taskId, title: b.title, reason: "The proposed time was invalid." });
      continue;
    }
    let start = snap(b.start, "down");
    const end = snap(b.end, "up");
    while (end - start > everyMs) {
      queue.push({ ...b, start, end: start + everyMs });
      start += everyMs;
    }
    queue.push({ ...b, start, end });
  }

  // 2. Place sequentially
  const placed: PlanBlock[] = [];
  const out: PlanBlock[] = [];
  const used: Record<string, number> = {};
  let run = 0;
  let prev: PlanBlock | null = null;

  for (const b of queue) {
    const isWork = !!b.taskId && !!opts.workTaskIds?.has(b.taskId);
    const staticBusy = isWork ? fixedWork : fixed;
    const win = opts.windowFor(b.start);
    let dur = b.end - b.start;

    if (b.taskId && opts.taskBudgetMinutes && b.taskId in opts.taskBudgetMinutes) {
      const left = opts.taskBudgetMinutes[b.taskId] * MINUTE - (used[b.taskId] ?? 0);
      if (left < 15 * MINUTE) {
        unscheduled.push({ taskId: b.taskId, title: b.title, reason: "Already fully scheduled for its estimated hours." });
        continue;
      }
      if (dur > left) {
        dur = snap(left, "down");
        adjustments.push(`Trimmed “${b.title}” to its remaining estimate.`);
      }
    }

    const busy = [...staticBusy, ...placed, ...out];
    let desired = Math.max(b.start, win.start, opts.notBefore ?? 0);

    const sameDay = prev ? opts.windowFor(prev.start).start === win.start : false;
    const fixedBetween = (from: number, to: number) => fixed.some((f) => f.start < to && f.end > from);
    let breakAfterPrev = false;
    if (prev && sameDay && desired - prev.end < breakMs && run + dur > everyMs && !fixedBetween(prev.end, desired)) {
      desired = prev.end + breakMs;
      breakAfterPrev = true;
    }

    let startAt = firstFit(desired, dur, win, busy);
    if (startAt === null) {
      // Shrink into the first free slot that is big enough, searching the whole window.
      const free = subtractIntervals(win, busy).filter((f) => f.end > Math.max(desired, opts.notBefore ?? 0));
      const slot = free.find((f) => Math.min(f.end, win.end) - Math.max(f.start, desired) >= minBlock);
      if (slot) {
        startAt = Math.max(slot.start, desired);
        dur = Math.min(dur, slot.end - startAt);
        dur = snap(dur, "down");
        adjustments.push(`Shortened “${b.title}” to fit the free time.`);
      }
    }
    if (startAt === null || dur < minBlock) {
      unscheduled.push({ taskId: b.taskId, title: b.title, reason: "No free time left that day inside your working hours." });
      continue;
    }
    const snapped = snap(startAt, "up");
    startAt = snapped;
    if (snapped + dur > win.end || busy.some((x) => x.start < snapped + dur && snapped < x.end)) {
      const retry = firstFit(snapped, dur, win, busy);
      if (retry === null) {
        unscheduled.push({ taskId: b.taskId, title: b.title, reason: "No free time left that day inside your working hours." });
        continue;
      }
      startAt = retry;
    }

    if (Math.abs(startAt - b.start) >= 5 * MINUTE) adjustments.push(`Moved “${b.title}” to avoid a clash or the day's limits.`);

    const gap = prev && sameDay ? startAt - prev.end : Number.POSITIVE_INFINITY;
    const brokeRun = !prev || !sameDay || gap >= breakMs || fixedBetween(prev.end, startAt);
    if (brokeRun) run = 0;
    if (breakAfterPrev && prev && startAt - prev.end >= breakMs && !fixedBetween(prev.end, prev.end + breakMs)) {
      out.push({ taskId: null, title: "Break", start: prev.end, end: prev.end + breakMs, kind: "break", reason: "Short rest after a long focus run." });
    }

    const block: PlanBlock = { ...b, start: startAt, end: startAt + dur };
    placed.push(block);
    run += dur;
    prev = block;
    if (b.taskId) used[b.taskId] = (used[b.taskId] ?? 0) + dur;
  }

  const blocks = [...placed, ...out].sort((a, b) => a.start - b.start);
  const focusMinutes = totalMinutes(placed);
  return { blocks, unscheduled, adjustments: Array.from(new Set(adjustments)), focusMinutes };
}

/** Free minutes inside a window after fixed events (used for the workload meter and prompts). */
export function availableMinutes(win: Interval, fixed: Interval[]): number {
  return totalMinutes(subtractIntervals(win, fixed));
}
