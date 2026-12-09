"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { useTheme } from "next-themes";
import { Command, MessageCircle, Moon, Plus, Sun } from "lucide-react";
import { BRAND, cn } from "@/lib/utils";
import { useSettings } from "@/lib/hooks";
import { spring } from "@/lib/motion";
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
  return (
    <Link href="/today" className="flex items-center gap-2.5" aria-label={`${BRAND} home`}>
      <span className="grid size-8 place-items-center rounded-[10px] bg-ink text-[18px] font-semibold leading-none text-accent">y</span>
      <span className="text-[17px] font-semibold tracking-[-0.02em]">{BRAND}</span>
    </Link>
  );
}

export function TopNav() {
  const pathname = usePathname();
  const { theme, setTheme, resolvedTheme } = useTheme();
  const { data: settings } = useSettings();
  const ui = useUI();
  const name = settings?.userName ?? "";
  const initials = name.slice(0, 2).toUpperCase();
  const hydrated = useHydrated();
  const dark = hydrated && (theme === "system" ? resolvedTheme : theme) === "dark";

  return (
    <header className="sticky top-3 z-40 mb-8 md:top-4">
      <div className="glass flex items-center justify-between gap-3 rounded-[32px] p-2 pl-4">
        <div className="shrink-0"><Logo /></div>

        <nav aria-label="Main" className="hidden min-w-0 items-center gap-0.5 rounded-pill bg-muted/60 p-1 lg:flex xl:gap-1">
          {NAV.map((n) => {
            const active = pathname === n.href || pathname.startsWith(`${n.href}/`);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={cn("relative whitespace-nowrap rounded-pill px-3 py-2 text-[14px] font-medium transition-colors xl:px-3.5", active ? "text-ink-fg" : "text-fg-muted hover:text-fg")}
              >
                {active && <motion.span layoutId="nav-active" transition={spring} className="absolute inset-0 rounded-pill bg-ink" />}
                <span className="relative">{n.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          <AiStatus className="hidden 2xl:inline-flex" />
          <Tip label="Command palette (Ctrl K)">
            <Button variant="ghost" size="icon" aria-label="Open command palette" onClick={ui.openPalette}>
              <Command className="size-[18px]" strokeWidth={1.5} />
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
          <Button onClick={() => ui.openTask()} className="hidden sm:inline-flex">
            <Plus className="size-4" strokeWidth={2} />
            New task
          </Button>
        </div>
      </div>

      {/* Mobile / tablet nav */}
      <nav aria-label="Main (compact)" className="no-scrollbar -mx-1 mt-2 flex gap-1 overflow-x-auto px-1 lg:hidden">
        {NAV.map((n) => {
          const active = pathname === n.href || pathname.startsWith(`${n.href}/`);
          return (
            <Link
              key={n.href}
              href={n.href}
              className={cn("shrink-0 rounded-pill px-4 py-2 text-[14px] font-medium", active ? "bg-ink text-ink-fg" : "glass text-fg-muted")}
            >
              {n.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
