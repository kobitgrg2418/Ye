import { describe, expect, it } from "vitest";
import { aiBreakdownSchema, aiPlanSchema, aiReviewSchema } from "@/lib/validators/ai";
import { assessmentSchema, courseSchema } from "@/lib/validators/course";
import { eventSchema, type EventInput } from "@/lib/validators/event";
import { quickAddSchema } from "@/lib/validators/quick-add";
import { learningGoalSchema, settingsSchema } from "@/lib/validators/settings";
import { taskSchema, type TaskInput } from "@/lib/validators/task";
import { workLogSchema } from "@/lib/validators/worklog";

const messages = (r: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  r.success ? [] : r.error!.issues.map((i) => `${i.path.join(".")}: ${i.message}`);

const task: TaskInput = {
  title: "Networking report",
  description: "",
  type: "assignment",
  courseId: null,
  project: "",
  startAt: "2026-12-08T00:00:00.000Z",
  dueAt: "2026-12-10T11:15:00.000Z",
  estimatedHours: 4,
  priority: 2,
  status: "todo",
  subtasks: [{ title: "Draft", done: false, estimatedHours: 1 }],
  tags: ["cs6102"],
};

const event: EventInput = {
  title: "Networking class",
  type: "class",
  startsAt: "2026-12-08T01:15:00.000Z",
  endsAt: "2026-12-08T02:45:00.000Z",
  location: "Room 110",
  notes: "",
  courseId: null,
  taskId: null,
  recurrence: { type: "none", days: [], until: null },
};

describe("taskSchema", () => {
  it("accepts a valid task", () => expect(taskSchema.safeParse(task).success).toBe(true));
  it("requires a title", () => expect(messages(taskSchema.safeParse({ ...task, title: "  " }))).toContain("title: Give the task a title"));
  it("bounds estimated hours between 0.25 and 40", () => {
    expect(taskSchema.safeParse({ ...task, estimatedHours: 0.1 }).success).toBe(false);
    expect(taskSchema.safeParse({ ...task, estimatedHours: 0.25 }).success).toBe(true);
    expect(taskSchema.safeParse({ ...task, estimatedHours: 40 }).success).toBe(true);
    expect(taskSchema.safeParse({ ...task, estimatedHours: 41 }).success).toBe(false);
    expect(taskSchema.safeParse({ ...task, estimatedHours: Number.NaN }).success).toBe(false);
  });
  it("rejects a due date before the start date", () => {
    const r = taskSchema.safeParse({ ...task, dueAt: "2026-12-01T00:00:00.000Z" });
    expect(messages(r)).toContain("dueAt: The due date can't be before the start date");
  });
  it("allows no dates at all", () => expect(taskSchema.safeParse({ ...task, startAt: null, dueAt: null }).success).toBe(true));
  it("validates subtasks and priority range", () => {
    expect(messages(taskSchema.safeParse({ ...task, subtasks: [{ title: "", done: false, estimatedHours: 1 }] }))[0]).toMatch(/^subtasks\.0\.title/);
    expect(taskSchema.safeParse({ ...task, priority: 5 }).success).toBe(false);
    expect(taskSchema.safeParse({ ...task, priority: 1.5 }).success).toBe(false);
  });
  it("rejects unknown statuses", () => expect(taskSchema.safeParse({ ...task, status: "later" }).success).toBe(false));
});

describe("eventSchema", () => {
  it("accepts a valid event", () => expect(eventSchema.safeParse(event).success).toBe(true));
  it("requires the end to be after the start", () => {
    expect(messages(eventSchema.safeParse({ ...event, endsAt: event.startsAt }))).toContain("endsAt: End time must be after the start time");
    expect(messages(eventSchema.safeParse({ ...event, endsAt: "2026-12-08T00:00:00.000Z" }))).toContain("endsAt: End time must be after the start time");
  });
  it("needs a weekday for weekly repeats", () => {
    const r = eventSchema.safeParse({ ...event, recurrence: { type: "weekly", days: [], until: null } });
    expect(messages(r)).toContain("recurrence.days: Pick at least one weekday");
    expect(eventSchema.safeParse({ ...event, recurrence: { type: "weekly", days: [0, 3], until: null } }).success).toBe(true);
  });
  it("needs the repeat end after the first occurrence", () => {
    const r = eventSchema.safeParse({ ...event, recurrence: { type: "daily", days: [], until: "2026-12-01T00:00:00.000Z" } });
    expect(messages(r)).toContain("recurrence.until: The end date must be after the first occurrence");
  });
  it("rejects malformed dates and weekdays", () => {
    expect(eventSchema.safeParse({ ...event, startsAt: "tomorrow" }).success).toBe(false);
    expect(eventSchema.safeParse({ ...event, recurrence: { type: "weekly", days: [7], until: null } }).success).toBe(false);
  });
});

describe("course and assessment schemas", () => {
  const course = { name: "Networking", code: "CS6102", lecturer: "Ms. Gurung", slots: [{ weekday: 1, start: "07:00", end: "08:30", kind: "class" as const, room: "110" }] };
  it("accepts a valid module", () => expect(courseSchema.safeParse(course).success).toBe(true));
  it("rejects a slot that ends before it starts", () => {
    const r = courseSchema.safeParse({ ...course, slots: [{ ...course.slots[0], end: "06:00" }] });
    expect(messages(r)).toContain("slots.0.end: End must be after the start");
  });
  it("rejects bad time formats", () => expect(courseSchema.safeParse({ ...course, slots: [{ ...course.slots[0], start: "7am" }] }).success).toBe(false));
  it("needs a real module name", () => expect(courseSchema.safeParse({ ...course, name: "A" }).success).toBe(false));

  const a = { courseId: "c1", title: "CW1", kind: "assignment" as const, weight: 40, dueAt: "2026-12-20T11:15:00.000Z", score: null, done: false };
  it("bounds assessment weight 0 to 100", () => {
    expect(assessmentSchema.safeParse(a).success).toBe(true);
    expect(assessmentSchema.safeParse({ ...a, weight: 101 }).success).toBe(false);
    expect(assessmentSchema.safeParse({ ...a, weight: -1 }).success).toBe(false);
  });
  it("needs a module", () => expect(assessmentSchema.safeParse({ ...a, courseId: "" }).success).toBe(false));
});

describe("workLogSchema", () => {
  const log = { date: "2026-12-07", summary: "Fixed the bug", blockers: "", hours: 6.5 };
  it("accepts a valid log", () => expect(workLogSchema.safeParse(log).success).toBe(true));
  it("rejects malformed dates, empty summaries and absurd hours", () => {
    expect(workLogSchema.safeParse({ ...log, date: "07/12/2026" }).success).toBe(false);
    expect(workLogSchema.safeParse({ ...log, summary: "" }).success).toBe(false);
    expect(workLogSchema.safeParse({ ...log, hours: 20 }).success).toBe(false);
  });
});

describe("settingsSchema", () => {
  const s = { userName: "Kobit", workStart: "07:00", workEnd: "22:00", breakMinutes: 10, breakEveryMinutes: 90, model: "llama3.1:8b", timezone: "Asia/Kathmandu", company: "", weeklyLearningGoal: "" };
  it("accepts defaults", () => expect(settingsSchema.safeParse(s).success).toBe(true));
  it("requires the day to end after it starts", () => expect(messages(settingsSchema.safeParse({ ...s, workEnd: "06:00" }))).toContain("workEnd: Your day must end after it starts"));
  it("requires a window of at least 4 hours", () => {
    expect(messages(settingsSchema.safeParse({ ...s, workStart: "09:00", workEnd: "12:30" }))).toContain("workEnd: Give yourself a window of at least 4 hours");
    expect(settingsSchema.safeParse({ ...s, workStart: "09:00", workEnd: "13:00" }).success).toBe(true);
  });
  it("bounds break settings and requires a model", () => {
    expect(settingsSchema.safeParse({ ...s, breakMinutes: 2 }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...s, breakEveryMinutes: 300 }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...s, model: " " }).success).toBe(false);
  });
  it("validates the learning goal", () => {
    expect(learningGoalSchema.safeParse({ weeklyLearningGoal: "x".repeat(401) }).success).toBe(false);
    expect(learningGoalSchema.safeParse({ weeklyLearningGoal: "Learn generics" }).success).toBe(true);
  });
});

