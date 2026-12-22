"use client";

import { KineticText } from "@/components/motion/kinetic";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useQuery } from "@tanstack/react-query";
import { Check, RefreshCw } from "lucide-react";
import { api } from "@/lib/api/client";
import { EVENT_COLORS, TASK_LABELS } from "@/lib/constants";
import { gsap, GSAP_EASE, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import { useDashboard, useTasks } from "@/lib/hooks";
import { formatLocal, localTime, relativeDue } from "@/lib/time";
import type { DashboardDto, TaskDto } from "@/lib/types";
import { fallbackBriefing, greeting, headlineSub, LEVEL_COLOR } from "@/lib/ui-helpers";
import { cn } from "@/lib/utils";
import { AiActions } from "@/components/ai/ai-actions";
import { Badge, Dot } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Caption, Card, CardHeader, EmptyState } from "@/components/ui/card";
import { CountUp } from "@/components/motion/count-up";
import { ProgressRing, TickRuler } from "@/components/motion/progress";
import { useUI } from "@/components/layout/ui-context";

function Briefing({ data }: { data: DashboardDto }) {
  const ui = useUI();
  const ref = useRef<HTMLParagraphElement>(null);
  const q = useQuery({
    queryKey: ["briefing", data.date],
    queryFn: () => api<{ briefing: string }>("/api/ai/briefing"),
    enabled: ui.aiReady,
    staleTime: 10 * 60_000,
    retry: false,
  });
  const text = q.data?.briefing ?? fallbackBriefing(data);
  const sentences = text.split(/(?<=[.!?])\s+/).map((x) => `${x} `);

  useGSAP(
    () => {
      if (prefersReducedMotion() || !ref.current) return;
      gsap.from(ref.current.querySelectorAll("span"), { opacity: 0, y: 4, duration: 0.45, ease: GSAP_EASE, stagger: 0.12 });
    },
    { dependencies: [text], scope: ref },
  );

  return (
    <div className="mt-1 flex max-w-4xl items-start gap-3">
      <p ref={ref} className="t-body text-fg-muted">
        {sentences.map((s, i) => (
          <span key={`${i}-${s.slice(0, 8)}`} className="inline">
            {s}
          </span>
        ))}
      </p>
      {ui.aiReady && (
        <Button variant="ghost" size="icon" aria-label="Refresh briefing" className="-mt-1 size-8 shrink-0" loading={q.isFetching} onClick={() => void q.refetch()}>
          {!q.isFetching && <RefreshCw className="size-3.5" strokeWidth={1.5} />}
        </Button>
      )}
    </div>
  );
}

function StatNumber({ value, label, dot, decimals = 0 }: { value: number; label: string; dot: string; decimals?: number }) {
  return (
    <div data-intro="head">
      <CountUp value={value} decimals={decimals} className="block text-[44px] font-light leading-[44px] tracking-[-0.05em] tnum text-fg/80" />
      <p className="mt-2 flex items-center gap-1.5 text-[12px] text-fg-muted">
        <Dot color={dot} className="size-1.5" />
        {label}
      </p>
    </div>
  );
}

function PriorityTile({ task, onOpen }: { task: TaskDto; onOpen: () => void }) {
  const left = Math.max(0, task.estimatedHours - task.focusedHours);
  const done = task.subtasks.filter((s) => s.done).length;
  const progress = task.subtasks.length ? (done / task.subtasks.length) * 100 : Math.min(100, (task.focusedHours / Math.max(0.25, task.estimatedHours)) * 100);
  const due = task.dueAt ? relativeDue(task.dueAt) : null;
  return (
    <motion.button
      type="button"
      onClick={onOpen}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      className="flex min-w-0 flex-col rounded-tile bg-soft p-4 text-left"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[12px] text-fg-muted">{task.courseCode || TASK_LABELS[task.type]}</span>
        <span className={cn("shrink-0 text-[11px] font-medium", due?.level === "overdue" ? "text-bad-fg" : "text-fg-muted")}>
          {due ? (due.level === "overdue" ? "Overdue" : due.level === "today" ? "Today" : due.level === "soon" ? "Soon" : "Later") : "Open"}
        </span>
      </div>
      <p className="mt-4 flex items-baseline gap-1">
        <span className="text-[40px] font-light leading-[40px] tracking-[-0.045em] tnum">{left % 1 === 0 ? left : left.toFixed(1)}</span>
        <span className="text-[12px] text-fg-muted">h left</span>
      </p>
      <p className="mt-2 line-clamp-2 min-h-[36px] text-[14px] font-medium leading-[18px]">{task.title}</p>
      <p className="t-callout mt-1 tnum">{task.dueAt ? due?.label : "No due date"}</p>
      <TickRuler value={progress} ticks={22} className="mt-3 h-5 text-fg" />
    </motion.button>
  );
}

