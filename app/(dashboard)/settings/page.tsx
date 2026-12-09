import { SettingsView } from "@/components/settings/settings-view";
import { serverGet } from "@/lib/api/server";
import type { SettingsDto } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings · ye" };

export default async function SettingsPage() {
  return <SettingsView initial={await serverGet<SettingsDto>("/api/settings")} />;
}
