import { count } from "drizzle-orm";
import type { DB } from "./client";
import { assessments, courses, events, settings, subtasks, tasks, workLogs } from "./schema";
import { addDaysKey, endOfDayUtc, todayKey, weekdayOfKey, zonedToUtc } from "../time";

type Slot = { weekday: number; start: string; end: string; kind: "class" | "lab"; room: string };

const COURSES: {
  name: string;
  code: string;
  lecturer: string;
  slots: Slot[];
  assessments: { title: string; kind: string; weight: number; inDays: number; hour: string }[];
}[] = [
  {
    name: "Advanced Web Development",
    code: "CS6101",
    lecturer: "Mr. Sharma",
    slots: [
      { weekday: 0, start: "07:00", end: "08:30", kind: "class", room: "Room 204" },
      { weekday: 3, start: "17:30", end: "19:30", kind: "lab", room: "Lab 2" },
    ],
    assessments: [
      { title: "Coursework 1: REST API", kind: "assignment", weight: 40, inDays: 5, hour: "17:00" },
      { title: "Final exam", kind: "exam", weight: 60, inDays: 26, hour: "10:00" },
    ],
  },
  {
    name: "Networking and Security",
    code: "CS6102",
    lecturer: "Ms. Gurung",
    slots: [
      { weekday: 1, start: "07:00", end: "08:30", kind: "class", room: "Room 110" },
      { weekday: 4, start: "07:00", end: "08:30", kind: "class", room: "Room 110" },
    ],
    assessments: [
      { title: "Network design report", kind: "assignment", weight: 30, inDays: 3, hour: "17:00" },
      { title: "Security exam", kind: "exam", weight: 70, inDays: 21, hour: "10:00" },
    ],
  },
  {
    name: "Data Analytics",
    code: "CS6103",
    lecturer: "Dr. Thapa",
    slots: [
      { weekday: 2, start: "07:00", end: "08:30", kind: "class", room: "Room 301" },
      { weekday: 5, start: "17:30", end: "19:30", kind: "lab", room: "Lab 1" },
    ],
    assessments: [
      { title: "Power BI dashboard", kind: "assignment", weight: 50, inDays: 9, hour: "17:00" },
      { title: "Viva presentation", kind: "presentation", weight: 50, inDays: 17, hour: "13:00" },
    ],
  },
  {
    name: "Mobile App Development",
    code: "CS6104",
    lecturer: "Mr. Rai",
    slots: [
      { weekday: 3, start: "07:00", end: "08:30", kind: "class", room: "Room 207" },
      { weekday: 0, start: "17:30", end: "19:30", kind: "lab", room: "Lab 3" },
    ],
    assessments: [
      { title: "Flutter app prototype", kind: "assignment", weight: 60, inDays: 12, hour: "17:00" },
      { title: "Written exam", kind: "exam", weight: 40, inDays: 28, hour: "10:00" },
    ],
  },
];

const TICKETS: { title: string; hours: number; priority: number; inDays: number; tags: string[] }[] = [
  { title: "Fix pagination bug in orders table", hours: 3, priority: 2, inDays: 2, tags: ["bug"] },
  { title: "Add unit tests for invoice service", hours: 4, priority: 3, inDays: 4, tags: ["testing"] },
  { title: "Build settings page for admin panel", hours: 6, priority: 2, inDays: 6, tags: ["feature"] },
  { title: "Review PR: auth refactor", hours: 1.5, priority: 1, inDays: 1, tags: ["review"] },
  { title: "Document deployment steps", hours: 2, priority: 4, inDays: 8, tags: ["docs"] },
];

function at(dayKey: string, hhmm: string): string {
  return zonedToUtc(dayKey, hhmm).toISOString();
}

