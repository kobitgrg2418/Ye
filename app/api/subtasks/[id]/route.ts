import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { body, ok, route } from "@/lib/api/handler";
import { toggleSubtask } from "@/lib/services/data";

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const { done } = await body(req, z.object({ done: z.boolean() }));
  toggleSubtask(getDb(), (await params).id, done);
  return ok({ ok: true });
});
