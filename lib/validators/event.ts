import { z } from "zod";
import { EVENT_TYPES, RECURRENCE_TYPES } from "../constants";
import { isoDate } from "./common";

export const recurrenceSchema = z.object({
  type: z.enum(RECURRENCE_TYPES),
  /** 0 = Sunday ... 6 = Saturday. Only used when type is "weekly". */
  days: z.array(z.number().int().min(0).max(6)),
  until: isoDate.nullable(),
});

export const eventSchema = z
  .object({
    title: z.string().trim().min(1, "Give the event a title").max(120, "Keep the title under 120 characters"),
    type: z.enum(EVENT_TYPES, { error: "Choose an event type" }),
    startsAt: isoDate,
    endsAt: isoDate,
    location: z.string().max(120, "Keep the location short"),
    notes: z.string().max(2000, "Notes are limited to 2000 characters"),
    courseId: z.string().nullable(),
    taskId: z.string().nullable(),
    recurrence: recurrenceSchema,
  })
  .superRefine((v, ctx) => {
    const start = Date.parse(v.startsAt);
    const end = Date.parse(v.endsAt);
    if (!Number.isNaN(start) && !Number.isNaN(end) && end <= start) {
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "End time must be after the start time" });
    }
    if (v.recurrence.type === "weekly" && v.recurrence.days.length === 0) {
      ctx.addIssue({ code: "custom", path: ["recurrence", "days"], message: "Pick at least one weekday" });
    }
    if (v.recurrence.type !== "none" && v.recurrence.until) {
      if (Date.parse(v.recurrence.until) <= start) {
        ctx.addIssue({
          code: "custom",
          path: ["recurrence", "until"],
          message: "The end date must be after the first occurrence",
        });
      }
    }
  });

export type EventInput = z.infer<typeof eventSchema>;

/** Partial patch used by drag/resize on the calendar. */
export const eventMovePatch = z.object({
  startsAt: isoDate,
  endsAt: isoDate,
});
