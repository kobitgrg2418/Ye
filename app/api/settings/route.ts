import { getDb } from "@/lib/db/client";
import { body, ok, route } from "@/lib/api/handler";
import { getSettings, saveSettings } from "@/lib/services/data";
import { settingsSchema } from "@/lib/validators/settings";

export const GET = route(async () => ok(getSettings(getDb())));
export const PUT = route(async (req) => ok(saveSettings(getDb(), await body(req, settingsSchema))));
