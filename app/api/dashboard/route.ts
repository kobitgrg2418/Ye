import { getDb } from "@/lib/db/client";
import { ok, route } from "@/lib/api/handler";
import { getDashboard } from "@/lib/services/dashboard";

export const GET = route(async () => ok(getDashboard(getDb())));
