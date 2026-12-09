import { getDb } from "@/lib/db/client";
import { body, ok, route } from "@/lib/api/handler";
import { chatStructured } from "@/lib/ollama";
import { weeklyReviewSystem, weeklyReviewUser } from "@/lib/prompts/weekly-review";
import { reviewFacts } from "@/lib/services/ai-facts";
import { getSettings } from "@/lib/services/data";
import { aiReviewSchema, reviewRequest } from "@/lib/validators/ai";

export const POST = route(async (req) => {
  const { weekOf } = await body(req, reviewRequest);
  const db = getDb();
  const facts = reviewFacts(db, weekOf);
  const review = await chatStructured({
    system: weeklyReviewSystem,
    user: weeklyReviewUser(facts),
    schema: aiReviewSchema,
    model: getSettings(db).model,
    temperature: 0.3,
    signal: req.signal,
  });
  return ok({ facts, review });
});

/** Facts only (no AI), so the review page can show the numbers even when Ollama is offline. */
export const GET = route(async (req) => {
  const weekOf = new URL(req.url).searchParams.get("weekOf") ?? undefined;
  return ok({ facts: reviewFacts(getDb(), weekOf) });
});
