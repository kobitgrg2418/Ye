"use client";

import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { CalendarDays, GraduationCap, LayoutGrid, ListChecks, MessageCircle, Moon, Plus, Settings, Sparkles, Briefcase, BarChart3, CalendarPlus, Upload } from "lucide-react";
import { useTheme } from "next-themes";
import { Modal } from "@/components/ui/modal";
import { useUI } from "./ui-context";

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const ui = useUI();
  const { theme, setTheme, resolvedTheme } = useTheme();
  const run = (fn: () => void) => () => {
    onOpenChange(false);
    setTimeout(fn, 120);
  };
  const go = (href: string) => run(() => router.push(href));
  const item = "flex cursor-pointer items-center gap-3 rounded-field px-3 py-2.5 text-[14px] aria-selected:bg-muted";
  const dark = (theme === "system" ? resolvedTheme : theme) === "dark";

  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Jump to or create" size="md">
      <Command label="Command palette" className="-mx-2">
        <Command.Input autoFocus placeholder="Type a command or page…" className="mb-2 h-11 w-full rounded-field bg-muted/70 px-4 text-[15px] outline-none placeholder:text-fg-faint" />
        <Command.List className="max-h-[50dvh] overflow-y-auto">
          <Command.Empty className="px-3 py-6 text-[14px] text-fg-muted">Nothing matches.</Command.Empty>
          <Command.Group heading="Go to" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-fg-muted">
            <Command.Item className={item} onSelect={go("/today")}><LayoutGrid className="size-[18px]" strokeWidth={1.5} />Today</Command.Item>
            <Command.Item className={item} onSelect={go("/calendar")}><CalendarDays className="size-[18px]" strokeWidth={1.5} />Calendar</Command.Item>
            <Command.Item className={item} onSelect={go("/tasks")}><ListChecks className="size-[18px]" strokeWidth={1.5} />Tasks</Command.Item>
            <Command.Item className={item} onSelect={go("/courses")}><GraduationCap className="size-[18px]" strokeWidth={1.5} />Courses</Command.Item>
            <Command.Item className={item} onSelect={go("/internship")}><Briefcase className="size-[18px]" strokeWidth={1.5} />Internship</Command.Item>
            <Command.Item className={item} onSelect={go("/review")}><BarChart3 className="size-[18px]" strokeWidth={1.5} />Weekly review</Command.Item>
            <Command.Item className={item} onSelect={go("/import")}><Upload className="size-[18px]" strokeWidth={1.5} />Import data</Command.Item>
            <Command.Item className={item} onSelect={go("/settings")}><Settings className="size-[18px]" strokeWidth={1.5} />Settings</Command.Item>
          </Command.Group>
          <Command.Group heading="Create" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-fg-muted">
            <Command.Item className={item} onSelect={run(() => ui.openTask())}><Plus className="size-[18px]" strokeWidth={1.5} />New task</Command.Item>
            <Command.Item className={item} onSelect={run(() => ui.openEvent())}><CalendarPlus className="size-[18px]" strokeWidth={1.5} />New event</Command.Item>
            <Command.Item className={item} disabled={!ui.aiReady} onSelect={run(() => ui.openQuickAdd())}><Sparkles className="size-[18px]" strokeWidth={1.5} />Quick add from a sentence{!ui.aiReady && " (AI offline)"}</Command.Item>
            <Command.Item className={item} onSelect={run(() => ui.openChat())}><MessageCircle className="size-[18px]" strokeWidth={1.5} />Ask ye</Command.Item>
          </Command.Group>
          <Command.Group heading="Appearance" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-fg-muted">
            <Command.Item className={item} onSelect={run(() => setTheme(dark ? "light" : "dark"))}><Moon className="size-[18px]" strokeWidth={1.5} />Toggle dark mode</Command.Item>
          </Command.Group>
        </Command.List>
      </Command>
    </Modal>
  );
}
