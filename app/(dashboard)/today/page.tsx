import { DashboardView } from "@/components/dashboard/dashboard-view";
import { serverGet } from "@/lib/api/server";
import type { DashboardDto } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Today · ye" };

export default async function TodayPage() {
  return <DashboardView initial={await serverGet<DashboardDto>("/api/dashboard")} />;
}
