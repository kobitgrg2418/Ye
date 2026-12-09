"use client";

import { useEffect } from "react";
import { FormProvider } from "react-hook-form";
import { toast } from "sonner";
import { api } from "@/lib/api/client";
import { EVENT_LABELS, EVENT_TYPES } from "@/lib/constants";
import { applyApiError } from "@/lib/form-errors";
import { useCourses, useInvalidateData } from "@/lib/hooks";
import type { EventDto, OccurrenceDto } from "@/lib/types";
import { weekdayOfKey, localDateKey } from "@/lib/time";
import { eventSchema, type EventInput } from "@/lib/validators/event";
import { useZodForm } from "@/components/form/use-zod-form";
import { FormDate, FormDateTime, FormInput, FormSelect, FormTextarea, FormWeekdays, SubmitButton } from "@/components/form/fields";
import { Button } from "@/components/ui/button";
import { useModalDirty } from "@/components/ui/modal";

export function eventToInput(e: EventDto): EventInput {
  return {
    title: e.title,
    type: e.type,
    startsAt: e.startsAt,
    endsAt: e.endsAt,
    location: e.location,
    notes: e.notes,
    courseId: e.courseId,
    taskId: e.taskId,
    recurrence: { type: e.recurrenceType, days: e.recurrenceDays, until: e.recurrenceUntil },
  };
}

export function emptyEvent(startsAt: string, endsAt: string): EventInput {
  return {
    title: "",
    type: "personal",
    startsAt,
    endsAt,
    location: "",
    notes: "",
    courseId: null,
    taskId: null,
    recurrence: { type: "none", days: [], until: null },
  };
}

export function EventForm({ event, defaults, onDone }: { event?: EventDto | OccurrenceDto; defaults?: Partial<EventInput>; onDone: () => void }) {
  const courses = useCourses();
  const invalidate = useInvalidateData();
  const now = new Date();
  now.setMinutes(0, 0, 0);
  const base = event ? eventToInput(event) : emptyEvent(new Date(now.getTime() + 3_600_000).toISOString(), new Date(now.getTime() + 7_200_000).toISOString());
  const form = useZodForm<EventInput>(eventSchema, { ...base, ...defaults });
  const { isSubmitting, isDirty } = form.formState;
  useModalDirty(isDirty);

  const recType = form.watch("recurrence.type");
  const startsAt = form.watch("startsAt");
  useEffect(() => {
    if (recType === "weekly" && form.getValues("recurrence.days").length === 0 && startsAt) {
      form.setValue("recurrence.days", [weekdayOfKey(localDateKey(startsAt))]);
    }
  }, [recType, startsAt, form]);

  const submit = form.handleSubmit(async (values) => {
    try {
      await api(event ? `/api/events/${event.id}` : "/api/events", { method: event ? "PATCH" : "POST", body: values });
      toast.success(event ? "Event updated" : "Event added");
      form.reset(values);
      void invalidate();
      onDone();
    } catch (err) {
      applyApiError(err, form);
    }
  });

  async function remove() {
    if (!event) return;
    const series = event.recurrenceType !== "none";
    if (!window.confirm(series ? `Delete the whole series “${event.title}”?` : `Delete “${event.title}”?`)) return;
    await api(`/api/events/${event.id}`, { method: "DELETE" });
    toast.success("Event deleted");
    void invalidate();
    form.reset();
    onDone();
  }

  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {event && event.recurrenceType !== "none" && <p className="t-callout rounded-field bg-muted/70 px-3 py-2">You&apos;re editing the whole repeating series.</p>}
        <FormInput name="title" label="Title" placeholder="e.g. Networking lab" autoFocus />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormSelect name="type" label="Type" options={EVENT_TYPES.map((t) => ({ value: t, label: EVENT_LABELS[t] }))} />
          <FormSelect name="courseId" label="Module" nullable placeholder="No module" options={(courses.data ?? []).map((c) => ({ value: c.id, label: `${c.code} ${c.name}`.trim() }))} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormDateTime name="startsAt" label="Starts" />
          <FormDateTime name="endsAt" label="Ends" />
        </div>
        <FormInput name="location" label="Location" placeholder="Room, office or link" />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormSelect
            name="recurrence.type"
            label="Repeats"
            options={[
              { value: "none", label: "Does not repeat" },
              { value: "daily", label: "Every day" },
              { value: "weekly", label: "Weekly on…" },
            ]}
          />
          {recType !== "none" && <FormDate name="recurrence.until" label="Repeat until" hint="Leave empty to repeat forever" />}
        </div>
        {recType === "weekly" && <FormWeekdays name="recurrence.days" label="On these days" />}
        <FormTextarea name="notes" label="Notes" />
        <div className="flex items-center justify-between gap-3 pt-2">
          {event ? (
            <Button type="button" variant="danger" onClick={remove}>
              Delete
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="soft" onClick={onDone}>
              Cancel
            </Button>
            <SubmitButton submitting={isSubmitting}>{event ? "Save changes" : "Add event"}</SubmitButton>
          </div>
        </div>
      </form>
    </FormProvider>
  );
}
