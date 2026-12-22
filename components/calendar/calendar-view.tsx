"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { useHydrated } from "@/lib/use-hydrated";
import { AlertTriangle, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api/client";
import { layoutLanes } from "@/lib/calendar-layout";
import { EVENT_COLORS, EVENT_LABELS, EVENT_TYPES } from "@/lib/constants";
import { useEvents, useInvalidateData } from "@/lib/hooks";
import {
  addDaysKey,
  dayEndUtc,
  dayStartUtc,
  formatLocal,
  isDayOff,
  localDateKey,
  localTime,
  minutesOfDay,
  minutesToHhmm,
  monthGridKeys,
  todayKey,
  weekKeys,
  zonedToUtc,
} from "@/lib/time";
import type { OccurrenceDto } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AiActions } from "@/components/ai/ai-actions";
import { Badge, Dot } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useUI } from "@/components/layout/ui-context";

type View = "month" | "week" | "day";
const HOUR_PX = 52;
const START_H = 6;
const END_H = 24;
const GUTTER = 56;
const SNAP = 15;
const TOTAL_H = (END_H - START_H) * HOUR_PX;

const eventTint =
  "linear-gradient(135deg, color-mix(in srgb, var(--brand) 22%, var(--surface)), color-mix(in srgb, var(--lime) 12%, var(--surface)))";
const backgroundTint =
  "linear-gradient(135deg, color-mix(in srgb, var(--brand) 12%, var(--surface)), color-mix(in srgb, var(--lime) 6%, var(--surface)))";

function minToUtc(key: string, min: number): Date {
  return min >= 1440 ? zonedToUtc(addDaysKey(key, 1), minutesToHhmm(min - 1440)) : zonedToUtc(key, minutesToHhmm(min));
}

interface Override {
  dayIdx: number;
  startMin: number;
  endMin: number;
}

