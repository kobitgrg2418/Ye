import { z } from "zod";
import { EVENT_TYPES, TASK_TYPES } from "../constants";
import { dateKey, hhmm } from "./common";

/**
 * AI output schemas. They are plain (no transforms/refinements) so they convert cleanly to the JSON Schema
 * that Ollama's structured outputs expect. Times are LOCAL (date + HH:mm); code converts them to UTC.
 */
export const aiBlockSchema = z.object({
  taskId: z.string().nullable(),
  title: z.string(),
  date: dateKey,
  start: hhmm,
  end: hhmm,
  kind: z.enum(["focus", "review"]),
  reason: z.string(),
});

export const aiUnscheduledSchema = z.object({
  taskId: z.string().nullable(),
  title: z.string(),
  reason: z.string(),
});

export const aiPlanSchema = z.object({
  summary: z.string(),
  blocks: z.array(aiBlockSchema),
  unscheduled: z.array(aiUnscheduledSchema),
});
export type AiPlan = z.infer<typeof aiPlanSchema>;

export const aiReplanSchema = aiPlanSchema.extend({ changes: z.array(z.string()) });
export type AiReplan = z.infer<typeof aiReplanSchema>;

export const aiParsedSchema = z.object({
  kind: z.enum(["task", "event"]),
  title: z.string(),
  taskType: z.enum(TASK_TYPES).nullable(),
  eventType: z.enum(EVENT_TYPES).nullable(),
  date: dateKey.nullable(),
  time: hhmm.nullable(),
  endTime: hhmm.nullable(),
  estimatedHours: z.number().nullable(),
  priority: z.number().int().min(1).max(4).nullable(),
  courseCode: z.string().nullable(),
  notes: z.string(),
});
export type AiParsed = z.infer<typeof aiParsedSchema>;

export const aiBreakdownSchema = z.object({
  subtasks: z
    .array(z.object({ title: z.string(), estimatedHours: z.number() }))
    .min(4)
    .max(8),
});
export type AiBreakdown = z.infer<typeof aiBreakdownSchema>;

export const aiBriefingSchema = z.object({
  briefing: z.string(),
  priorities: z
    .array(z.object({ taskId: z.string().nullable(), title: z.string(), why: z.string() }))
    .max(3),
});
export type AiBriefing = z.infer<typeof aiBriefingSchema>;

export const aiReviewSchema = z.object({
  headline: z.string(),
  wins: z.array(z.string()).max(5),
  slipped: z.array(z.string()).max(5),
  suggestions: z.array(z.string()).min(3).max(3),
});
export type AiReview = z.infer<typeof aiReviewSchema>;

/** Request bodies */
export const planDayRequest = z.object({ date: dateKey.optional() });
export const planWeekRequest = z.object({ weekOf: dateKey.optional() });
export const parseTaskRequest = z.object({ text: z.string().trim().min(3).max(300) });
export const breakdownRequest = z.object({ taskId: z.string().min(1) });
export const replanRequest = z.object({ date: dateKey.optional() });
export const reviewRequest = z.object({ weekOf: dateKey.optional() });
export const chatRequest = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(4000) }))
    .min(1)
    .max(30),
});

/** A proposed block after deterministic validation, in UTC ISO. */
export const planBlockOut = z.object({
  id: z.string(),
  taskId: z.string().nullable(),
  title: z.string(),
  start: z.string(),
  end: z.string(),
  kind: z.enum(["focus", "review", "break"]),
  reason: z.string(),
});
export type PlanBlockOut = z.infer<typeof planBlockOut>;

export const acceptPlanRequest = z.object({
  kind: z.enum(["day", "week", "replan"]),
  summary: z.string().max(1000),
  blocks: z.array(planBlockOut).min(1).max(200),
});
