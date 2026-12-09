import { eq, gt, and } from "drizzle-orm";
import type { DB } from "../db/client";
import { aiPlans, events } from "../db/schema";
import { eventTypeForTask } from "../constants";
import { repairPlan, type PlanBlock } from "../scheduler";
import { zonedToUtc } from "../time";
import type { PlanProposal } from "../types";
import type { AiPlan } from "../validators/ai";
import type { PlanCtx } from "./ai-context";

/** Turn the model's local-time blocks into a validated, UTC proposal. Nothing is saved here. */
export function proposalFromAi(
  kind: PlanProposal["kind"],
  ai: AiPlan,
  ctx: PlanCtx,
  changes?: string[],
): PlanProposal {
  const dates = new Set(ctx.days.map((d) => d.date));
  const titleOf = new Map(ctx.tasks.map((t) => [t.id, t.title]));
  const unscheduled: PlanProposal["unscheduled"] = [];

  const raw: PlanBlock[] = [];
  for (const b of ai.blocks) {
    const taskId = b.taskId ? (ctx.alias.get(b.taskId) ?? null) : null;
    if (b.taskId && !taskId) {
      unscheduled.push({ taskId: null, title: b.title, reason: "The assistant referred to a task that does not exist." });
      continue;
    }
    if (!dates.has(b.date)) {
      unscheduled.push({ taskId, title: b.title, reason: "That block was outside the days being planned." });
      continue;
    }
    raw.push({
      taskId,
      title: taskId ? (titleOf.get(taskId) ?? b.title) : b.title,
      start: zonedToUtc(b.date, b.start).getTime(),
      end: zonedToUtc(b.date, b.end).getTime(),
      kind: b.kind,
      reason: b.reason,
    });
  }

  const repaired = repairPlan(raw, {
    windowFor: ctx.windowFor,
    fixed: ctx.fixedAll,
    fixedForWork: ctx.fixedNoShift,
    workTaskIds: ctx.workTaskIds,
    knownTaskIds: ctx.knownTaskIds,
    taskBudgetMinutes: ctx.budget,
    breakMinutes: ctx.settings.breakMinutes,
    breakEveryMinutes: ctx.settings.breakEveryMinutes,
    notBefore: ctx.notBefore || undefined,
  });

  for (const u of ai.unscheduled) {
    const taskId = u.taskId ? (ctx.alias.get(u.taskId) ?? null) : null;
    unscheduled.push({ taskId, title: taskId ? (titleOf.get(taskId) ?? u.title) : u.title, reason: u.reason });
  }
  unscheduled.push(...repaired.unscheduled);

  return {
    kind,
    summary: ai.summary,
    blocks: repaired.blocks.map((b) => ({
      id: crypto.randomUUID(),
      taskId: b.taskId,
      title: b.title,
      start: new Date(b.start).toISOString(),
      end: new Date(b.end).toISOString(),
      kind: b.kind,
      reason: b.reason,
    })),
    unscheduled,
    adjustments: repaired.adjustments,
    changes,
  };
}

/** Persist accepted blocks as calendar events and keep the plan for history. */
export function acceptPlan(
  db: DB,
  input: { kind: "day" | "week" | "replan"; summary: string; blocks: PlanProposal["blocks"] },
  taskTypes: Map<string, string>,
): { planId: string; created: number } {
  return db.transaction((tx) => {
    const plan = tx
      .insert(aiPlans)
      .values({ kind: input.kind, summary: input.summary, payload: input.blocks })
      .returning({ id: aiPlans.id })
      .get();
    if (input.kind === "replan") {
      tx.delete(events)
        .where(and(eq(events.source, "ai"), gt(events.startsAt, new Date().toISOString())))
        .run();
    }
    for (const b of input.blocks) {
      const type = b.kind === "break" ? "break" : eventTypeForTask((b.taskId ? taskTypes.get(b.taskId) : undefined) as never);
      tx.insert(events)
        .values({
          title: b.title,
          type,
          startsAt: b.start,
          endsAt: b.end,
          notes: b.reason,
          taskId: b.taskId,
          source: "ai",
          planId: plan.id,
        })
        .run();
    }
    return { planId: plan.id, created: input.blocks.length };
  });
}
