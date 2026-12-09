import { getDb } from "@/lib/db/client";
import { body, ok, route } from "@/lib/api/handler";
import { deleteAssessment, saveAssessment } from "@/lib/services/data";
import { assessmentSchema } from "@/lib/validators/course";

export const PUT = route<{ id: string }>(async (req, { params }) =>
  ok(saveAssessment(getDb(), await body(req, assessmentSchema), (await params).id)),
);
export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  deleteAssessment(getDb(), (await params).id);
  return ok({ ok: true });
});
