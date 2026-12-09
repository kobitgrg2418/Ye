import { getDb } from "@/lib/db/client";
import { body, ok, route } from "@/lib/api/handler";
import { chatStructured } from "@/lib/ollama";
import { breakdownSystem, breakdownUser } from "@/lib/prompts/breakdown";
import { getSettings, getTask } from "@/lib/services/data";
import { aiBreakdownSchema, breakdownRequest } from "@/lib/validators/ai";

export const POST = route(async (req) => {
  const { taskId } = await body(req, breakdownRequest);
  const db = getDb();
  const task = getTask(db, taskId);
  const result = await chatStructured({
    system: breakdownSystem,
    user: breakdownUser(task),
    schema: aiBreakdownSchema,
    model: getSettings(db).model,
    signal: req.signal,
  });
  const clamp = (n: number) => Math.min(40, Math.max(0.25, Math.round(n * 4) / 4));
  return ok({
    taskId,
    subtasks: result.subtasks.map((s) => ({ title: s.title.trim(), done: false, estimatedHours: clamp(s.estimatedHours) })),
  });
});
