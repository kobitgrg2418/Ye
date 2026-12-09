import { getDb } from "@/lib/db/client";
import { body, ok, route } from "@/lib/api/handler";
import { deleteTask, getTask, patchTask, saveTask } from "@/lib/services/data";
import { taskPatchSchema, taskSchema } from "@/lib/validators/task";

export const GET = route<{ id: string }>(async (_req, { params }) => ok(getTask(getDb(), (await params).id)));

export const PUT = route<{ id: string }>(async (req, { params }) => {
  const { id } = await params;
  return ok(saveTask(getDb(), await body(req, taskSchema), id));
});

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const { id } = await params;
  return ok(patchTask(getDb(), id, await body(req, taskPatchSchema)));
});

export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  deleteTask(getDb(), (await params).id);
  return ok({ ok: true });
});
