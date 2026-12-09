import { getDb } from "@/lib/db/client";
import { ok, route } from "@/lib/api/handler";
import { chatStructured } from "@/lib/ollama";
import { briefingSystem, briefingUser } from "@/lib/prompts/briefing";
import { snapshotText } from "@/lib/services/ai-facts";
import { getSettings } from "@/lib/services/data";
import { aiBriefingSchema } from "@/lib/validators/ai";

const cache = new Map<string, { briefing: string; priorities: { taskId: string | null; title: string; why: string }[] }>();

export const GET = route(async (req) => {
  const db = getDb();
  const settings = getSettings(db);
  const { text, alias } = snapshotText(db);
  const key = `${new Date().toISOString().slice(0, 13)}|${text.length}|${text.slice(-200)}`;
  const refresh = new URL(req.url).searchParams.get("refresh") === "1";
  const hit = cache.get(key);
  if (hit && !refresh) return ok({ ...hit, cached: true });

  const out = await chatStructured({
    system: briefingSystem,
    user: briefingUser(text),
    schema: aiBriefingSchema,
    model: settings.model,
    signal: req.signal,
  });
  const result = {
    briefing: out.briefing,
    priorities: out.priorities.map((p) => ({ ...p, taskId: p.taskId ? (alias.get(p.taskId) ?? null) : null })),
  };
  cache.set(key, result);
  return ok({ ...result, cached: false });
});
