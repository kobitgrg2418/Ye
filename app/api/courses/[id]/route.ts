import { getDb } from "@/lib/db/client";
import { body, ok, route } from "@/lib/api/handler";
import { deleteCourse, saveCourse } from "@/lib/services/data";
import { courseSchema } from "@/lib/validators/course";

export const PUT = route<{ id: string }>(async (req, { params }) =>
  ok(saveCourse(getDb(), await body(req, courseSchema), (await params).id)),
);
export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  deleteCourse(getDb(), (await params).id);
  return ok({ ok: true });
});
