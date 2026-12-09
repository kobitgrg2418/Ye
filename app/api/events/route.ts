import { getDb } from "@/lib/db/client";
import { body, ok, route, searchParams, fail } from "@/lib/api/handler";
import { loadOccurrences, saveEvent } from "@/lib/services/data";
import { eventSchema } from "@/lib/validators/event";
import { findConflicts } from "@/lib/scheduler";
import { FIXED_EVENT_TYPES } from "@/lib/constants";

export const GET = route(async (req) => {
  const q = searchParams(req);
  const from = q.get("from");
  const to = q.get("to");
  if (!from || !to || Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to))) {
    return fail("bad_request", "Provide ?from=ISO&to=ISO.", 400);
  }
  const occurrences = loadOccurrences(getDb(), from, to);
  const fixed = occurrences
    .filter((o) => (FIXED_EVENT_TYPES as readonly string[]).includes(o.type) && o.type !== "internship_shift")
    .map((o) => ({ id: o.occurrenceId, start: Date.parse(o.start), end: Date.parse(o.end) }));
  return ok({ occurrences, conflicts: findConflicts(fixed) });
});

export const POST = route(async (req) => {
  const input = await body(req, eventSchema);
  return ok(saveEvent(getDb(), input), 201);
});
