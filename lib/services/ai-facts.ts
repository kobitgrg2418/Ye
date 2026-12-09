import type { DB } from "../db/client";
import { FIXED_EVENT_TYPES } from "../constants";
import type { ReviewFacts } from "../prompts/weekly-review";
import { addDaysKey, dayEndUtc, dayStartUtc, formatLocal, HOUR, localTime, todayKey, weekStartKey } from "../time";
import { getSettings, listTasks, listWorkLogs, loadOccurrences } from "./data";
import { relevantTasks } from "./ai-context";

const isFixed = (t: string) => (FIXED_EVENT_TYPES as readonly string[]).includes(t);

export function reviewFacts(db: DB, weekOf: string = todayKey()): ReviewFacts {
  const start = weekStartKey(weekOf);
  const next = addDaysKey(start, 7);
  const from = dayStartUtc(start).toISOString();
  const to = dayEndUtc(addDaysKey(start, 6)).toISOString();
  const tasks = listTasks(db);
  const occ = loadOccurrences(db, from, to);
  const hours = { university: 0, internship: 0, personal: 0 };
  for (const o of occ) {
    if (isFixed(o.type) && o.type !== "class" && o.type !== "lab" && o.type !== "exam") continue;
    if (Date.parse(o.end) > Date.now()) continue;
    const h = (Date.parse(o.end) - Date.parse(o.start)) / HOUR;
    if (["class", "lab", "exam", "assignment_work"].includes(o.type)) hours.university += h;
    else if (["internship_shift", "internship_task", "meeting"].includes(o.type)) hours.internship += h;
    else if (o.type !== "break") hours.personal += h;
  }
  const logs = listWorkLogs(db, start, addDaysKey(start, 6));
  const r = (n: number) => Math.round(n * 10) / 10;
  return {
    weekLabel: `${formatLocal(from, "d MMM")} to ${formatLocal(addDaysKey(start, 5), "d MMM")}`.replace(/ to .*/, (m) => m),
    done: tasks.filter((t) => t.completedAt && t.completedAt >= from && t.completedAt < to).map((t) => t.title),
    slipped: tasks.filter((t) => t.status !== "done" && t.dueAt && t.dueAt >= from && t.dueAt < to && Date.parse(t.dueAt) < Date.now()).map((t) => t.title),
    hours: { university: r(hours.university), internship: r(hours.internship), personal: r(hours.personal) },
    workLogHours: r(logs.reduce((n, l) => n + l.hours, 0)),
    blockers: logs.map((l) => l.blockers).filter(Boolean),
    nextWeekDue: tasks.filter((t) => t.status !== "done" && t.dueAt && t.dueAt >= dayStartUtc(next).toISOString() && t.dueAt < dayEndUtc(addDaysKey(next, 6)).toISOString()).map((t) => t.title),
  };
}

/** Compact snapshot (next 7 days) for chat and the daily briefing. Task ids are short aliases. */
export function snapshotText(db: DB): { text: string; alias: Map<string, string> } {
  const settings = getSettings(db);
  const today = todayKey();
  const occ = loadOccurrences(db, dayStartUtc(today).toISOString(), dayEndUtc(addDaysKey(today, 6)).toISOString());
  const tasks = relevantTasks(listTasks(db, { open: true }), today, 25);
  const alias = new Map<string, string>();
  const lines: string[] = [
    `Now: ${formatLocal(new Date(), "EEEE yyyy-MM-dd HH:mm")} (${settings.timezone}). Week runs Sunday to Friday. Working window ${settings.workStart}-${settings.workEnd}.`,
    "",
    "CALENDAR (next 7 days)",
  ];
  let lastDay = "";
  for (const o of occ) {
    const day = formatLocal(o.start, "EEE yyyy-MM-dd");
    if (day !== lastDay) {
      lines.push(day);
      lastDay = day;
    }
    lines.push(`  ${localTime(o.start)}-${localTime(o.end)} ${o.title} (${o.type})`);
  }
  lines.push("", "OPEN TASKS (id | title | type | due | hours left | priority 1=urgent | status)");
  tasks.forEach((t, i) => {
    alias.set(`T${i + 1}`, t.id);
    lines.push(`T${i + 1} | ${t.title} | ${t.type} | ${t.dueAt ? formatLocal(t.dueAt, "EEE yyyy-MM-dd HH:mm") : "no due date"} | ${Math.max(0, t.estimatedHours - t.focusedHours)}h | ${t.priority} | ${t.status}`);
  });
  return { text: lines.join("\n"), alias };
}
