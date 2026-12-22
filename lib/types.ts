import type { EventType, TaskStatus, TaskType } from "./constants";

export interface SubtaskDto {
  id: string;
  taskId: string;
  title: string;
  done: boolean;
  estimatedHours: number;
  position: number;
}

export interface TaskDto {
  id: string;
  title: string;
  description: string;
  type: TaskType;
  courseId: string | null;
  courseName: string | null;
  courseCode: string | null;
  project: string;
  startAt: string | null;
  dueAt: string | null;
  estimatedHours: number;
  focusedHours: number;
  priority: number;
  status: TaskStatus;
  tags: string[];
  completedAt: string | null;
  subtasks: SubtaskDto[];
  createdAt: string;
  updatedAt: string;
}

export interface EventDto {
  id: string;
  title: string;
  type: EventType;
  startsAt: string;
  endsAt: string;
  location: string;
  notes: string;
  courseId: string | null;
  taskId: string | null;
  recurrenceType: "none" | "daily" | "weekly";
  recurrenceDays: number[];
  recurrenceUntil: string | null;
  source: string;
  planId: string | null;
}

export type OccurrenceDto = EventDto & {
  occurrenceId: string;
  start: string;
  end: string;
  recurring: boolean;
};

export interface AssessmentDto {
  id: string;
  courseId: string;
  title: string;
  kind: string;
  weight: number;
  dueAt: string;
  score: number | null;
  done: boolean;
}

export interface SlotDto {
  eventId: string;
  weekday: number;
  start: string;
  end: string;
  kind: "class" | "lab";
  room: string;
}

export interface CourseDto {
  id: string;
  name: string;
  code: string;
  lecturer: string;
  slots: SlotDto[];
  assessments: AssessmentDto[];
}

export interface SettingsDto {
  userName: string;
  workStart: string;
  workEnd: string;
  breakMinutes: number;
  breakEveryMinutes: number;
  model: string;
  timezone: string;
  company: string;
  weeklyLearningGoal: string;
}

export interface WorkLogDto {
  id: string;
  date: string;
  summary: string;
  blockers: string;
  hours: number;
}

export interface RadarItem {
  id: string;
  kind: "task" | "assessment";
  title: string;
  subtitle: string;
  dueAt: string;
  level: "overdue" | "today" | "soon" | "later";
  taskId?: string;
}

export interface DashboardDto {
  date: string;
  userName: string;
  now: string;
  timeline: OccurrenceDto[];
  priorities: TaskDto[];
  radar: RadarItem[];
  workload: {
    todayPlannedHours: number;
    todayAvailableHours: number;
    weekRequiredHours: number;
    weekAvailableHours: number;
    todayPct: number;
    weekPct: number;
  };
  stats: { tasksDoneThisWeek: number; streak: number; hoursFocused: number };
  conflicts: [string, string][];
}

export interface PlanProposal {
  kind: "day" | "week" | "replan";
  summary: string;
  blocks: {
    id: string;
    taskId: string | null;
    title: string;
    start: string;
    end: string;
    kind: "focus" | "review" | "break";
    reason: string;
  }[];
  unscheduled: { taskId: string | null; title: string; reason: string }[];
  adjustments: string[];
  changes?: string[];
}

export interface ReviewFacts {
  weekLabel: string;
  done: string[];
  slipped: string[];
  hours: { university: number; internship: number; personal: number };
  workLogHours: number;
  blockers: string[];
  nextWeekDue: string[];
}

/** What /api/ai/parse-task returns to pre-fill the task or event form. The user confirms before saving. */
export interface Prefill {
  kind: "task" | "event";
  task?: import("./validators/task").TaskInput;
  event?: import("./validators/event").EventInput;
}

export interface Health {
  status: "online" | "offline" | "model_missing";
  model: string;
  installed: string[];
  message: string;
  fix?: string;
}

export type ImportKind = "tasks" | "events" | "courses" | "assessments" | "worklogs";

export interface ImportResult {
  kind: ImportKind;
  dryRun: boolean;
  imported: boolean;
  blocked: boolean;
  total: number;
  valid: number;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  errorCount: number;
  errors: { row: number; field: string; message: string }[];
  skippedRows: { row: number; reason: string; label: string }[];
  preview: string[];
}
