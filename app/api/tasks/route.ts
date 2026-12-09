import { getDb } from "@/lib/db/client";
import { body, ok, route, searchParams } from "@/lib/api/handler";
import { listTasks, saveTask } from "@/lib/services/data";
import { taskSchema } from "@/lib/validators/task";

export const GET = route(async (req) => {
  const q = searchParams(req);
  const tasks = listTasks(getDb(), {
    courseId: q.get("courseId") ?? undefined,
    type: q.get("type") ?? undefined,
    status: q.get("status") ?? undefined,
    dueFrom: q.get("dueFrom") ?? undefined,
    dueTo: q.get("dueTo") ?? undefined,
    q: q.get("q") ?? undefined,
    open: q.get("open") === "1",
  });
  return ok({ tasks });
});

export const POST = route(async (req) => {
  const input = await body(req, taskSchema);
  return ok(saveTask(getDb(), input), 201);
});
