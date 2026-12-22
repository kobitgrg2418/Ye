"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { MessageCircle, Moon, Plus, Search, Sun } from "lucide-react";
import { BRAND } from "@/lib/utils";
import { useSettings } from "@/lib/hooks";
import { FluidNav } from "./fluid-nav";
import { LogoMark } from "./logo";
import { useNavMotion } from "@/components/motion/kinetic";
import { AiStatus } from "./ai-status";
import { useUI } from "./ui-context";
import { useHydrated } from "@/lib/use-hydrated";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tooltip";

export const NAV = [
  { href: "/today", label: "Today" },
  { href: "/calendar", label: "Calendar" },
  { href: "/tasks", label: "Tasks" },
  { href: "/courses", label: "Courses" },
  { href: "/internship", label: "Internship" },
  { href: "/review", label: "Review" },
  { href: "/settings", label: "Settings" },
] as const;

export function Logo() {
  const [replay, setReplay] = useState(0);
  return (
    <Link href="/today" className="flex items-center" aria-label={`${BRAND} home`} onPointerEnter={() => setReplay((n) => n + 1)}>
      <LogoMark key={replay} className="h-8 w-10" />
    </Link>
  );
}

export function TopNav() {
  const pathname = usePathname();
  const { theme, setTheme, resolvedTheme } = useTheme();
  const { data: settings } = useSettings();
  const ui = useUI();
  const navRef = useNavMotion();
  const name = settings?.userName ?? "";
  const initials = name.slice(0, 2).toUpperCase();
  const hydrated = useHydrated();
  const dark = hydrated && (theme === "system" ? resolvedTheme : theme) === "dark";

  return (
    <header ref={navRef} className="sticky top-3 z-40 mb-4">
      <div className="glass flex items-center justify-between gap-3 rounded-pill p-2 pl-5">
        <div className="shrink-0"><Logo /></div>

        <FluidNav label="Main" items={NAV} pathname={pathname} className="hidden min-w-0 rounded-pill bg-muted/60 p-1 lg:block" />

        <div className="flex shrink-0 items-center gap-1.5">
          <AiStatus className="hidden 2xl:inline-flex" />
          <Tip label="Command palette (Ctrl K)">
            <Button variant="soft" aria-label="Open command palette" onClick={ui.openPalette} className="px-3">
              <Search className="size-4" strokeWidth={1.5} />
              <kbd className="hidden font-mono text-[11px] text-fg-muted sm:inline">Ctrl K</kbd>
            </Button>
          </Tip>
          <Tip label="Ask ye (C)">
            <Button variant="ghost" size="icon" aria-label="Open assistant" onClick={ui.openChat}>
              <MessageCircle className="size-[18px]" strokeWidth={1.5} />
            </Button>
          </Tip>
          <Button variant="ghost" size="icon" aria-label="Toggle dark mode" onClick={() => setTheme(dark ? "light" : "dark")}>
            {dark ? <Sun className="size-[18px]" strokeWidth={1.5} /> : <Moon className="size-[18px]" strokeWidth={1.5} />}
          </Button>
          {name && (
            <span className="hidden h-10 items-center gap-2 rounded-pill bg-surface pl-1.5 pr-4 text-[14px] font-medium 2xl:inline-flex">
              <span className="grid size-7 place-items-center rounded-full bg-muted text-[11px] font-semibold text-fg-muted">{initials}</span>
              {name}
            </span>
          )}
          <Button onClick={() => ui.openTask()} className="group hidden sm:inline-flex">
            <Plus className="size-4 transition-transform duration-300 group-hover:rotate-90" strokeWidth={2} />
            New task
          </Button>
        </div>
      </div>

      {/* Mobile / tablet nav */}
      <FluidNav label="Main (compact)" items={NAV} pathname={pathname} className="no-scrollbar glass mt-2 overflow-x-auto rounded-pill p-1 lg:hidden" />
    </header>
  );
}
