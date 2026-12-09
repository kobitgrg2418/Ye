"use client";

import { useState } from "react";
import { FormProvider, useFieldArray } from "react-hook-form";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api/client";
import { ASSESSMENT_KINDS, WEEKDAYS } from "@/lib/constants";
import { applyApiError } from "@/lib/form-errors";
import { useInvalidateData } from "@/lib/hooks";
import type { AssessmentDto, CourseDto } from "@/lib/types";
import { titleCase } from "@/lib/utils";
import { assessmentSchema, courseSchema, type AssessmentInput, type CourseInput } from "@/lib/validators/course";
import { useZodForm } from "@/components/form/use-zod-form";
import { fieldClass, FormDateTime, FormInput, FormSelect, SubmitButton } from "@/components/form/fields";
import { Button } from "@/components/ui/button";
import { Modal, useModalClose, useModalDirty } from "@/components/ui/modal";

function CourseBody({ course }: { course?: CourseDto }) {
  const close = useModalClose();
  const invalidate = useInvalidateData();
  const form = useZodForm<CourseInput>(courseSchema, {
    name: course?.name ?? "",
    code: course?.code ?? "",
    lecturer: course?.lecturer ?? "",
    slots: course?.slots.map((s) => ({ weekday: s.weekday, start: s.start, end: s.end, kind: s.kind, room: s.room })) ?? [],
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "slots" });
  useModalDirty(form.formState.isDirty);
  const errs = form.formState.errors.slots;

  const submit = form.handleSubmit(async (values) => {
    try {
      await api(course ? `/api/courses/${course.id}` : "/api/courses", { method: course ? "PUT" : "POST", body: values });
      toast.success(course ? "Module updated" : "Module added");
      form.reset(values);
      void invalidate();
      close();
    } catch (err) {
      applyApiError(err, form);
    }
  });

  async function del() {
    if (!course || !window.confirm(`Delete ${course.name}, its timetable and assessments?`)) return;
    await api(`/api/courses/${course.id}`, { method: "DELETE" });
    toast.success("Module deleted");
    void invalidate();
    form.reset();
    close();
  }

  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <FormInput name="name" label="Module name" placeholder="Advanced Web Development" autoFocus />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormInput name="code" label="Code" placeholder="CS6101" />
          <FormInput name="lecturer" label="Lecturer" placeholder="Mr. Sharma" />
        </div>
        <fieldset className="space-y-2">
          <legend className="text-[13px] font-medium">Weekly timetable</legend>
          {fields.map((f, i) => (
            <div key={f.id} className="grid grid-cols-2 gap-2 rounded-tile bg-soft p-3 sm:grid-cols-[1fr_1fr_1fr_1fr_auto]">
              <select aria-label="Weekday" className={fieldClass} {...form.register(`slots.${i}.weekday`, { valueAsNumber: true })}>
                {WEEKDAYS.map((d, n) => <option key={d} value={n}>{d}</option>)}
              </select>
              <input aria-label="Start time" type="time" className={fieldClass} aria-invalid={!!errs?.[i]?.start} {...form.register(`slots.${i}.start`)} />
              <input aria-label="End time" type="time" className={fieldClass} aria-invalid={!!errs?.[i]?.end} {...form.register(`slots.${i}.end`)} />
              <select aria-label="Kind" className={fieldClass} {...form.register(`slots.${i}.kind`)}>
                <option value="class">Class</option>
                <option value="lab">Lab</option>
              </select>
              <Button type="button" variant="ghost" size="icon" aria-label="Remove slot" onClick={() => remove(i)}><Trash2 className="size-4" strokeWidth={1.5} /></Button>
              <input aria-label="Room" placeholder="Room" className={`${fieldClass} col-span-2 sm:col-span-4`} {...form.register(`slots.${i}.room`)} />
              {(errs?.[i]?.start?.message || errs?.[i]?.end?.message) && <p role="alert" className="col-span-full text-[11px] text-bad-fg">{errs?.[i]?.end?.message ?? errs?.[i]?.start?.message}</p>}
            </div>
          ))}
          <Button type="button" variant="ghost" size="sm" onClick={() => append({ weekday: 0, start: "07:00", end: "08:30", kind: "class", room: "" })}><Plus className="size-3.5" /> Add a slot</Button>
        </fieldset>
        <div className="flex items-center justify-between pt-2">
          {course ? <Button type="button" variant="danger" onClick={del}>Delete</Button> : <span />}
          <div className="flex gap-2">
            <Button type="button" variant="soft" onClick={close}>Cancel</Button>
            <SubmitButton submitting={form.formState.isSubmitting}>{course ? "Save changes" : "Add module"}</SubmitButton>
          </div>
        </div>
      </form>
    </FormProvider>
  );
}