function WorkloadHero({ d }: { d: DashboardDto }) {
  const w = d.workload;
  const over = w.weekPct > 100;
  return (
    <Card tone="hero" className="relative flex h-full min-h-[300px] flex-col justify-between p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="t-title">Workload</h2>
          <p className="mt-1 max-w-[260px] text-[13px] leading-[18px] text-white/70">
            {w.weekRequiredHours} h of work due this week, {w.weekAvailableHours} h free after classes and your shift.
          </p>
        </div>
        <Badge tone="glass">Today {w.todayPct}%</Badge>
      </div>
      <div>
        <div className="flex items-end justify-between gap-4">
          <p className="flex items-baseline gap-2">
            <CountUp value={w.weekPct} suffix="%" className="text-[88px] font-light leading-[88px] tracking-[-0.05em] tnum" />
            <span className="text-[13px] text-white/70">of capacity</span>
          </p>
          <ProgressRing value={Math.min(100, w.todayPct)} size={72} stroke={8} track="rgba(255,255,255,0.22)" arc="var(--accent)" className="mb-2 hidden sm:grid">
            <span className="text-[12px] font-medium tnum">{w.todayPlannedHours}h</span>
          </ProgressRing>
        </div>
        {over && <p className="mt-2 text-[13px] font-medium text-accent">Over capacity. Move something or re-plan.</p>}
        <div className="mt-4 text-white">
          <TickRuler value={Math.min(150, w.weekPct)} max={150} ticks={40} color="#fff" />
          <div className="mt-2 flex justify-between font-mono text-[11px] text-white/60 tnum">
            <span>0</span>
            <span>50</span>
            <span>100</span>
            <span>150%</span>
          </div>
        </div>
      </div>
    </Card>
  );
}

function Timeline({ d }: { d: DashboardDto }) {
  const ui = useUI();
  const nowMs = Date.parse(d.now);
  const rows = d.timeline;
  const finished = rows.filter((o) => Date.parse(o.end) <= nowMs).length;
  const nowIndex = rows.findIndex((o) => Date.parse(o.start) > nowMs);
  const showNow = rows.length > 0;
  const marker = (
    <li key="now" data-now className="flex items-center gap-3 px-1 py-1" aria-label="Current time">
      <span className="size-2 rounded-full bg-accent ring-4 ring-accent/30" />
      <span className="h-px flex-1 bg-fg/15" />
      <span className="font-mono text-[11px] uppercase tracking-wider text-fg-muted tnum">Now {localTime(nowMs)}</span>
    </li>
  );

  return (
    <Card className="h-full">
      <CardHeader title="Today's plan" subtitle={`${formatLocal(nowMs, "EEEE d MMMM")}. Classes, shift and focus blocks.`} action={<span className="font-mono text-[12px] text-fg-muted tnum">{finished}/{rows.length}</span>} />
      {rows.length === 0 ? (
        <EmptyState text="Nothing scheduled today." action={<Button variant="soft" size="sm" onClick={() => ui.openEvent()}>Add an event</Button>} />
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          <AnimatePresence initial={false}>
            {rows.map((o, i) => {
              const past = Date.parse(o.end) <= nowMs;
              const active = Date.parse(o.start) <= nowMs && !past;
              return (
                <div key={o.occurrenceId} className="contents">
                  {showNow && i === (nowIndex === -1 ? rows.length : nowIndex) && marker}
                  <motion.li layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} data-block={o.source === "ai" ? "" : undefined}>
                    <button
                      type="button"
                      onClick={() => ui.openEvent({ event: o })}
                      className={cn("flex w-full items-center gap-3 rounded-field px-3.5 py-3 text-left transition-colors", past ? "bg-accent-soft" : active ? "bg-accent" : "bg-soft hover:bg-muted/70")}
                    >
                      <span className={cn("grid size-5 shrink-0 place-items-center rounded-full", past ? "bg-ink text-ink-fg" : "border border-fg/25")}>{past && <Check className="size-3" strokeWidth={3} />}</span>
                      <Dot color={EVENT_COLORS[o.type]} className="size-1.5" />
                      <span className={cn("min-w-0 flex-1 truncate text-[14px] font-medium", past && "text-fg-muted")}>{o.title}</span>
                      {o.source === "ai" && <Badge className="h-5 px-2 text-[10px]">AI</Badge>}
                      <span className="font-mono text-[12px] text-fg-muted tnum">{localTime(o.start)}</span>
                    </button>
                  </motion.li>
                </div>
              );
            })}
          </AnimatePresence>
          {showNow && nowIndex === -1 && marker}
        </ul>
      )}
      {d.conflicts.length > 0 && (
        <Link href="/calendar" className="mt-4 inline-flex">
          <Badge tone="low">{d.conflicts.length} overlapping fixed {d.conflicts.length === 1 ? "event" : "events"}</Badge>
        </Link>
      )}
    </Card>
  );
}

