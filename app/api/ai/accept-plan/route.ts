import { getDb } from "@/lib/db/client";
import { body, ok, route } from "@/lib/api/handler";
import { listTasks } from "@/lib/services/data";
import { acceptPlan } from "@/lib/services/plan";
import { acceptPlanRequest } from "@/lib/validators/ai";

/** The only place AI proposals become real calendar events, and only after the user confirmed. */
export const POST = route(async (req) => {
  const input = await body(req, acceptPlanRequest);
  const db = getDb();
  const types = new Map(listTasks(db).map((t) => [t.id, t.type]));
  return ok(acceptPlan(db, input, types), 201);
});