export function CourseDialog({ open, course, onClose }: { open: boolean; course?: CourseDto; onClose: () => void }) {
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title={course ? "Edit module" : "New module"} description="The weekly timetable becomes repeating calendar events.">
      {open && <CourseBody key={course?.id ?? "new"} course={course} />}
    </Modal>
  );
}

function AssessmentBody({ courseId, assessment }: { courseId: string; assessment?: AssessmentDto }) {
  const close = useModalClose();
  const invalidate = useInvalidateData();
  const [defaultDue] = useState(() => new Date(Date.now() + 14 * 86_400_000).toISOString());
  const form = useZodForm<AssessmentInput>(assessmentSchema, {
    courseId,
    title: assessment?.title ?? "",
    kind: (assessment?.kind as AssessmentInput["kind"]) ?? "assignment",
    weight: assessment?.weight ?? 20,
    dueAt: assessment?.dueAt ?? defaultDue,
    score: assessment?.score ?? null,
    done: assessment?.done ?? false,
  });
  useModalDirty(form.formState.isDirty);

  const submit = form.handleSubmit(async (values) => {
    try {
      await api(assessment ? `/api/assessments/${assessment.id}` : "/api/assessments", { method: assessment ? "PUT" : "POST", body: values });
      toast.success("Assessment saved");
      form.reset(values);
      void invalidate();
      close();
    } catch (err) {
      applyApiError(err, form);
    }
  });

  async function del() {
    if (!assessment || !window.confirm("Delete this assessment?")) return;
    await api(`/api/assessments/${assessment.id}`, { method: "DELETE" });
    void invalidate();
    form.reset();
    close();
  }

  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <FormInput name="title" label="Title" placeholder="Coursework 1" autoFocus />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormSelect name="kind" label="Kind" options={ASSESSMENT_KINDS.map((k) => ({ value: k, label: titleCase(k) }))} />
          <FormInput name="weight" label="Weight (%)" number step="1" />
        </div>
        <FormDateTime name="dueAt" label="Deadline" />
        <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" className="size-4 accent-[var(--ink)]" {...form.register("done")} /> Submitted</label>
        <div className="flex items-center justify-between pt-2">
          {assessment ? <Button type="button" variant="danger" onClick={del}>Delete</Button> : <span />}
          <div className="flex gap-2">
            <Button type="button" variant="soft" onClick={close}>Cancel</Button>
            <SubmitButton submitting={form.formState.isSubmitting}>Save</SubmitButton>
          </div>
        </div>
      </form>
    </FormProvider>
  );
}

export function AssessmentDialog({ state, onClose }: { state: { courseId: string; assessment?: AssessmentDto } | null; onClose: () => void }) {
  return (
    <Modal open={!!state} onOpenChange={(o) => !o && onClose()} title={state?.assessment ? "Edit assessment" : "New assessment"} size="sm">
      {state && <AssessmentBody key={state.assessment?.id ?? "new"} courseId={state.courseId} assessment={state.assessment} />}
    </Modal>
  );
}
