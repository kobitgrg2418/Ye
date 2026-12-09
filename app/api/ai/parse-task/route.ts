import { getDb } from "@/lib/db/client";
import { body, ok, route } from "@/lib/api/handler";
import { chatStructured } from "@/lib/ollama";
import { parseTaskSystem, parseTaskUser } from "@/lib/prompts/parse-task";
import { getSettings, listCourses } from "@/lib/services/data";
import { prefillFromParsed } from "@/lib/services/parse";
import { aiParsedSchema, parseTaskRequest } from "@/lib/validators/ai";

export const POST = route(async (req) => {
  const { text } = await body(req, parseTaskRequest);
  const db = getDb();
  const settings = getSettings(db);
  const parsed = await chatStructured({
    system: parseTaskSystem,
    user: parseTaskUser(text, settings.timezone),
    schema: aiParsedSchema,
    model: settings.model,
    signal: req.signal,
  });
  return ok({ parsed, prefill: prefillFromParsed(parsed, listCourses(db)) });
});
