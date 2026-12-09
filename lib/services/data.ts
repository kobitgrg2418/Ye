import { and, asc, eq, gte, inArray, lte, notInArray } from "drizzle-orm";
import type { DB } from "../db/client";
import { assessments, courses, events, settings, subtasks, tasks, workLogs } from "../db/schema";
import type { SubtaskRow, TaskDbRow } from "../db/schema";
import { expandEvents } from "../recurrence";
import { addDaysKey, endOfDayUtc, localDateKey, localTime, todayKey, weekdayOfKey, zonedToUtc } from "../time";
import type {
  AssessmentDto,
  CourseDto,
  EventDto,
  OccurrenceDto,
  SettingsDto,
  SlotDto,
  TaskDto,
  WorkLogDto,
} from "../types";
import type { AssessmentInput, CourseInput } from "../validators/course";
import type { EventInput } from "../validators/event";
import type { SettingsInput } from "../validators/settings";
import type { TaskInput } from "../validators/task";
import type { WorkLogInput } from "../validators/worklog";

export class NotFoundError extends Error {}
export class RuleError extends Error {
  constructor(
    message: string,
    public path: string,
  ) {
    super(message);
  }
}

const nowIso = () => new Date().toISOString();

/* ---------------- settings ---------------- */

export function getSettings(db: DB): SettingsDto {
  const row = db.select().from(settings).where(eq(settings.id, 1)).get();
  if (!row) {
    db.insert(settings).values({
      id: 1,
      model: process.env.OPENAI_MODEL || process.env.OLLAMA_MODEL || "llama3.1:8b",
    }).run();
    return getSettings(db);
  }
  const providerModel = process.env.OPENAI_API_KEY
    ? process.env.OPENAI_MODEL
    : null;
  return {
    userName: row.userName,
    workStart: row.workStart,
    workEnd: row.workEnd,
    breakMinutes: row.breakMinutes,
    breakEveryMinutes: row.breakEveryMinutes,
    model: providerModel || row.model || process.env.OLLAMA_MODEL || "llama3.1:8b",
    timezone: row.timezone,
    company: row.company,
    weeklyLearningGoal: row.weeklyLearningGoal,
  };
}

export function saveSettings(db: DB, input: SettingsInput): SettingsDto {
  getSettings(db);
  db.update(settings).set(input).where(eq(settings.id, 1)).run();
  return getSettings(db);
}

/* ---------------- tasks ---------------- */

