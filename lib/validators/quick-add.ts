import { z } from "zod";

export const quickAddSchema = z.object({
  text: z
    .string()
    .trim()
    .min(3, "Say a little more, like “submit report Friday 5pm, 4 hours”")
    .max(300, "Keep it under 300 characters"),
});
export type QuickAddInput = z.infer<typeof quickAddSchema>;
