export const EVENT_TYPES = [
  "class",
  "lab",
  "assignment_work",
  "exam",
  "internship_shift",
  "internship_task",
  "meeting",
  "personal",
  "break",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const TASK_TYPES = [
  "assignment",
  "exam_prep",
  "lab",
  "project",
  "internship_task",
  "learning",
  "personal",
] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const TASK_STATUSES = ["todo", "in_progress", "blocked", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const ASSESSMENT_KINDS = ["assignment", "exam", "lab", "presentation", "project"] as const;
export const RECURRENCE_TYPES = ["none", "daily", "weekly"] as const;

export const EVENT_LABELS: Record<EventType, string> = {
  class: "Class",
  lab: "Lab",
  assignment_work: "Assignment work",
  exam: "Exam",
  internship_shift: "Internship shift",
  internship_task: "Internship task",
  meeting: "Meeting",
  personal: "Personal",
  break: "Break",
};

/** Muted palette: a small dot or left bar on a soft tint, never a saturated block. */
export const EVENT_COLORS: Record<EventType, string> = {
  class: "#6f8fd0",
  lab: "#8f7bc9",
  assignment_work: "#c9a23c",
  exam: "#d0614c",
  internship_shift: "#4aa38a",
  internship_task: "#58b0a6",
  meeting: "#7b8794",
  personal: "#c77fa6",
  break: "#9aa58a",
};

/** Events that cannot move. Flexible blocks (assignment_work, internship_task, break) are plannable. */
export const FIXED_EVENT_TYPES: readonly EventType[] = [
  "class",
  "lab",
  "exam",
  "internship_shift",
  "meeting",
  "personal",
];

export const TASK_LABELS: Record<TaskType, string> = {
  assignment: "Assignment",
  exam_prep: "Exam prep",
  lab: "Lab",
  project: "Project",
  internship_task: "Internship task",
  learning: "Learning",
  personal: "Personal",
};

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To do",
  in_progress: "In progress",
  blocked: "Blocked",
  done: "Done",
};

export const PRIORITY_LABELS: Record<number, string> = {
  1: "Urgent",
  2: "High",
  3: "Medium",
  4: "Low",
};

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** Which event type a planned block becomes once accepted. */
export function eventTypeForTask(taskType: TaskType | null | undefined): EventType {
  switch (taskType) {
    case "internship_task":
      return "internship_task";
    case "personal":
    case "learning":
      return "personal";
    case "exam_prep":
    case "assignment":
    case "lab":
    case "project":
      return "assignment_work";
    default:
      return "assignment_work";
  }
}

export function isWorkTaskType(t: string | null | undefined): boolean {
  return t === "internship_task";
}