function mapTask(row: TaskDbRow, subs: SubtaskRow[], course?: { name: string; code: string }): TaskDto {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    type: row.type as TaskDto["type"],
    courseId: row.courseId,
    courseName: course?.name ?? null,
    courseCode: course?.code ?? null,
    project: row.project,
    startAt: row.startAt,
    dueAt: row.dueAt,
    estimatedHours: row.estimatedHours,
    focusedHours: row.focusedHours,
    priority: row.priority,
    status: row.status as TaskDto["status"],
    tags: row.tags,
    completedAt: row.completedAt,
    subtasks: subs.map((s) => ({
      id: s.id,
      taskId: s.taskId,
      title: s.title,
      done: s.done,
      estimatedHours: s.estimatedHours,
      position: s.position,
    })),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export interface TaskFilters {
  courseId?: string;
  type?: string;
  status?: string;
  dueFrom?: string;
  dueTo?: string;
  q?: string;
  open?: boolean;
}

export function listTasks(db: DB, f: TaskFilters = {}): TaskDto[] {
  const rows = db.select().from(tasks).all();
  const courseMap = new Map(db.select().from(courses).all().map((c) => [c.id, c]));
  const ids = rows.map((r) => r.id);
  const subs = ids.length ? db.select().from(subtasks).where(inArray(subtasks.taskId, ids)).orderBy(asc(subtasks.position)).all() : [];
  const byTask = new Map<string, SubtaskRow[]>();
  for (const s of subs) byTask.set(s.taskId, [...(byTask.get(s.taskId) ?? []), s]);

  const q = f.q?.trim().toLowerCase();
  return rows
    .filter((r) => !f.courseId || r.courseId === f.courseId)
    .filter((r) => !f.type || r.type === f.type)
    .filter((r) => !f.status || r.status === f.status)
    .filter((r) => !f.open || r.status !== "done")
    .filter((r) => !f.dueFrom || (r.dueAt && r.dueAt >= f.dueFrom))
    .filter((r) => !f.dueTo || (r.dueAt && r.dueAt <= f.dueTo))
    .filter((r) => {
      if (!q) return true;
      const c = r.courseId ? courseMap.get(r.courseId) : undefined;
      return [r.title, r.description, r.project, c?.name ?? "", c?.code ?? "", ...r.tags].join(" ").toLowerCase().includes(q);
    })
    .map((r) => mapTask(r, byTask.get(r.id) ?? [], r.courseId ? courseMap.get(r.courseId) : undefined))
    .sort((a, b) => {
      if (a.dueAt && b.dueAt) return a.dueAt.localeCompare(b.dueAt) || a.priority - b.priority;
      if (a.dueAt) return -1;
      if (b.dueAt) return 1;
      return a.priority - b.priority;
    });
}

export function getTask(db: DB, id: string): TaskDto {
  const row = db.select().from(tasks).where(eq(tasks.id, id)).get();
  if (!row) throw new NotFoundError("Task not found");
  const subs = db.select().from(subtasks).where(eq(subtasks.taskId, id)).orderBy(asc(subtasks.position)).all();
  const course = row.courseId ? db.select().from(courses).where(eq(courses.id, row.courseId)).get() : undefined;
  return mapTask(row, subs, course);
}

export function saveTask(db: DB, input: TaskInput, id?: string): TaskDto {
  const existing = id ? db.select().from(tasks).where(eq(tasks.id, id)).get() : undefined;
  if (id && !existing) throw new NotFoundError("Task not found");
  const values = {
    title: input.title,
    description: input.description,
    type: input.type,
    courseId: input.courseId,
    project: input.project,
    startAt: input.startAt,
    dueAt: input.dueAt,
    estimatedHours: input.estimatedHours,
    priority: input.priority,
    status: input.status,
    tags: input.tags,
    completedAt: input.status === "done" ? (existing?.completedAt ?? nowIso()) : null,
  };
  const taskId = db.transaction((tx) => {
    let tid = id;
    if (tid) tx.update(tasks).set(values).where(eq(tasks.id, tid)).run();
    else tid = tx.insert(tasks).values(values).returning({ id: tasks.id }).get().id;

    const keep = input.subtasks.flatMap((s) => (s.id ? [s.id] : []));
    if (keep.length) tx.delete(subtasks).where(and(eq(subtasks.taskId, tid), notInArray(subtasks.id, keep))).run();
    else tx.delete(subtasks).where(eq(subtasks.taskId, tid)).run();
    input.subtasks.forEach((s, position) => {
      const v = { title: s.title, done: s.done, estimatedHours: s.estimatedHours, position };
      if (s.id) tx.update(subtasks).set(v).where(eq(subtasks.id, s.id)).run();
      else tx.insert(subtasks).values({ ...v, taskId: tid }).run();
    });
    return tid;
  });
  return getTask(db, taskId);
}

export function patchTask(db: DB, id: string, patch: { status?: TaskDto["status"]; focusedHours?: number }): TaskDto {
  const row = db.select().from(tasks).where(eq(tasks.id, id)).get();
  if (!row) throw new NotFoundError("Task not found");
  const set: Partial<TaskDbRow> = {};
  if (patch.status) {
    set.status = patch.status;
    set.completedAt = patch.status === "done" ? (row.completedAt ?? nowIso()) : null;
  }
  if (patch.focusedHours !== undefined) set.focusedHours = patch.focusedHours;
  db.update(tasks).set(set).where(eq(tasks.id, id)).run();
  return getTask(db, id);
}

export function toggleSubtask(db: DB, subtaskId: string, done: boolean): void {
  db.update(subtasks).set({ done }).where(eq(subtasks.id, subtaskId)).run();
}

export function deleteTask(db: DB, id: string): void {
  db.delete(events).where(eq(events.taskId, id)).run();
  db.delete(tasks).where(eq(tasks.id, id)).run();
}

/* ---------------- events ---------------- */

function mapEvent(r: typeof events.$inferSelect): EventDto {
  return {
    id: r.id,
    title: r.title,
    type: r.type as EventDto["type"],
    startsAt: r.startsAt,
    endsAt: r.endsAt,
    location: r.location,
    notes: r.notes,
    courseId: r.courseId,
    taskId: r.taskId,
    recurrenceType: r.recurrenceType as EventDto["recurrenceType"],
    recurrenceDays: r.recurrenceDays,
    recurrenceUntil: r.recurrenceUntil,
    source: r.source,
    planId: r.planId,
  };
}

export function loadOccurrences(db: DB, fromIso: string, toIso: string): OccurrenceDto[] {
  const rows = db.select().from(events).all().map(mapEvent);
  const relevant = rows.filter((e) => {
    if (e.recurrenceType === "none") return e.startsAt < toIso && e.endsAt > fromIso;
    return e.startsAt < toIso && (!e.recurrenceUntil || e.recurrenceUntil > fromIso);
  });
  return expandEvents(relevant, fromIso, toIso) as OccurrenceDto[];
}

function eventValues(input: EventInput) {
  const weekly = input.recurrence.type === "weekly";
  return {
    title: input.title,
    type: input.type,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    location: input.location,
    notes: input.notes,
    courseId: input.courseId,
    taskId: input.taskId,
    recurrenceType: input.recurrence.type,
    recurrenceDays: weekly ? [...new Set(input.recurrence.days)].sort() : [],
    recurrenceUntil: input.recurrence.type === "none" ? null : input.recurrence.until,
  };
}

export function saveEvent(db: DB, input: EventInput, id?: string): EventDto {
  if (id) {
    const found = db.select().from(events).where(eq(events.id, id)).get();
    if (!found) throw new NotFoundError("Event not found");
    db.update(events).set(eventValues(input)).where(eq(events.id, id)).run();
    return mapEvent(db.select().from(events).where(eq(events.id, id)).get()!);
  }
  return mapEvent(db.insert(events).values(eventValues(input)).returning().get());
}

/** Drag/resize. Recurring events only change their time of day (the whole series follows). */
export function moveEvent(db: DB, id: string, startsAt: string, endsAt: string): EventDto {
  const row = db.select().from(events).where(eq(events.id, id)).get();
  if (!row) throw new NotFoundError("Event not found");
  if (row.recurrenceType === "none") {
    db.update(events).set({ startsAt, endsAt }).where(eq(events.id, id)).run();
  } else {
    const start = zonedToUtc(localDateKey(row.startsAt), localTime(startsAt));
    const end = new Date(start.getTime() + (Date.parse(endsAt) - Date.parse(startsAt)));
    db.update(events).set({ startsAt: start.toISOString(), endsAt: end.toISOString() }).where(eq(events.id, id)).run();
  }
  return mapEvent(db.select().from(events).where(eq(events.id, id)).get()!);
}

export function deleteEvent(db: DB, id: string): void {
  db.delete(events).where(eq(events.id, id)).run();
}

/* ---------------- courses & assessments ---------------- */

function mapAssessment(a: typeof assessments.$inferSelect): AssessmentDto {
  return { id: a.id, courseId: a.courseId, title: a.title, kind: a.kind, weight: a.weight, dueAt: a.dueAt, score: a.score, done: a.done };
}

export function listCourses(db: DB): CourseDto[] {
  const cs = db.select().from(courses).orderBy(asc(courses.name)).all();
  const as = db.select().from(assessments).orderBy(asc(assessments.dueAt)).all();
  const evs = db.select().from(events).where(eq(events.recurrenceType, "weekly")).all();
  return cs.map((c) => ({
    id: c.id,
    name: c.name,
    code: c.code,
    lecturer: c.lecturer,
    assessments: as.filter((a) => a.courseId === c.id).map(mapAssessment),
    slots: evs
      .filter((e) => e.courseId === c.id && (e.type === "class" || e.type === "lab"))
      .map<SlotDto>((e) => ({
        eventId: e.id,
        weekday: e.recurrenceDays[0] ?? 0,
        start: localTime(e.startsAt),
        end: localTime(e.endsAt),
        kind: e.type as "class" | "lab",
        room: e.location,
      }))
      .sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start)),
  }));
}

