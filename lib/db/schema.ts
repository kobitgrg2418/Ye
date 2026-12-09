import { sqliteTable, text, integer, real, index } from "drizzle-orm/sqlite-core";

const now = () => new Date().toISOString();
const pk = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const created = () =>
  text("created_at")
    .notNull()
    .$defaultFn(now);
const updated = () =>
  text("updated_at")
    .notNull()
    .$defaultFn(now)
    .$onUpdateFn(now);

/** All datetimes are stored as UTC ISO strings. */

export const courses = sqliteTable("courses", {
  id: pk(),
  name: text("name").notNull(),
  code: text("code").notNull().default(""),
  lecturer: text("lecturer").notNull().default(""),
  createdAt: created(),
  updatedAt: updated(),
});

export const assessments = sqliteTable(
  "assessments",
  {
    id: pk(),
    courseId: text("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    kind: text("kind").notNull().default("assignment"),
    weight: real("weight").notNull().default(0),
    dueAt: text("due_at").notNull(),
    score: real("score"),
    done: integer("done", { mode: "boolean" }).notNull().default(false),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("assessments_course_idx").on(t.courseId)],
);

export const events = sqliteTable(
  "events",
  {
    id: pk(),
    title: text("title").notNull(),
    type: text("type").notNull(),
    startsAt: text("starts_at").notNull(),
    endsAt: text("ends_at").notNull(),
    location: text("location").notNull().default(""),
    notes: text("notes").notNull().default(""),
    courseId: text("course_id").references(() => courses.id, { onDelete: "set null" }),
    taskId: text("task_id"),
    recurrenceType: text("recurrence_type").notNull().default("none"),
    recurrenceDays: text("recurrence_days", { mode: "json" }).$type<number[]>().notNull().default([]),
    recurrenceUntil: text("recurrence_until"),
    source: text("source").notNull().default("manual"),
    planId: text("plan_id"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("events_start_idx").on(t.startsAt)],
);

export const tasks = sqliteTable(
  "tasks",
  {
    id: pk(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    type: text("type").notNull().default("assignment"),
    courseId: text("course_id").references(() => courses.id, { onDelete: "set null" }),
    project: text("project").notNull().default(""),
    startAt: text("start_at"),
    dueAt: text("due_at"),
    estimatedHours: real("estimated_hours").notNull().default(1),
    focusedHours: real("focused_hours").notNull().default(0),
    priority: integer("priority").notNull().default(3),
    status: text("status").notNull().default("todo"),
    tags: text("tags", { mode: "json" }).$type<string[]>().notNull().default([]),
    completedAt: text("completed_at"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("tasks_due_idx").on(t.dueAt), index("tasks_status_idx").on(t.status)],
);

export const subtasks = sqliteTable(
  "subtasks",
  {
    id: pk(),
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    done: integer("done", { mode: "boolean" }).notNull().default(false),
    estimatedHours: real("estimated_hours").notNull().default(0),
    position: integer("position").notNull().default(0),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("subtasks_task_idx").on(t.taskId)],
);

export const workLogs = sqliteTable("work_logs", {
  id: pk(),
  /** Local calendar day, yyyy-MM-dd (one log per day). */
  date: text("date").notNull().unique(),
  summary: text("summary").notNull().default(""),
  blockers: text("blockers").notNull().default(""),
  hours: real("hours").notNull().default(0),
  createdAt: created(),
  updatedAt: updated(),
});

export const aiPlans = sqliteTable("ai_plans", {
  id: pk(),
  kind: text("kind").notNull(),
  summary: text("summary").notNull().default(""),
  payload: text("payload", { mode: "json" }).$type<unknown>().notNull(),
  createdAt: created(),
});

export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey(),
  userName: text("user_name").notNull().default("Kobit"),
  workStart: text("work_start").notNull().default("07:00"),
  workEnd: text("work_end").notNull().default("22:00"),
  breakMinutes: integer("break_minutes").notNull().default(10),
  breakEveryMinutes: integer("break_every_minutes").notNull().default(90),
  model: text("model").notNull().default(""),
  timezone: text("timezone").notNull().default("Asia/Kathmandu"),
  company: text("company").notNull().default(""),
  weeklyLearningGoal: text("weekly_learning_goal").notNull().default(""),
  createdAt: created(),
  updatedAt: updated(),
});

export type CourseRow = typeof courses.$inferSelect;
export type AssessmentRow = typeof assessments.$inferSelect;
export type EventDbRow = typeof events.$inferSelect;
export type TaskDbRow = typeof tasks.$inferSelect;
export type SubtaskRow = typeof subtasks.$inferSelect;
export type WorkLogRow = typeof workLogs.$inferSelect;
export type SettingsRow = typeof settings.$inferSelect;
