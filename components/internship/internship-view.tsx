"use client";

import { useMemo, useState } from "react";
import { FormProvider } from "react-hook-form";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api/client";
import { WEEKDAYS } from "@/lib/constants";
import { applyApiError } from "@/lib/form-errors";
import { useApiMutation, useEvents, useInvalidateData, useSettings, useTasks, useWorkLogs } from "@/lib/hooks";
import { addDaysKey, dayEndUtc, dayStartUtc, formatLocal, localTime, relativeDue, todayKey } from "@/lib/time";
import type { SettingsDto, WorkLogDto } from "@/lib/types";
import { learningGoalSchema, type LearningGoalInput } from "@/lib/validators/settings";
import { workLogSchema, type WorkLogInput } from "@/lib/validators/worklog";
import { useZodForm } from "@/components/form/use-zod-form";
import { FormInput, FormTextarea, SubmitButton, fieldClass } from "@/components/form/fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { CheckCircle } from "@/components/ui/check-circle";
import { Stagger, StaggerItem } from "@/components/motion/fade-up";
import { useUI } from "@/components/layout/ui-context";
import { cn } from "@/lib/utils";

function LearningGoal({ settings }: { settings: SettingsDto }) {
  const invalidate = useInvalidateData();
  const form = useZodForm<LearningGoalInput>(learningGoalSchema, { weeklyLearningGoal: settings.weeklyLearningGoal });
  const submit = form.handleSubmit(async (v) => {
    try {
      await api("/api/settings", { method: "PUT", body: { ...settings, weeklyLearningGoal: v.weeklyLearningGoal } });
      toast.success("Learning goal saved");
      form.reset(v);
      void invalidate();
    } catch (err) {
      applyApiError(err, form);
    }
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate className="mt-4 space-y-3">
        <FormTextarea name="weeklyLearningGoal" label="This week I want to learn…" rows={3} />
        <div className="flex justify-end"><SubmitButton submitting={form.formState.isSubmitting}>Save goal</SubmitButton></div>
      </form>
    </FormProvider>
  );
}

function WorkLogForm({ date, log }: { date: string; log?: WorkLogDto }) {
  const invalidate = useInvalidateData();
  const form = useZodForm<WorkLogInput>(workLogSchema, { date, summary: log?.summary ?? "", blockers: log?.blockers ?? "", hours: log?.hours ?? 6 });
  const submit = form.handleSubmit(async (v) => {
    try {
      await api("/api/worklogs", { body: v });
      toast.success("Work log saved");
      form.reset(v);
      void invalidate();
    } catch (err) {
      applyApiError(err, form);
    }
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <FormTextarea name="summary" label="What I did" placeholder="Fixed the pagination bug, wrote tests…" rows={3} />
        <FormTextarea name="blockers" label="Blockers" placeholder="Waiting on access, unclear requirement…" rows={2} />
        <div className="flex items-end justify-between gap-4">
          <FormInput name="hours" label="Hours worked" number step="0.5" className="w-36" />
          <SubmitButton submitting={form.formState.isSubmitting}>{log ? "Update log" : "Save log"}</SubmitButton>
        </div>
      </form>
    </FormProvider>
  );
}

export function InternshipView() {
  const ui = useUI();
  const today = todayKey();
  const { data: settings } = useSettings();
  const tickets = useTasks({ type: "internship_task" });
  const events = useEvents(dayStartUtc(today).toISOString(), dayEndUtc(addDaysKey(today, 6)).toISOString());
  const logs = useWorkLogs(addDaysKey(today, -30), today);
  const toggle = useApiMutation(({ id, done }: { id: string; done: boolean }) => api(`/api/tasks/${id}`, { method: "PATCH", body: { status: done ? "done" : "todo" } }));
  const [date, setDate] = useState(today);

  const shifts = useMemo(() => (events.data?.occurrences ?? []).filter((o) => o.type === "internship_shift").slice(0, 7), [events.data]);
  const pattern = shifts[0]?.recurrenceType === "weekly" ? `${shifts[0].recurrenceDays.map((d) => WEEKDAYS[d]).join(", ")} · ${localTime(shifts[0].start)}-${localTime(shifts[0].end)}` : shifts[0] ? "Daily" : "No shift set";
  const log = logs.data?.find((l) => l.date === date);
  const open = (tickets.data ?? []).filter((t) => t.status !== "done");
  const done = (tickets.data ?? []).filter((t) => t.status === "done");

  return (
    <div className="space-y-6">
      <div>
        <p className="t-caption">Internship</p>
        <h1 className="t-large mt-2">{(settings?.company ?? "").replace(/[.\s]+$/, "") || "Your internship"}.</h1>
        <p className="t-callout mt-2">Shift: {pattern}</p>
      </div>

      <Stagger className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <StaggerItem className="lg:col-span-5">
          <Card className="h-full">
            <CardHeader title="Upcoming shifts" subtitle="Fixed. Tickets can be planned inside them." />
            <ul className="mt-4 divide-y divide-line">
              {shifts.map((s) => (
                <li key={s.occurrenceId} className="flex items-center justify-between py-3 text-[14px]">
                  <span className="font-medium">{formatLocal(s.start, "EEEE d MMM")}</span>
                  <span className="font-mono text-[12px] text-fg-muted tnum">{localTime(s.start)}-{localTime(s.end)}</span>
                </li>
              ))}
              {shifts.length === 0 && <li className="t-callout py-4">No shifts in the next 7 days. Add an “Internship shift” event on the calendar.</li>}
            </ul>
          </Card>
        </StaggerItem>

        <StaggerItem className="lg:col-span-7">
          <Card tone="muted" className="h-full">
            <CardHeader title="Weekly learning goal" subtitle="One thing to get better at this week." />
            {settings && <LearningGoal key={settings.weeklyLearningGoal} settings={settings} />}
          </Card>
        </StaggerItem>

        <StaggerItem className="lg:col-span-6">
          <Card className="h-full">
            <CardHeader title="Tickets" subtitle={`${open.length} open · ${done.length} done`} action={<Button variant="soft" size="sm" onClick={() => ui.openTask({ defaults: { type: "internship_task", project: "" } })}><Plus className="size-3.5" /> Add ticket</Button>} />
            {tickets.data && tickets.data.length === 0 ? (
              <EmptyState text="No tickets yet." />
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {[...open, ...done].map((t) => {
                  const due = t.dueAt ? relativeDue(t.dueAt) : null;
                  return (
                    <li key={t.id} className="flex items-center gap-3 py-3">
                      <CheckCircle checked={t.status === "done"} label={`Mark ${t.title} ${t.status === "done" ? "open" : "done"}`} onChange={(n) => toggle.mutate({ id: t.id, done: n })} />
                      <button onClick={() => ui.openTask({ task: t })} className={cn("min-w-0 flex-1 text-left", t.status === "done" && "opacity-50")}>
                        <span className="block truncate text-[14px] font-medium">{t.title}</span>
                        <span className="t-callout">{t.project || "Ticket"} · {t.estimatedHours} h</span>
                      </button>
                      {t.status === "blocked" && <Badge tone="low">Blocked</Badge>}
                      {due && t.status !== "done" && <span className={cn("text-[12px] tnum", due.level === "overdue" ? "text-bad-fg" : "text-fg-muted")}>{due.level === "overdue" ? "Overdue" : due.label}</span>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </StaggerItem>

        <StaggerItem className="lg:col-span-6">
          <Card className="h-full">
            <CardHeader title="Daily work log" subtitle="What you did, and what's in the way." />
            <div className="mt-4">
              <label className="mb-1.5 block text-[13px] font-medium" htmlFor="log-date">Day</label>
              <input id="log-date" type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} className={cn(fieldClass, "mb-4 w-48")} />
              <WorkLogForm key={`${date}-${log?.id ?? "new"}-${log?.summary.length ?? 0}`} date={date} log={log} />
            </div>
            {logs.data && logs.data.length > 0 && (
              <>
                <div className="divider my-5" />
                <p className="t-caption mb-2">Recent logs</p>
                <ul className="space-y-1">
                  {logs.data.slice(0, 6).map((l) => (
                    <li key={l.id}>
                      <button onClick={() => setDate(l.date)} className={cn("flex w-full items-center justify-between gap-3 rounded-field px-3 py-2 text-left hover:bg-soft", l.date === date && "bg-soft")}>
                        <span className="min-w-0"><span className="block text-[13px] font-medium">{formatLocal(`${l.date}T06:00:00Z`, "EEE d MMM")}</span><span className="t-callout block truncate">{l.summary}</span></span>
                        <span className="font-mono text-[12px] text-fg-muted tnum">{l.hours} h</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>
        </StaggerItem>
      </Stagger>
    </div>
  );
}