function TimeGrid({ days, occ, conflicts }: { days: string[]; occ: OccurrenceDto[]; conflicts: Set<string> }) {
  const ui = useUI();
  const invalidate = useInvalidateData();
  const scroller = useRef<HTMLDivElement>(null);
  const colsRef = useRef<HTMLDivElement>(null);
  const [override, setOverride] = useState<Record<string, Override>>({});
  const drag = useRef<{ o: OccurrenceDto; mode: "move" | "resize"; x: number; y: number; startMin: number; endMin: number; dayIdx: number; moved: boolean } | null>(null);
  const hydrated = useHydrated();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const today = todayKey();

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const h = days.includes(today) ? Math.max(START_H, Math.floor(minutesOfDay(Date.now()) / 60) - 1) : 8;
    scroller.current?.scrollTo({ top: (h - START_H) * HOUR_PX });
  }, [days, today]);

  const perDay = useMemo(
    () =>
      days.map((key) => {
        const items = occ
          .filter((o) => localDateKey(o.start) === key)
          .map((o) => ({
            o,
            startMin: Math.max(START_H * 60, minutesOfDay(o.start)),
            endMin: Math.min(END_H * 60, Math.max(minutesOfDay(o.start) + 15, minutesOfDay(o.start) + (Date.parse(o.end) - Date.parse(o.start)) / 60_000)),
          }));
        // The internship shift is a container (standups live inside it): draw it behind, full width, outside the lanes.
        const front = items.filter((i) => i.o.type !== "internship_shift");
        const lanes = layoutLanes(front.map((i) => ({ start: i.startMin, end: i.endMin })));
        const laneOf = new Map(front.map((it, i) => [it.o.occurrenceId, lanes[i]]));
        return items.map((it) => ({ ...it, ...(laneOf.get(it.o.occurrenceId) ?? { lane: 0, lanes: 1 }), back: it.o.type === "internship_shift" }));
      }),
    [days, occ],
  );

  function onDown(e: React.PointerEvent, o: OccurrenceDto, mode: "move" | "resize", dayIdx: number, startMin: number, endMin: number) {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { o, mode, x: e.clientX, y: e.clientY, startMin, endMin, dayIdx, moved: false };
  }

  function onMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.abs(dy) < 4 && Math.abs(e.clientX - d.x) < 4) return;
    d.moved = true;
    const delta = Math.round(((dy / HOUR_PX) * 60) / SNAP) * SNAP;
    const dur = d.endMin - d.startMin;
    let dayIdx = d.dayIdx;
    if (d.mode === "move" && !d.o.recurring && colsRef.current) {
      const rect = colsRef.current.getBoundingClientRect();
      const w = (rect.width - GUTTER) / days.length;
      dayIdx = Math.min(days.length - 1, Math.max(0, Math.floor((e.clientX - rect.left - GUTTER) / w)));
    }
    const startMin = d.mode === "move" ? Math.min(END_H * 60 - dur, Math.max(START_H * 60, d.startMin + delta)) : d.startMin;
    const endMin = d.mode === "move" ? startMin + dur : Math.min(END_H * 60, Math.max(d.startMin + SNAP, d.endMin + delta));
    setOverride((m) => ({ ...m, [d.o.occurrenceId]: { dayIdx, startMin, endMin } }));
  }

  async function onUp() {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) {
      ui.openEvent({ event: d.o });
      return;
    }
    const ov = override[d.o.occurrenceId];
    const clear = () => setOverride((m) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== d.o.occurrenceId)));
    if (!ov) return clear();
    const key = days[ov.dayIdx];
    const startsAt = minToUtc(key, ov.startMin).toISOString();
    const endsAt = minToUtc(key, ov.endMin).toISOString();
    try {
      await api(`/api/events/${d.o.id}`, { method: "PATCH", body: { startsAt, endsAt } });
      await invalidate();
      if (d.o.recurring) toast.message("Repeating events change time of day for the whole series.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't move that event.");
    } finally {
      clear();
    }
  }

  function createAt(e: React.MouseEvent<HTMLDivElement>, key: string) {
    if (e.target !== e.currentTarget) return;
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
    const min = Math.min(END_H * 60 - 60, START_H * 60 + Math.floor(((y / HOUR_PX) * 60) / 30) * 30);
    ui.openEvent({ defaults: { startsAt: minToUtc(key, min).toISOString(), endsAt: minToUtc(key, min + 60).toISOString() } });
  }

  const nowKey = localDateKey(nowMs);
  const nowTop = ((minutesOfDay(nowMs) - START_H * 60) / 60) * HOUR_PX;

  return (
    <div ref={scroller} className="max-h-[68dvh] overflow-auto rounded-tile">
      <div ref={colsRef} className="min-w-[640px]">
        <div className="sticky top-0 z-20 grid bg-surface" style={{ gridTemplateColumns: `${GUTTER}px repeat(${days.length}, minmax(0,1fr))` }}>
          <div />
          {days.map((k) => (
            <div key={k} className="flex flex-col items-center gap-1 border-b border-line py-3">
              <span className="t-caption">{formatLocal(`${k}T06:00:00Z`, "EEE")}{isDayOff(k) ? " · off" : ""}</span>
              <span className={cn("grid size-8 place-items-center rounded-full text-[15px] font-medium tnum", k === today && "bg-accent text-accent-ink")}>{Number(k.slice(8))}</span>
            </div>
          ))}
        </div>

        <div className="grid" style={{ gridTemplateColumns: `${GUTTER}px repeat(${days.length}, minmax(0,1fr))`, height: TOTAL_H }}>
          <div className="relative">
            {Array.from({ length: END_H - START_H }, (_, i) => (
              <span key={i} className="absolute right-3 -translate-y-1/2 font-mono text-[11px] text-fg-muted tnum" style={{ top: i * HOUR_PX }}>
                {i === 0 ? "" : `${String(START_H + i).padStart(2, "0")}:00`}
              </span>
            ))}
          </div>
          {days.map((key, dayIdx) => (
            <div
              key={key}
              onClick={(e) => createAt(e, key)}
              className={cn("relative cursor-cell border-l border-line", isDayOff(key) && "bg-muted/40")}
              style={{ backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${HOUR_PX - 1}px, var(--line) ${HOUR_PX - 1}px, var(--line) ${HOUR_PX}px)` }}
              aria-label={formatLocal(`${key}T06:00:00Z`, "EEEE d MMMM")}
            >
              {hydrated && key === nowKey && nowTop >= 0 && nowTop <= TOTAL_H && (
                <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: nowTop }}>
                  <span className="-ml-1 size-2 rounded-full bg-accent ring-2 ring-ink/30" />
                  <span className="h-px flex-1 bg-ink/60" />
                </div>
              )}
              {perDay[dayIdx].map(({ o, startMin, endMin, lane, lanes, back }) => {
                const ov = override[o.occurrenceId];
                if (ov && ov.dayIdx !== dayIdx) return null;
                const s = ov?.startMin ?? startMin;
                const en = ov?.endMin ?? endMin;
                const conflict = conflicts.has(o.occurrenceId);
                return (
                  <div
                    key={o.occurrenceId}
                    role="button"
                    tabIndex={0}
                    aria-label={`${o.title}, ${localTime(o.start)} to ${localTime(o.end)}`}
                    onKeyDown={(e) => e.key === "Enter" && ui.openEvent({ event: o })}
                    onPointerDown={(e) => onDown(e, o, "move", dayIdx, startMin, endMin)}
                    onPointerMove={onMove}
                    onPointerUp={onUp}
                    className={cn("absolute cursor-grab touch-none select-none overflow-hidden rounded-field px-2 py-1 text-left active:cursor-grabbing", back ? "z-0" : "z-10", ov && "z-30 shadow-[var(--shadow-float)]")}
                    style={{
                      top: ((s - START_H * 60) / 60) * HOUR_PX,
                      height: Math.max(20, ((en - s) / 60) * HOUR_PX - 2),
                      left: `calc(${(lane / lanes) * 100}% + 2px)`,
                      width: `calc(${100 / lanes}% - 4px)`,
                      background: back ? backgroundTint : eventTint,
                      borderLeft: "3px solid var(--brand)",
                    }}
                  >
                    <p className={cn("truncate text-[12px] font-medium leading-[15px]", back && "absolute inset-x-2 bottom-1.5 text-fg-muted")}>{o.title}</p>
                    {!back && en - s >= 45 && (
                      <p className="truncate font-mono text-[10px] leading-[13px] text-fg-muted tnum">
                        {minutesToHhmm(s)}-{minutesToHhmm(Math.min(en, 1439))}
                        {o.location ? ` · ${o.location}` : ""}
                      </p>
                    )}
                    {conflict && <AlertTriangle aria-label="Overlaps another event" className="absolute right-1 top-1 size-3 text-bad-fg" />}
                    <span
                      aria-hidden
                      onPointerDown={(e) => onDown(e, o, "resize", dayIdx, startMin, endMin)}
                      className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize"
                    />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function MonthGrid({ cursor, days, occ, onPickDay }: { cursor: string; days: string[]; occ: OccurrenceDto[]; onPickDay: (k: string) => void }) {
  const ui = useUI();
  const invalidate = useInvalidateData();
  const today = todayKey();
  const month = cursor.slice(0, 7);
  const byDay = useMemo(() => {
    const m = new Map<string, OccurrenceDto[]>();
    for (const o of occ) m.set(localDateKey(o.start), [...(m.get(localDateKey(o.start)) ?? []), o]);
    return m;
  }, [occ]);

  async function drop(e: React.DragEvent, key: string) {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/occurrence");
    const o = occ.find((x) => x.occurrenceId === id);
    if (!o || localDateKey(o.start) === key) return;
    const dur = Date.parse(o.end) - Date.parse(o.start);
    const start = zonedToUtc(key, localTime(o.start));
    try {
      await api(`/api/events/${o.id}`, { method: "PATCH", body: { startsAt: start.toISOString(), endsAt: new Date(start.getTime() + dur).toISOString() } });
      await invalidate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't move that event.");
    }
  }

  return (
    <div>
      <div className="grid grid-cols-7">
        {weekKeys(todayKey()).map((k) => (
          <div key={k} className="t-caption px-2 pb-2">{formatLocal(`${k}T06:00:00Z`, "EEE")}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 overflow-hidden rounded-tile border border-line">
        {days.map((key) => {
          const list = byDay.get(key) ?? [];
          return (
            <div
              key={key}
              onClick={(e) => e.target === e.currentTarget && ui.openEvent({ defaults: { startsAt: zonedToUtc(key, "09:00").toISOString(), endsAt: zonedToUtc(key, "10:00").toISOString() } })}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => void drop(e, key)}
              className={cn("min-h-[104px] cursor-cell border-b border-r border-line p-1.5", key.slice(0, 7) !== month && "opacity-45", isDayOff(key) && "bg-muted/40")}
            >
              <button onClick={() => onPickDay(key)} className={cn("mb-1 grid size-6 place-items-center rounded-full text-[12px] font-medium tnum", key === today ? "bg-accent text-accent-ink" : "text-fg-muted hover:bg-muted")} aria-label={`Open ${key}`}>
                {Number(key.slice(8))}
              </button>
              <div className="space-y-0.5">
                {list.slice(0, 3).map((o) => (
                  <button
                    key={o.occurrenceId}
                    draggable={!o.recurring}
                    onDragStart={(e) => e.dataTransfer.setData("text/occurrence", o.occurrenceId)}
                    onClick={() => ui.openEvent({ event: o })}
                    className="flex w-full items-center gap-1.5 truncate rounded-md px-1.5 py-0.5 text-left text-[11px] leading-[16px]"
                    style={{ background: eventTint }}
                  >
                    <Dot color={EVENT_COLORS[o.type]} className="size-1.5" />
                    <span className="truncate">{o.title}</span>
                  </button>
                ))}
                {list.length > 3 && (
                  <button onClick={() => onPickDay(key)} className="px-1.5 text-[11px] text-fg-muted hover:text-fg">
                    +{list.length - 3} more
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CalendarView() {
  const ui = useUI();
  const [view, setView] = useState<View>("week");
  const [cursor, setCursor] = useState(todayKey());
  const days = view === "month" ? monthGridKeys(cursor) : view === "week" ? weekKeys(cursor) : [cursor];
  const { data, isFetching } = useEvents(dayStartUtc(days[0]).toISOString(), dayEndUtc(days[days.length - 1]).toISOString());
  const occ = useMemo(() => data?.occurrences ?? [], [data]);
  const conflictIds = useMemo(() => new Set((data?.conflicts ?? []).flat()), [data]);

  const step = (dir: 1 | -1) => {
    if (view === "month") {
      const [y, m] = cursor.split("-").map(Number);
      const d = new Date(Date.UTC(y, m - 1 + dir, 1));
      setCursor(d.toISOString().slice(0, 10));
    } else setCursor(addDaysKey(cursor, dir * (view === "week" ? 7 : 1)));
  };

  const title =
    view === "month"
      ? formatLocal(`${cursor.slice(0, 7)}-15T06:00:00Z`, "MMMM yyyy")
      : view === "week"
        ? `${formatLocal(`${days[0]}T06:00:00Z`, "d MMM")} to ${formatLocal(`${days[6]}T06:00:00Z`, "d MMM yyyy")}`
        : formatLocal(`${cursor}T06:00:00Z`, "EEEE d MMMM");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="t-caption">Calendar</p>
          <h1 className="t-large mt-2">{title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="soft" size="icon" aria-label="Previous" onClick={() => step(-1)}><ChevronLeft className="size-[18px]" strokeWidth={1.5} /></Button>
          <Button variant="soft" onClick={() => setCursor(todayKey())}>Today</Button>
          <Button variant="soft" size="icon" aria-label="Next" onClick={() => step(1)}><ChevronRight className="size-[18px]" strokeWidth={1.5} /></Button>
          <div role="tablist" aria-label="View" className="relative ml-1 flex rounded-pill bg-muted/70 p-1">
            {(["month", "week", "day"] as const).map((v) => (
              <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} className={cn("relative h-8 rounded-pill px-3.5 text-[13px] font-medium capitalize", view === v ? "text-accent-ink" : "text-fg-muted")}>
                {view === v && <motion.span layoutId="cal-view" className="absolute inset-0 rounded-pill bg-accent" transition={{ type: "spring", stiffness: 400, damping: 34 }} />}
                <span className="relative">{v}</span>
              </button>
            ))}
          </div>
          <Button onClick={() => ui.openEvent()}><Plus className="size-4" /> New event</Button>
        </div>
      </div>

      <AiActions variant="ghost" className="flex flex-wrap gap-1" />

      <Card className="p-3 sm:p-4">
        {conflictIds.size > 0 && (
          <div className="mb-3 flex items-center gap-2 px-1">
            <Badge tone="low"><AlertTriangle className="size-3" /> {data?.conflicts.length} overlapping fixed {data?.conflicts.length === 1 ? "event" : "events"}</Badge>
            <span className="t-callout">Marked with a warning icon.</span>
          </div>
        )}
        <div className={cn("transition-opacity", isFetching && "opacity-80")}>
          {view === "month" ? (
            <MonthGrid cursor={cursor} days={days} occ={occ} onPickDay={(k) => { setCursor(k); setView("day"); }} />
          ) : (
            <TimeGrid days={days} occ={occ} conflicts={conflictIds} />
          )}
        </div>
        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 px-1" aria-label="Legend">
          {EVENT_TYPES.map((t) => (
            <li key={t} className="flex items-center gap-1.5 text-[12px] text-fg-muted"><Dot color={EVENT_COLORS[t]} />{EVENT_LABELS[t]}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
