import { TopNav } from "@/components/layout/top-nav";
import { UIProvider } from "@/components/layout/ui-context";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <UIProvider>
      <div className="mx-auto w-full max-w-[1920px] px-4 pb-8 pt-4 md:px-8 xl:px-10">
        <TopNav />
        <main id="main">{children}</main>
      </div>
    </UIProvider>
  );
}
