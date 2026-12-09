import type { DashboardDto } from "./types";
import { formatLocal, relativeDue } from "./time";

export type Level = "overdue" | "today" | "soon" | "later";

export const LEVEL_COLOR: Record<Level, string> = {
  overdue: "#d0614c",
  today: "#e9922f",
  soon: "#d6b43a",
  later: "#9aa58a",
};

export const LEVEL_LABEL: Record<Level, string> = {
  overdue: "Overdue",
  today: "Today",
  soon: "Soon",
  later: "Later",
};

export function levelTone(level: Level): "low" | "watch" | "optimal" {
  return level === "overdue" ? "low" : level === "later" ? "optimal" : "watch";
}

export function greeting(hour: number): string {
  return hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

export function headlineSub(d: DashboardDto): string {
  const overdue = d.radar.filter((r) => r.level === "overdue").length;
  if (overdue > 0) return `${overdue} overdue. Let's catch up.`;
  if (d.workload.weekPct > 100) return "This week is overloaded.";
  if (d.workload.weekPct > 80) return "A full week ahead.";
  return "You're on track.";
}

/** Plain-language briefing used when the AI is offline. Built only from real data. */
export function fallbackBriefing(d: DashboardDto): string {
  const fixed = d.timeline.filter((o) => o.type !== "break").length;
  const next = d.radar.find((r) => r.level !== "later") ?? d.radar[0];
  const parts = [`You have ${fixed} scheduled ${fixed === 1 ? "item" : "items"} today and ${d.workload.todayAvailableHours} h free.`];
  if (next) parts.push(`Next deadline: ${next.title} (${relativeDue(next.dueAt).label}).`);
  if (d.workload.weekPct > 100) parts.push("The week is over capacity, so consider moving something.");
  else parts.push(`This week is at ${d.workload.weekPct}% of capacity.`);
  return parts.join(" ");
}

export function dueLabel(iso: string | null): string {
  if (!iso) return "No due date";
  const r = relativeDue(iso);
  return r.level === "overdue" ? `Overdue · ${formatLocal(iso, "EEE d MMM")}` : r.label;
}
