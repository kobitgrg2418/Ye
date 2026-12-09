import type { PlanCtx } from "../services/ai-context";
import { formatLocal, localTime } from "../time";

export const JSON_ONLY = "Reply with a single JSON object that matches the given schema. No text outside the JSON.";

export function hm(ms: number): string {
  return localTime(ms);
}

export function intervalsText(list: { start: number; end: number }[]): string {
  return list.length ? list.map((i) => `${hm(i.start)}-${hm(i.end)}`).join(", ") : "none";
}

/** Compact context for the planning prompts: only the days and tasks that matter. */
export function planContextText(ctx: PlanCtx): string {
  const now = new Date();
  const lines: string[] = [
    `Now: ${formatLocal(now, "EEE yyyy-MM-dd HH:mm")} (${ctx.settings.timezone}). Week runs Sunday to Friday; Saturday is the day off.`,
    `Working window: ${ctx.settings.workStart}-${ctx.settings.workEnd}. Break: ${ctx.settings.breakMinutes} min after every ${ctx.settings.breakEveryMinutes} min of focus.`,
    "",
    "DAYS",
  ];
  for (const d of ctx.days) {
    lines.push(`${d.date} ${d.weekday}`);
    lines.push(`  fixed: ${d.fixed.length ? d.fixed.map((f) => `${hm(f.start)}-${hm(f.end)} ${f.title}`).join("; ") : "none"}`);
    lines.push(`  free for study/personal tasks: ${intervalsText(d.free)}`);
    lines.push(`  free inside internship shift (internship tasks only): ${intervalsText(d.shiftFree)}`);
  }
  lines.push("", "TASKS (id | title | type | due | hours left | priority 1=urgent | status)");
  for (const t of ctx.tasks) {
    const left = Math.max(0, t.estimatedHours - t.focusedHours);
    lines.push(
      `${ctx.rev.get(t.id)} | ${t.title} | ${t.type} | ${t.dueAt ? formatLocal(t.dueAt, "yyyy-MM-dd HH:mm") : "no due date"} | ${left}h | ${t.priority} | ${t.status}`,
    );
  }
  return lines.join("\n");
}

export const PLAN_RULES = `Rules:
- Use ONLY the free windows listed. Never overlap fixed events. Stay inside the working window.
- Internship tasks go in the "free inside internship shift" windows; everything else goes in the other free windows.
- Order by deadline proximity, then priority, then hours. Do not schedule more hours for a task than it has left.
- Use the task ids exactly as written (T1, T2...). Times are local 24-hour HH:mm; dates are yyyy-MM-dd.
- Focus blocks should be 45 to 90 minutes. Leave short gaps for breaks; do not output break blocks.
- If something does not fit, put it in "unscheduled" with a short reason.
- "reason" is one short sentence.`;
