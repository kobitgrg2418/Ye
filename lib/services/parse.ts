import { addDaysKey, todayKey, zonedToUtc } from "../time";
import type { CourseDto } from "../types";
import type { AiParsed } from "../validators/ai";
import type { EventInput } from "../validators/event";
import type { TaskInput } from "../validators/task";

export interface Prefill {
  kind: "task" | "event";
  task?: TaskInput;
  event?: EventInput;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Deterministically map the model's parse into form defaults. The user edits and confirms before saving. */
export function prefillFromParsed(p: AiParsed, courses: Pick<CourseDto, "id" | "code">[], today = todayKey()): Prefill {
  const course = p.courseCode ? courses.find((c) => c.code.toLowerCase() === p.courseCode!.toLowerCase()) : undefined;
  if (p.kind === "event") {
    const date = p.date ?? today;
    const start = zonedToUtc(date, p.time ?? "09:00");
    const end = p.endTime && p.endTime > (p.time ?? "09:00") ? zonedToUtc(date, p.endTime) : new Date(start.getTime() + 3_600_000);
    return {
      kind: "event",
      event: {
        title: p.title,
        type: p.eventType ?? "meeting",
        startsAt: start.toISOString(),
        endsAt: end.toISOString(),
        location: "",
        notes: p.notes,
        courseId: course?.id ?? null,
        taskId: null,
        recurrence: { type: "none", days: [], until: null },
      },
    };
  }
  return {
    kind: "task",
    task: {
      title: p.title,
      description: p.notes,
      type: p.taskType ?? "assignment",
      courseId: course?.id ?? null,
      project: "",
      startAt: null,
      dueAt: p.date ? zonedToUtc(p.date, p.time ?? "23:59").toISOString() : null,
      estimatedHours: clamp(p.estimatedHours ?? 1, 0.25, 40),
      priority: p.priority ?? 3,
      status: "todo",
      subtasks: [],
      tags: [],
    },
  };
}

export { addDaysKey };
