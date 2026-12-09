import { getDb } from "@/lib/db/client";
import { body, ok, route } from "@/lib/api/handler";
import { saveAssessment } from "@/lib/services/data";
import { assessmentSchema } from "@/lib/validators/course";

export const POST = route(async (req) => ok(saveAssessment(getDb(), await body(req, assessmentSchema)), 201));