/** Insert default settings, and (into an empty database) realistic demo data. Idempotent. */
export function seedDatabase(db: DB, opts: { force?: boolean } = {}): void {
  const [{ n: settingsCount }] = db.select({ n: count() }).from(settings).all();
  if (settingsCount === 0) {
    db.insert(settings)
      .values({
        id: 1,
        model: process.env.OPENAI_MODEL ?? process.env.OLLAMA_MODEL ?? "llama3.1:8b",
        timezone: process.env.APP_TIMEZONE ?? "Asia/Kathmandu",
        company: "Himalayan Tech Pvt. Ltd.",
        weeklyLearningGoal: "Finish the TypeScript generics chapter and build one small Next.js feature end to end.",
      })
      .run();
  }
  const [{ n: courseCount }] = db.select({ n: count() }).from(courses).all();
  if (courseCount > 0 && !opts.force) return;

  const today = todayKey();
  // Anchor recurring series on the Sunday that starts this week, so the whole week has events.
  const weekSunday = addDaysKey(today, -weekdayOfKey(today));

  for (const c of COURSES) {
    const [course] = db
      .insert(courses)
      .values({ name: c.name, code: c.code, lecturer: c.lecturer })
      .returning()
      .all();
    for (const s of c.slots) {
      const day = addDaysKey(weekSunday, s.weekday);
      db.insert(events)
        .values({
          title: `${c.code} ${s.kind === "lab" ? "Lab" : "Class"}`,
          type: s.kind,
          startsAt: at(day, s.start),
          endsAt: at(day, s.end),
          location: s.room,
          courseId: course.id,
          recurrenceType: "weekly",
          recurrenceDays: [s.weekday],
          recurrenceUntil: endOfDayUtc(addDaysKey(today, 120)).toISOString(),
        })
        .run();
    }
    for (const a of c.assessments) {
      db.insert(assessments)
        .values({
          courseId: course.id,
          title: a.title,
          kind: a.kind,
          weight: a.weight,
          dueAt: at(addDaysKey(today, a.inDays), a.hour),
        })
        .run();
    }
    const first = c.assessments[0];
    const [task] = db
      .insert(tasks)
      .values({
        title: first.title,
        description: `${c.name}: ${first.title}`,
        type: first.kind === "exam" ? "exam_prep" : "assignment",
        courseId: course.id,
        dueAt: at(addDaysKey(today, first.inDays), first.hour),
        estimatedHours: 8,
        priority: first.inDays <= 5 ? 1 : 2,
        status: first.inDays <= 3 ? "in_progress" : "todo",
        tags: [c.code.toLowerCase()],
      })
      .returning()
      .all();
    db.insert(subtasks)
      .values([
        { taskId: task.id, title: "Read the brief and marking criteria", estimatedHours: 0.5, position: 0, done: true },
        { taskId: task.id, title: "Draft the main deliverable", estimatedHours: 4, position: 1 },
        { taskId: task.id, title: "Review, test and polish", estimatedHours: 2, position: 2 },
        { taskId: task.id, title: "Submit before the deadline", estimatedHours: 0.5, position: 3 },
      ])
      .run();
  }

  // Internship: shift Sunday..Friday 10:00-17:00 + daily standup
  db.insert(events)
    .values([
      {
        title: "Internship shift",
        type: "internship_shift",
        startsAt: at(weekSunday, "10:00"),
        endsAt: at(weekSunday, "17:00"),
        location: "Office, Pokhara",
        recurrenceType: "weekly",
        recurrenceDays: [0, 1, 2, 3, 4, 5],
        recurrenceUntil: endOfDayUtc(addDaysKey(today, 120)).toISOString(),
      },
      {
        title: "Team standup",
        type: "meeting",
        startsAt: at(weekSunday, "10:15"),
        endsAt: at(weekSunday, "10:30"),
        location: "Office",
        recurrenceType: "weekly",
        recurrenceDays: [0, 1, 2, 3, 4, 5],
        recurrenceUntil: endOfDayUtc(addDaysKey(today, 120)).toISOString(),
      },
    ])
    .run();

  for (const t of TICKETS) {
    db.insert(tasks)
      .values({
        title: t.title,
        type: "internship_task",
        project: "Admin portal",
        dueAt: at(addDaysKey(today, t.inDays), "16:30"),
        estimatedHours: t.hours,
        priority: t.priority,
        status: t.inDays <= 2 ? "in_progress" : "todo",
        tags: t.tags,
      })
      .run();
  }

  // Personal
  db.insert(tasks)
    .values([
      { title: "Gym: upper body", type: "personal", estimatedHours: 1.5, priority: 4, tags: ["health"], dueAt: at(addDaysKey(today, 1), "20:00") },
      { title: "Paint watercolor study", type: "personal", estimatedHours: 2, priority: 4, tags: ["art"], dueAt: at(addDaysKey(today, 6), "21:00") },
      { title: "Learn Django models chapter", type: "learning", estimatedHours: 3, priority: 3, tags: ["django"], dueAt: at(addDaysKey(today, 5), "21:00") },
    ])
    .run();

  db.insert(workLogs)
    .values({
      date: addDaysKey(today, -1),
      summary: "Reproduced the pagination bug and wrote a failing test.",
      blockers: "Waiting on staging database access.",
      hours: 6.5,
    })
    .onConflictDoNothing()
    .run();
}
