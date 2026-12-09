import { getDb } from "@/lib/db/client";
import { body, ok, route } from "@/lib/api/handler";
import { listCourses, saveCourse } from "@/lib/services/data";
import { courseSchema } from "@/lib/validators/course";

export const GET = route(async () => ok({ courses: listCourses(getDb()) }));
export const POST = route(async (req) => ok(saveCourse(getDb(), await body(req, courseSchema)), 201));
