import type { PlanCtx } from "../services/ai-context";
import { formatLocal } from "../time";
import { JSON_ONLY, PLAN_RULES, planContextText } from "./shared";

export const replanSystem = `You are the planning engine of a student-and-intern routine app. The user has fallen behind. Re-plan the remaining time. ${JSON_ONLY}
${PLAN_RULES}
Re-plan rules:
- Overdue and soonest-due work comes first. Be honest about what cannot fit.
- "changes" lists 2 to 5 short sentences explaining what moved and why.
"summary" is two sentences.`;

export const replanUser = (ctx: PlanCtx, overdue: string[], missed: string[]) =>
  `${planContextText(ctx)}\n\nOVERDUE: ${overdue.length ? overdue.join("; ") : "none"}\nMISSED BLOCKS TODAY: ${
    missed.length ? missed.join("; ") : "none"
  }\nFrom now (${formatLocal(new Date(), "HH:mm")}) re-plan the days above.`;
