import { z } from "zod";
import { TASK_STATUSES, TASK_TYPES } from "../constants";
import { isoDate } from "./common";

export const subtaskSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(1, "Describe the subtask").max(160, "Keep it under 160 characters"),
  done: z.boolean(),
  estimatedHours: z
    .number({ error: "Enter hours, like 0.5" })
    .min(0, "Hours can't be negative")
    .max(40, "That's more than 40 hours"),
});

export const taskSchema = z
  .object({
    title: z.string().trim().min(1, "Give the task a title").max(160, "Keep the title under 160 characters"),
    description: z.string().max(4000, "Description is limited to 4000 characters"),
    type: z.enum(TASK_TYPES, { error: "Choose a task type" }),
    courseId: z.string().nullable(),
    project: z.string().max(80, "Keep the project name short"),
    startAt: isoDate.nullable(),
    dueAt: isoDate.nullable(),
    estimatedHours: z
      .number({ error: "Enter the estimated hours" })
      .min(0.25, "Estimate at least 15 minutes (0.25 h)")
      .max(40, "Estimates are capped at 40 hours. Break it down instead"),
    priority: z.number().int().min(1, "Priority is 1 to 4").max(4, "Priority is 1 to 4"),
    status: z.enum(TASK_STATUSES, { error: "Choose a status" }),
    subtasks: z.array(subtaskSchema).max(20, "Up to 20 subtasks"),
    tags: z.array(z.string().trim().min(1).max(24)).max(8, "Up to 8 tags"),
  })
  .superRefine((v, ctx) => {
    if (v.startAt && v.dueAt && Date.parse(v.dueAt) < Date.parse(v.startAt)) {
      ctx.addIssue({
        code: "custom",
        path: ["dueAt"],
        message: "The due date can't be before the start date",
      });
    }
  });

export type TaskInput = z.infer<typeof taskSchema>;
export type SubtaskInput = z.infer<typeof subtaskSchema>;

/** Light patch for toggling status, subtasks or moving between kanban columns. */
export const taskPatchSchema = z.object({
  status: z.enum(TASK_STATUSES).optional(),
  focusedHours: z.number().min(0).max(1000).optional(),
});
