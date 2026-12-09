import { z } from "zod";
import { dateKey } from "./common";

export const workLogSchema = z.object({
  date: dateKey,
  summary: z.string().trim().min(3, "Write a line about what you did").max(2000, "Keep it under 2000 characters"),
  blockers: z.string().max(1000, "Keep blockers under 1000 characters"),
  hours: z
    .number({ error: "Enter the hours worked" })
    .min(0, "Hours can't be negative")
    .max(16, "That's more than 16 hours"),
});
export type WorkLogInput = z.infer<typeof workLogSchema>;
