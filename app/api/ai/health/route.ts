import { getDb } from "@/lib/db/client";
import { ok, route } from "@/lib/api/handler";
import { checkHealth } from "@/lib/ollama";
import { getSettings } from "@/lib/services/data";

export const GET = route(async () => ok(await checkHealth(getSettings(getDb()).model)));
