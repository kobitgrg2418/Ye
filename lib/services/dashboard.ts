import type { DB } from "../db/client";
import { FIXED_EVENT_TYPES } from "../constants";
import { findConflicts, subtractIntervals, totalMinutes, mergeIntervals, type Interval } from "../scheduler";
import {
  addDaysKey,
  dayEndUtc,
  dayStartUtc,
  HOUR,
  localDateKey,
  relativeDue,
  todayKey,
  weekStartKey,
  workDayKeys,
} from "../time";
import type { DashboardDto, OccurrenceDto, RadarItem, SettingsDto, TaskDto } from "../types";
import { makeWindowFor } from "./ai-context";
import { getSettings, listCourses, listTasks, loadOccurrences } from "./data";

const isFixed = (t: string) => (FIXED_EVENT_TYPES as readonly string[]).includes(t);
const iv = (o: OccurrenceDto): Interval => ({ start: Date.parse(o.start), end: Date.parse(o.end) });

/** Free minutes in a day's working window: [outside the internship shift, inside it]. */
export function dayCapacity(settings: SettingsDto, date: string, occ: OccurrenceDto[]): { uni: number; work: number } {
  const win = makeWindowFor(settings)(dayStartUtc(date).getTime() + 12 * HOUR);
  const today = occ.filter((o) => localDateKey(o.start) === date);
  const fixed = today.filter((o) => isFixed(o.type));
  const all = mergeIntervals(fixed.map(iv));
  const noShift = mergeIntervals(fixed.filter((o) => o.type !== "internship_shift").map(iv));
  const uni = totalMinutes(subtractIntervals(win, all));
  const work = Math.max(0, totalMinutes(subtractIntervals(win, noShift)) - uni);
  return { uni, work };
}

export function taskScore(t: TaskDto, now: number): number {
  let s = (5 - t.priority) * 40 + (t.status === "in_progress" ? 20 : 0);
  if (t.dueAt) {
    const h = (Date.parse(t.dueAt) - now) / HOUR;
    s += h < 0 ? 1000 : h < 24 ? 500 : h < 72 ? 220 : h < 168 ? 80 : 0;
  }
  return s;
}

export function getDashboard(db: DB, date: string = todayKey()): DashboardDto {
  const settings = getSettings(db);
  const nowMs = Date.now();
  const weekDays = workDayKeys(date);
  const wkStart = dayStartUtc(weekStartKey(date)).toISOString();
  const wkEnd = dayEndUtc(addDaysKey(weekStartKey(date), 6)).toISOString();

  const weekOcc = loadOccurrences(db, wkStart, wkEnd);
  const timeline = weekOcc.filter((o) => localDateKey(o.start) === date);
  const open = listTasks(db, { open: true });
  const all = listTasks(db);

  const priorities = [...open].sort((a, b) => taskScore(b, nowMs) - taskScore(a, nowMs)).slice(0, 3);

  // Deadline radar: next 7 days + anything overdue
  const horizon = nowMs + 7 * 24 * HOUR;
  const radar: RadarItem[] = open
    .filter((t) => t.dueAt && Date.parse(t.dueAt) <= horizon)
    .map((t) => ({
      id: `task-${t.id}`,
      kind: "task" as const,
      title: t.title,
      subtitle: t.courseCode ?? t.project ?? "",
      dueAt: t.dueAt!,
      level: relativeDue(t.dueAt!, new Date(nowMs)).level,
      taskId: t.id,
    }));
  const taskKeys = new Set(open.map((t) => `${t.title}|${t.dueAt}`));
  for (const c of listCourses(db)) {
    for (const a of c.assessments) {
      if (a.done || Date.parse(a.dueAt) > horizon || taskKeys.has(`${a.title}|${a.dueAt}`)) continue;
      radar.push({
        id: `assessment-${a.id}`,
        kind: "assessment",
        title: a.title,
        subtitle: `${c.code} · ${a.weight}%`,
        dueAt: a.dueAt,
        level: relativeDue(a.dueAt, new Date(nowMs)).level,
      });
    }
  }
  radar.sort((a, b) => a.dueAt.localeCompare(b.dueAt));

  // Workload
  const todayCap = dayCapacity(settings, date, weekOcc);
  const todayAvail = (todayCap.uni + todayCap.work) / 60;
  const planned = timeline
    .filter((o) => !isFixed(o.type) && o.type !== "break")
    .reduce((n, o) => n + (Date.parse(o.end) - Date.parse(o.start)) / HOUR, 0);
  const weekAvail = weekDays.reduce((n, d) => {
    const c = dayCapacity(settings, d, weekOcc);
    return n + (c.uni + c.work) / 60;
  }, 0);
  const weekRequired = open
    .filter((t) => t.dueAt && t.dueAt < wkEnd)
    .reduce((n, t) => n + Math.max(0, t.estimatedHours - t.focusedHours), 0);

  // Stats
  const doneThisWeek = all.filter((t) => t.completedAt && t.completedAt >= wkStart && t.completedAt < wkEnd).length;
  const hoursFocused = weekOcc
    .filter((o) => (o.type === "assignment_work" || o.type === "internship_task") && Date.parse(o.end) <= nowMs)
    .reduce((n, o) => n + (Date.parse(o.end) - Date.parse(o.start)) / HOUR, 0);

  let streak = 0;
  for (let i = 0; i < 90; i++) {
    const day = addDaysKey(date, -i);
    const due = all.filter((t) => t.dueAt && localDateKey(t.dueAt) === day);
    const allDone = due.every((t) => t.status === "done");
    const completed = all.some((t) => t.completedAt && localDateKey(t.completedAt) === day);
    const satisfied = allDone && (completed || due.length > 0);
    if (satisfied) streak++;
    else if (i === 0) continue;
    else break;
  }

  return {
    date,
    userName: settings.userName,
    now: new Date(nowMs).toISOString(),
    timeline,
    priorities,
    radar,
    workload: {
      todayPlannedHours: Math.round(planned * 10) / 10,
      todayAvailableHours: Math.round(todayAvail * 10) / 10,
      weekRequiredHours: Math.round(weekRequired * 10) / 10,
      weekAvailableHours: Math.round(weekAvail * 10) / 10,
      todayPct: todayAvail > 0 ? Math.round((planned / todayAvail) * 100) : 0,
      weekPct: weekAvail > 0 ? Math.round((weekRequired / weekAvail) * 100) : 0,
    },
    stats: { tasksDoneThisWeek: doneThisWeek, streak, hoursFocused: Math.round(hoursFocused * 10) / 10 },
    conflicts: findConflicts(timeline.filter((o) => isFixed(o.type) && o.type !== "internship_shift").map((o) => ({ id: o.occurrenceId, ...iv(o) }))),
  };
}
