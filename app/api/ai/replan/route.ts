import { getDb } from "@/lib/db/client";
import { body, ok, route } from "@/lib/api/handler";
import { FIXED_EVENT_TYPES } from "@/lib/constants";
import { chatStructured } from "@/lib/ollama";
import { replanSystem, replanUser } from "@/lib/prompts/replan";
import { buildPlanCtx } from "@/lib/services/ai-context";
import { listTasks, loadOccurrences } from "@/lib/services/data";
import { remainingWorkDays } from "@/lib/services/days";
import { proposalFromAi } from "@/lib/services/plan";
import { dayEndUtc, dayStartUtc, localTime, todayKey } from "@/lib/time";
import { aiReplanSchema, replanRequest } from "@/lib/validators/ai";

export const POST = route(async (req) => {
  await body(req, replanRequest);
  const db = getDb();
  const today = todayKey();
  const days = remainingWorkDays(today);
  const ctx = buildPlanCtx(db, days, { replan: true });
  const now = Date.now();
  const overdue = listTasks(db, { open: true })
    .filter((t) => t.dueAt && Date.parse(t.dueAt) < now)
    .map((t) => `${ctx.rev.get(t.id) ?? "-"} ${t.title}`);
  const missed = loadOccurrences(db, dayStartUtc(today).toISOString(), dayEndUtc(today).toISOString())
    .filter((o) => !(FIXED_EVENT_TYPES as readonly string[]).includes(o.type) && o.type !== "break" && Date.parse(o.end) < now)
    .map((o) => `${localTime(o.start)}-${localTime(o.end)} ${o.title}`);

  const ai = await chatStructured({
    system: replanSystem,
    user: replanUser(ctx, overdue, missed),
    schema: aiReplanSchema,
    model: ctx.settings.model,
    signal: req.signal,
  });
  return ok(proposalFromAi("replan", ai, ctx, ai.changes));
});
