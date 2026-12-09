import { getDb } from "@/lib/db/client";
import { body, fail, ok, route } from "@/lib/api/handler";
import { chatStructured } from "@/lib/ollama";
import { planWeekSystem, planWeekUser } from "@/lib/prompts/plan-week";
import { buildPlanCtx } from "@/lib/services/ai-context";
import { planWeekDays } from "@/lib/services/days";
import { proposalFromAi } from "@/lib/services/plan";
import { aiPlanSchema, planWeekRequest } from "@/lib/validators/ai";

export const POST = route(async (req) => {
  const { weekOf } = await body(req, planWeekRequest);
  const days = planWeekDays(weekOf);
  if (!days.length) return fail("nothing_to_plan", "That week is already over.", 422);
  const ctx = buildPlanCtx(getDb(), days);
  const ai = await chatStructured({
    system: planWeekSystem,
    user: planWeekUser(ctx),
    schema: aiPlanSchema,
    model: ctx.settings.model,
    signal: req.signal,
  });
  return ok(proposalFromAi("week", ai, ctx));
});
