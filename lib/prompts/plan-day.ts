import type { PlanCtx } from "../services/ai-context";
import { JSON_ONLY, PLAN_RULES, planContextText } from "./shared";

export const planDaySystem = `You are the planning engine of a student-and-intern routine app. Propose a realistic schedule for ONE day. ${JSON_ONLY}
${PLAN_RULES}
"summary" is two sentences explaining the shape of the day.`;

export const planDayUser = (ctx: PlanCtx) =>
  `${planContextText(ctx)}\n\nPlan ${ctx.days[0]?.date}. Only schedule inside the free windows above.`;
