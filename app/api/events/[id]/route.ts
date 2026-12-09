import { getDb } from "@/lib/db/client";
import { ok, route } from "@/lib/api/handler";
import { deleteEvent, moveEvent, saveEvent } from "@/lib/services/data";
import { eventMovePatch, eventSchema } from "@/lib/validators/event";

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const { id } = await params;
  const raw = (await req.json()) as Record<string, unknown>;
  if ("title" in raw) return ok(saveEvent(getDb(), eventSchema.parse(raw), id));
  const move = eventMovePatch.parse(raw);
  if (Date.parse(move.endsAt) <= Date.parse(move.startsAt)) {
    return Response.json({ error: { code: "validation_error", message: "End time must be after the start time", issues: [{ path: "endsAt", message: "End time must be after the start time" }] } }, { status: 422 });
  }
  return ok(moveEvent(getDb(), id, move.startsAt, move.endsAt));
});

export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const { id } = await params;
  deleteEvent(getDb(), id);
  return ok({ ok: true });
});
