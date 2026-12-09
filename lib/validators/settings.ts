import { z } from "zod";
import { hhmm } from "./common";

function toMin(s: string): number {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
}

export const settingsSchema = z
  .object({
    userName: z.string().trim().min(1, "Enter your name").max(40),
    workStart: hhmm,
    workEnd: hhmm,
    breakMinutes: z.number({ error: "Enter minutes" }).int("Whole minutes only").min(5, "At least 5 minutes").max(30, "At most 30 minutes"),
    breakEveryMinutes: z.number({ error: "Enter minutes" }).int("Whole minutes only").min(30, "At least 30 minutes").max(180, "At most 180 minutes"),
    model: z.string().trim().min(1, "Enter an Ollama model name, e.g. llama3.1:8b").max(80),
    timezone: z.string().trim().min(1).max(60),
    company: z.string().max(80),
    weeklyLearningGoal: z.string().max(400, "Keep the goal under 400 characters"),
  })
  .superRefine((v, ctx) => {
    if (toMin(v.workEnd) <= toMin(v.workStart)) {
      ctx.addIssue({ code: "custom", path: ["workEnd"], message: "Your day must end after it starts" });
    } else if (toMin(v.workEnd) - toMin(v.workStart) < 240) {
      ctx.addIssue({ code: "custom", path: ["workEnd"], message: "Give yourself a window of at least 4 hours" });
    }
  });
export type SettingsInput = z.infer<typeof settingsSchema>;

export const learningGoalSchema = z.object({
  weeklyLearningGoal: z.string().trim().max(400, "Keep the goal under 400 characters"),
});
export type LearningGoalInput = z.infer<typeof learningGoalSchema>;
