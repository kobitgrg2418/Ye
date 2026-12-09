import { getDb } from "@/lib/db/client";
import { ok, route } from "@/lib/api/handler";
import { deleteWorkLog } from "@/lib/services/data";

export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  deleteWorkLog(getDb(), (await params).id);
  return ok({ ok: true });
});
