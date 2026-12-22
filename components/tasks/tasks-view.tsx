"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { ChevronDown, KanbanSquare, List, Search, Upload } from "lucide-react";
import { api } from "@/lib/api/client";
import { PRIORITY_LABELS, STATUS_LABELS, TASK_LABELS, TASK_STATUSES, TASK_TYPES, type TaskStatus } from "@/lib/constants";
import { useApiMutation, useCourses, useTasks } from "@/lib/hooks";
import { fadeUp } from "@/lib/motion";
import { dayEndUtc, todayKey, addDaysKey, relativeDue } from "@/lib/time";
import type { CourseDto, TaskDto } from "@/lib/types";
import { LEVEL_COLOR } from "@/lib/ui-helpers";
import { cn } from "@/lib/utils";
import { Badge, Dot } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { CheckCircle } from "@/components/ui/check-circle";
import { Skeleton } from "@/components/ui/skeleton";
import { fieldClass } from "@/components/form/fields";
import { useUI } from "@/components/layout/ui-context";

type DueWindow = "all" | "overdue" | "today" | "week" | "month";

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(fieldClass, "cursor-pointer appearance-none pr-10")}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} className="bg-surface text-fg">
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted" strokeWidth={1.5} />
    </div>
  );
}

function inWindow(t: TaskDto, w: DueWindow): boolean {
  if (w === "all") return true;
  if (!t.dueAt) return false;
  const due = Date.parse(t.dueAt);
  const now = Date.now();
  if (w === "overdue") return due < now && t.status !== "done";
  const end = dayEndUtc(w === "today" ? todayKey() : addDaysKey(todayKey(), w === "week" ? 6 : 29)).getTime();
  return due >= now - 86_400_000 && due < end;
}

function Priority({ p }: { p: number }) {
  return (
    <span className="flex items-end gap-0.5" role="img" aria-label={`Priority ${PRIORITY_LABELS[p]}`} title={PRIORITY_LABELS[p]}>
      {[4, 3, 2, 1].map((lvl) => (
        <span key={lvl} className={cn("w-[3px] rounded-full", p <= lvl ? "bg-fg" : "bg-fg/15")} style={{ height: 4 + (5 - lvl) * 2 }} />
      ))}
    </span>
  );
}

function useToggle() {
  return useApiMutation(({ id, status }: { id: string; status: TaskStatus }) => api(`/api/tasks/${id}`, { method: "PATCH", body: { status } }), { silent: false });
}

