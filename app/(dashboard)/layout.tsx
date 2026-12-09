import { TopNav } from "@/components/layout/top-nav";
import { UIProvider } from "@/components/layout/ui-context";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <UIProvider>
      <div className="mx-auto w-full max-w-[1180px] px-4 pb-24 pt-3 md:px-8 md:pt-4">
        <TopNav />
        <main id="main">{children}</main>
      </div>
    </UIProvider>
  );
}
