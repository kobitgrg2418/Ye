import { z } from "zod";
import { ASSESSMENT_KINDS } from "../constants";
import { hhmm, isoDate } from "./common";

export const slotSchema = z
  .object({
    weekday: z.number().int().min(0).max(6),
    start: hhmm,
    end: hhmm,
    kind: z.enum(["class", "lab"]),
    room: z.string().max(60, "Keep the room short"),
  })
  .superRefine((v, ctx) => {
    if (v.start && v.end && v.end <= v.start) {
      ctx.addIssue({ code: "custom", path: ["end"], message: "End must be after the start" });
    }
  });

export const courseSchema = z.object({
  name: z.string().trim().min(2, "Enter the module name").max(120, "Keep the name under 120 characters"),
  code: z.string().trim().max(20, "Codes are short, like CS6101"),
  lecturer: z.string().trim().max(80, "Keep the name short"),
  slots: z.array(slotSchema).max(10, "Up to 10 weekly slots"),
});
export type CourseInput = z.infer<typeof courseSchema>;

export const assessmentSchema = z.object({
  courseId: z.string().min(1, "Choose a module"),
  title: z.string().trim().min(1, "Give the assessment a title").max(120),
  kind: z.enum(ASSESSMENT_KINDS, { error: "Choose a kind" }),
  weight: z
    .number({ error: "Enter the weight as a percentage" })
    .min(0, "Weight can't be negative")
    .max(100, "Weight can't be above 100%"),
  dueAt: isoDate,
  score: z.number().min(0).max(100).nullable(),
  done: z.boolean(),
});
export type AssessmentInput = z.infer<typeof assessmentSchema>;