export function saveCourse(db: DB, input: CourseInput, id?: string): CourseDto {
  const courseId = db.transaction((tx) => {
    let cid = id;
    const values = { name: input.name, code: input.code, lecturer: input.lecturer };
    if (cid) {
      if (!tx.select().from(courses).where(eq(courses.id, cid)).get()) throw new NotFoundError("Module not found");
      tx.update(courses).set(values).where(eq(courses.id, cid)).run();
      const old = tx.select().from(events).where(eq(events.courseId, cid)).all().filter((e) => (e.type === "class" || e.type === "lab") && e.recurrenceType === "weekly");
      for (const e of old) tx.delete(events).where(eq(events.id, e.id)).run();
    } else cid = tx.insert(courses).values(values).returning({ id: courses.id }).get().id;

    const today = todayKey();
    const sunday = addDaysKey(today, -weekdayOfKey(today));
    for (const s of input.slots) {
      const day = addDaysKey(sunday, s.weekday);
      tx.insert(events)
        .values({
          title: `${input.code || input.name} ${s.kind === "lab" ? "lab" : "class"}`,
          type: s.kind,
          startsAt: zonedToUtc(day, s.start).toISOString(),
          endsAt: zonedToUtc(day, s.end).toISOString(),
          location: s.room,
          courseId: cid,
          recurrenceType: "weekly",
          recurrenceDays: [s.weekday],
          recurrenceUntil: endOfDayUtc(addDaysKey(today, 150)).toISOString(),
        })
        .run();
    }
    return cid;
  });
  return listCourses(db).find((c) => c.id === courseId)!;
}

