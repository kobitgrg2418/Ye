import type { TaskDto } from "../types";
import { JSON_ONLY } from "./shared";
import { formatLocal } from "../time";

export const breakdownSystem = `You break a big assignment or ticket into 4 to 8 concrete subtasks, in the order they should be done. ${JSON_ONLY}
- Each subtask title is an action starting with a verb, under 12 words.
- estimatedHours per subtask is realistic (0.5 to 6). The total should be close to the task's estimate.`;

export const breakdownUser = (t: TaskDto) =>
  `Task: ${t.title}\nType: ${t.type}\nCourse/project: ${t.courseName ?? t.project ?? "n/a"}\nDue: ${
    t.dueAt ? formatLocal(t.dueAt, "yyyy-MM-dd HH:mm") : "none"
  }\nEstimated total: ${t.estimatedHours}h\nDescription: ${t.description || "(none)"}`;
