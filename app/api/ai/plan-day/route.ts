import { getDb } from "@/lib/db/client";
import { body, ok, route } from "@/lib/api/handler";
import { chatStructured } from "@/lib/ollama";
import { planDaySystem, planDayUser } from "@/lib/prompts/plan-day";
import { buildPlanCtx } from "@/lib/services/ai-context";
import { proposalFromAi } from "@/lib/services/plan";
import { todayKey } from "@/lib/time";
import { aiPlanSchema, planDayRequest } from "@/lib/validators/ai";

export const POST = route(async (req) => {
  const { date } = await body(req, planDayRequest);
  const db = getDb();
  const ctx = buildPlanCtx(db, [date ?? todayKey()]);
  const ai = await chatStructured({
    system: planDaySystem,
    user: planDayUser(ctx),
    schema: aiPlanSchema,
    model: ctx.settings.model,
    signal: req.signal,
  });
  return ok(proposalFromAi("day", ai, ctx));
});