export function deleteCourse(db: DB, id: string): void {
  db.delete(events).where(eq(events.courseId, id)).run();
  db.delete(courses).where(eq(courses.id, id)).run();
}

function assertWeights(db: DB, input: AssessmentInput, ignoreId?: string) {
  const others = db.select().from(assessments).where(eq(assessments.courseId, input.courseId)).all().filter((a) => a.id !== ignoreId);
  const total = others.reduce((n, a) => n + a.weight, 0) + input.weight;
  if (total > 100.0001) throw new RuleError(`Weights for this module would add up to ${total}%. They can't exceed 100%.`, "weight");
}

export function saveAssessment(db: DB, input: AssessmentInput, id?: string): AssessmentDto {
  assertWeights(db, input, id);
  if (id) {
    if (!db.select().from(assessments).where(eq(assessments.id, id)).get()) throw new NotFoundError("Assessment not found");
    db.update(assessments).set(input).where(eq(assessments.id, id)).run();
    return mapAssessment(db.select().from(assessments).where(eq(assessments.id, id)).get()!);
  }
  return mapAssessment(db.insert(assessments).values(input).returning().get());
}

export function deleteAssessment(db: DB, id: string): void {
  db.delete(assessments).where(eq(assessments.id, id)).run();
}

/* ---------------- work logs ---------------- */

function mapLog(r: typeof workLogs.$inferSelect): WorkLogDto {
  return { id: r.id, date: r.date, summary: r.summary, blockers: r.blockers, hours: r.hours };
}

export function listWorkLogs(db: DB, from?: string, to?: string): WorkLogDto[] {
  const conds = [];
  if (from) conds.push(gte(workLogs.date, from));
  if (to) conds.push(lte(workLogs.date, to));
  return db.select().from(workLogs).where(conds.length ? and(...conds) : undefined).all().map(mapLog).sort((a, b) => b.date.localeCompare(a.date));
}

export function upsertWorkLog(db: DB, input: WorkLogInput): WorkLogDto {
  const row = db
    .insert(workLogs)
    .values(input)
    .onConflictDoUpdate({ target: workLogs.date, set: { summary: input.summary, blockers: input.blockers, hours: input.hours } })
    .returning()
    .get();
  return mapLog(row);
}

export function deleteWorkLog(db: DB, id: string): void {
  db.delete(workLogs).where(eq(workLogs.id, id)).run();
}