describe("quickAddSchema", () => {
  it("needs a few words", () => {
    expect(quickAddSchema.safeParse({ text: "hi" }).success).toBe(false);
    expect(quickAddSchema.safeParse({ text: "submit report Friday 5pm" }).success).toBe(true);
    expect(quickAddSchema.safeParse({ text: "x".repeat(301) }).success).toBe(false);
  });
});

describe("AI output schemas", () => {
  const block = { taskId: "T1", title: "Report", date: "2026-12-08", start: "18:00", end: "19:30", kind: "focus" as const, reason: "Due soon" };
  it("accepts a plan and rejects bad times", () => {
    expect(aiPlanSchema.safeParse({ summary: "s", blocks: [block], unscheduled: [] }).success).toBe(true);
    expect(aiPlanSchema.safeParse({ summary: "s", blocks: [{ ...block, start: "6pm" }], unscheduled: [] }).success).toBe(false);
    expect(aiPlanSchema.safeParse({ summary: "s", blocks: [{ ...block, kind: "break" }], unscheduled: [] }).success).toBe(false);
  });
  it("requires 4 to 8 breakdown subtasks", () => {
    const st = (n: number) => ({ subtasks: Array.from({ length: n }, (_, i) => ({ title: `Step ${i}`, estimatedHours: 1 })) });
    expect(aiBreakdownSchema.safeParse(st(3)).success).toBe(false);
    expect(aiBreakdownSchema.safeParse(st(4)).success).toBe(true);
    expect(aiBreakdownSchema.safeParse(st(8)).success).toBe(true);
    expect(aiBreakdownSchema.safeParse(st(9)).success).toBe(false);
  });
  it("requires exactly 3 review suggestions", () => {
    const r = { headline: "h", wins: [], slipped: [] };
    expect(aiReviewSchema.safeParse({ ...r, suggestions: ["a", "b"] }).success).toBe(false);
    expect(aiReviewSchema.safeParse({ ...r, suggestions: ["a", "b", "c"] }).success).toBe(true);
  });
});
