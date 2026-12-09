import { getDb } from "@/lib/db/client";
import { body, ok, route, searchParams } from "@/lib/api/handler";
import { listWorkLogs, upsertWorkLog } from "@/lib/services/data";
import { workLogSchema } from "@/lib/validators/worklog";

export const GET = route(async (req) => {
  const q = searchParams(req);
  return ok({ logs: listWorkLogs(getDb(), q.get("from") ?? undefined, q.get("to") ?? undefined) });
});
export const POST = route(async (req) => ok(upsertWorkLog(getDb(), await body(req, workLogSchema)), 201));