function Radar({ d }: { d: DashboardDto }) {
  const ui = useUI();
  const { data: openTasks } = useTasks({ open: true });
  return (
    <Card className="h-full">
      <CardHeader title="Deadline radar" subtitle="Next 7 days, most urgent first." />
      {d.radar.length === 0 ? (
        <EmptyState text="Nothing due in the next week." />
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {d.radar.slice(0, 7).map((r) => {
            const task = openTasks?.find((t) => t.id === r.taskId);
            return (
              <li key={r.id}>
                <button
                  type="button"
                  disabled={!r.taskId}
                  onClick={() => task && ui.openTask({ task })}
                  className="flex w-full items-center gap-3 py-3 text-left disabled:cursor-default"
                >
                  <Dot color={LEVEL_COLOR[r.level]} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium">{r.title}</span>
                    <span className="t-callout block truncate">{r.subtitle || r.kind}</span>
                  </span>
                  <span className={cn("text-[12px] tnum", r.level === "overdue" ? "text-bad-fg" : "text-fg-muted")}>{r.level === "overdue" ? "Overdue" : relativeDue(r.dueAt).label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function AskCard() {
  const ui = useUI();
  return (
    <Card tone="muted" className="flex h-full flex-col">
      <h2 className="t-title">Ask ye</h2>
      <p className="t-callout mt-1">Plan your day, reschedule, or ask about your week.</p>
      <AiActions className="mt-5 flex flex-col items-start gap-2" variant="ghost" />
      <button type="button" onClick={ui.openChat} className="mt-auto flex items-center justify-between rounded-pill bg-surface py-1.5 pl-4 pr-1.5 text-left text-[14px] text-fg-faint">
        Message ye
        <span className="grid size-8 place-items-center rounded-full bg-accent text-accent-ink">↑</span>
      </button>
    </Card>
  );
}

export function DashboardView({ initial }: { initial: DashboardDto }) {
  const { data } = useDashboard(initial);
  const d = data ?? initial;
  const ui = useUI();
  const root = useRef<HTMLDivElement>(null);
  const reveal = useRef(false);

  // Intro timeline: once per browser session.
  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      try {
        if (sessionStorage.getItem("ye-intro")) return;
        sessionStorage.setItem("ye-intro", "1");
      } catch {
        return;
      }
      const tl = gsap.timeline({ defaults: { ease: GSAP_EASE } });
      tl.from("[data-intro=head]", { opacity: 0, y: 8, duration: 0.35, stagger: 0.06 }).from("[data-intro=card]", { opacity: 0, y: 12, duration: 0.4, stagger: 0.07 }, "-=0.15");
    },
    { scope: root },
  );

  // After an AI plan is accepted, lay the new blocks out one after another.
  useEffect(() => {
    const on = () => {
      reveal.current = true;
    };
    window.addEventListener("ye:plan-accepted", on);
    return () => window.removeEventListener("ye:plan-accepted", on);
  }, []);
  useGSAP(
    () => {
      if (!reveal.current || prefersReducedMotion()) return;
      const blocks = root.current?.querySelectorAll("[data-block]");
      if (!blocks?.length) return;
      reveal.current = false;
      gsap.from(blocks, { opacity: 0, y: 10, duration: 0.4, ease: GSAP_EASE, stagger: 0.09 });
    },
    { dependencies: [d.timeline.length], scope: root },
  );

  const hour = Number(localTime(d.now).slice(0, 2));
  return (
    <div ref={root} className="space-y-3">
      <section className="px-1 pb-1">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div data-intro="head">
            <Caption dot>{formatLocal(d.now, "EEEE, d MMMM")}</Caption>
            <h1 className="t-large mt-2 font-normal">
              <KineticText text={`${greeting(hour)}, ${d.userName}.`} />
              <KineticText text={headlineSub(d)} className="text-fg-faint" />
            </h1>
            <Briefing data={d} />
          </div>
          <div className="flex gap-7 pr-1">
            <StatNumber value={d.stats.tasksDoneThisWeek} label="Done this week" dot="var(--ink)" />
            <StatNumber value={d.stats.streak} label="Day streak" dot="var(--fg-faint)" />
            <StatNumber value={d.stats.hoursFocused} label="Hours focused" dot="var(--good-dot)" decimals={1} />
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div data-intro="card" className="lg:col-span-7">
          <Card className="h-full">
            <CardHeader
              title="Top 3 priorities"
              subtitle="Ranked by deadline, priority and progress."
              action={
                <Link href="/tasks" className={buttonClass("soft", "sm")}>
                  See all
                </Link>
              }
            />
            {d.priorities.length === 0 ? (
              <EmptyState text="No open tasks. Enjoy the quiet." action={<Button variant="soft" size="sm" onClick={() => ui.openTask()}>Add a task</Button>} />
            ) : (
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                {d.priorities.map((t) => (
                  <PriorityTile key={t.id} task={t} onOpen={() => ui.openTask({ task: t })} />
                ))}
              </div>
            )}
          </Card>
        </div>
        <div data-intro="card" className="lg:col-span-5">
          <WorkloadHero d={d} />
        </div>
        <div data-intro="card" className="lg:col-span-4">
          <Timeline d={d} />
        </div>
        <div data-intro="card" className="lg:col-span-4">
          <Radar d={d} />
        </div>
        <div data-intro="card" className="lg:col-span-4">
          <AskCard />
        </div>
      </div>
    </div>
  );
}