function TaskRow({ t, courses }: { t: TaskDto; courses: CourseDto[] }) {
  const ui = useUI();
  const toggle = useToggle();
  const done = t.status === "done";
  const due = t.dueAt ? relativeDue(t.dueAt) : null;
  const sub = t.subtasks.length ? `${t.subtasks.filter((s) => s.done).length}/${t.subtasks.length}` : null;
  void courses;
  return (
    <motion.li layout variants={fadeUp} initial="hidden" animate="show" exit="exit">
      <div role="button" tabIndex={0} onClick={() => ui.openTask({ task: t })} onKeyDown={(e) => e.key === "Enter" && ui.openTask({ task: t })} className="flex w-full cursor-pointer items-center gap-3 rounded-field px-2 py-3 text-left transition-colors hover:bg-soft">
        <CheckCircle checked={done} label={`Mark ${t.title} ${done ? "not done" : "done"}`} onChange={(n) => toggle.mutate({ id: t.id, status: n ? "done" : "todo" })} />
        <div className={cn("min-w-0 flex-1 transition-opacity", done && "opacity-50")}>
          <p className="truncate text-[15px] font-medium">{t.title}</p>
          <p className="t-callout flex flex-wrap items-center gap-x-2 truncate">
            <span>{t.courseCode || t.project || TASK_LABELS[t.type]}</span>
            {sub && <span className="tnum">· {sub} steps</span>}
            {t.status === "blocked" && <Badge tone="low" className="h-5 px-2 text-[11px]">Blocked</Badge>}
            {t.tags.slice(0, 2).map((x) => <span key={x}>#{x}</span>)}
          </p>
        </div>
        <span className="hidden text-[13px] text-fg-muted tnum sm:block">{t.estimatedHours} h</span>
        <span className="hidden sm:block"><Priority p={t.priority} /></span>
        <span className={cn("flex w-36 items-center justify-end gap-2 whitespace-nowrap text-[13px] tnum", due?.level === "overdue" && !done ? "text-bad-fg" : "text-fg-muted")}>
          {due && !done && <Dot color={LEVEL_COLOR[due.level]} />}
          {due ? (done ? "Done" : due.label) : "No date"}
        </span>
      </div>
    </motion.li>
  );
}

function BoardCard({ t }: { t: TaskDto }) {
  const ui = useUI();
  const due = t.dueAt ? relativeDue(t.dueAt) : null;
  return (
    <motion.div layout whileHover={{ y: -2 }} onClick={() => ui.openTask({ task: t })} className="cursor-grab rounded-tile bg-surface p-4 active:cursor-grabbing">
      <div className="flex items-center justify-between gap-2">
        <span className="t-callout truncate">{t.courseCode || t.project || TASK_LABELS[t.type]}</span>
        <Priority p={t.priority} />
      </div>
      <p className="mt-2 line-clamp-2 text-[14px] font-medium leading-[18px]">{t.title}</p>
      <div className="mt-3 flex items-center justify-between text-[12px] text-fg-muted tnum">
        <span className="flex items-center gap-1.5">{due && <Dot color={LEVEL_COLOR[due.level]} />}{due ? due.label : "No date"}</span>
        <span>{t.estimatedHours} h</span>
      </div>
      {t.status === "blocked" && <Badge tone="low" className="mt-2 h-5 px-2 text-[11px]">Blocked</Badge>}
    </motion.div>
  );
}

function Board({ tasks }: { tasks: TaskDto[] }) {
  const qc = useQueryClient();
  const move = useToggle();
  const [over, setOver] = useState<string | null>(null);
  const cols: { key: "todo" | "in_progress" | "done"; label: string }[] = [
    { key: "todo", label: STATUS_LABELS.todo },
    { key: "in_progress", label: STATUS_LABELS.in_progress },
    { key: "done", label: STATUS_LABELS.done },
  ];
  const colOf = (t: TaskDto) => (t.status === "blocked" ? "in_progress" : t.status);

  function drop(e: React.DragEvent, col: TaskStatus) {
    e.preventDefault();
    setOver(null);
    const id = e.dataTransfer.getData("text/task");
    const t = tasks.find((x) => x.id === id);
    if (!t || colOf(t) === col) return;
    qc.setQueriesData<TaskDto[]>({ queryKey: ["tasks"] }, (old) => old?.map((x) => (x.id === id ? { ...x, status: col } : x)));
    move.mutate({ id, status: col });
  }

  return (
    <div className="grid gap-3 md:grid-cols-3">
      {cols.map((c) => {
        const list = tasks.filter((t) => colOf(t) === c.key);
        return (
          <div
            key={c.key}
            onDragOver={(e) => { e.preventDefault(); setOver(c.key); }}
            onDragLeave={() => setOver((o) => (o === c.key ? null : o))}
            onDrop={(e) => drop(e, c.key)}
            className={cn("min-h-[260px] rounded-card bg-muted/70 p-3 transition-shadow", over === c.key && "ring-2 ring-accent")}
          >
            <div className="flex items-center justify-between px-2 py-2">
              <h3 className="t-headline">{c.label}</h3>
              <span className="font-mono text-[12px] text-fg-muted tnum">{list.length}</span>
            </div>
            <div className="space-y-2">
              <AnimatePresence initial={false}>
                {list.map((t) => (
                  <div key={t.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/task", t.id)}>
                    <BoardCard t={t} />
                  </div>
                ))}
              </AnimatePresence>
              {list.length === 0 && <p className="t-callout px-2 py-6">Drop a task here.</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function TasksView({ initialTasks, initialCourses }: { initialTasks: TaskDto[]; initialCourses: CourseDto[] }) {
  const ui = useUI();
  const [view, setView] = useState<"list" | "board">("list");
  const [q, setQ] = useState("");
  const [courseId, setCourseId] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [window_, setWindow] = useState<DueWindow>("all");
  const courses = useCourses(initialCourses);
  const tasksQ = useTasks({ q: q || undefined, courseId: courseId || undefined, type: type || undefined, status: status || undefined }, initialTasks);
  const tasks = useMemo(() => (tasksQ.data ?? []).filter((t) => inWindow(t, window_)), [tasksQ.data, window_]);
  const open = tasks.filter((t) => t.status !== "done");
  const done = tasks.filter((t) => t.status === "done");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="t-caption">Tasks</p>
          <h1 className="t-large mt-2">What needs doing.</h1>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/import" className={buttonClass("soft", "sm")}><Upload className="size-3.5" strokeWidth={1.75} />Import</Link>
          <div role="tablist" className="flex rounded-pill bg-muted/70 p-1">
            {([["list", List, "List"], ["board", KanbanSquare, "Board"]] as const).map(([v, Icon, label]) => (
              <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} className={cn("flex h-8 items-center gap-1.5 rounded-pill px-3.5 text-[13px] font-medium", view === v ? "bg-accent text-accent-ink" : "text-fg-muted")}>
                <Icon className="size-3.5" strokeWidth={1.75} />{label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <Card className="p-4 sm:p-5">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <label className="relative sm:col-span-2 lg:col-span-1">
            <span className="sr-only">Search tasks</span>
            <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-fg-muted" strokeWidth={1.5} />
            <input id="global-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search  ( / )" className={cn(fieldClass, "pl-10")} />
          </label>
          <FilterSelect
            label="Module"
            value={courseId}
            onChange={setCourseId}
            options={[
              { value: "", label: "All modules" },
              ...(courses.data ?? []).map((c) => ({ value: c.id, label: c.code || c.name })),
            ]}
          />
          <FilterSelect
            label="Type"
            value={type}
            onChange={setType}
            options={[{ value: "", label: "All types" }, ...TASK_TYPES.map((t) => ({ value: t, label: TASK_LABELS[t] }))]}
          />
          <FilterSelect
            label="Status"
            value={status}
            onChange={setStatus}
            options={[{ value: "", label: "Any status" }, ...TASK_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))]}
          />
          <FilterSelect
            label="Due window"
            value={window_}
            onChange={(value) => setWindow(value as DueWindow)}
            options={[
              { value: "all", label: "Any due date" },
              { value: "overdue", label: "Overdue" },
              { value: "today", label: "Due today" },
              { value: "week", label: "Next 7 days" },
              { value: "month", label: "Next 30 days" },
            ]}
          />
        </div>

        <div className="mt-5">
          {tasksQ.isLoading ? (
            <div className="space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
          ) : tasks.length === 0 ? (
            <EmptyState text="No tasks match. Try clearing a filter, or add one." action={<Button variant="soft" size="sm" onClick={() => ui.openTask()}>New task</Button>} />
          ) : view === "board" ? (
            <Board tasks={tasks} />
          ) : (
            <>
              <ul className="divide-y divide-line">
                <AnimatePresence initial={false}>{open.map((t) => <TaskRow key={t.id} t={t} courses={courses.data ?? []} />)}</AnimatePresence>
              </ul>
              {done.length > 0 && (
                <>
                  <p className="t-caption mb-1 mt-6">Done · {done.length}</p>
                  <ul className="divide-y divide-line">
                    <AnimatePresence initial={false}>{done.map((t) => <TaskRow key={t.id} t={t} courses={courses.data ?? []} />)}</AnimatePresence>
                  </ul>
                </>
              )}
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
