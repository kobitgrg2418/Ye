"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { FormProvider, useFieldArray } from "react-hook-form";
import { Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api/client";
import { PRIORITY_LABELS, STATUS_LABELS, TASK_LABELS, TASK_STATUSES, TASK_TYPES } from "@/lib/constants";
import { applyApiError } from "@/lib/form-errors";
import { useCourses, useInvalidateData } from "@/lib/hooks";
import { collapse } from "@/lib/motion";
import type { TaskDto } from "@/lib/types";
import { taskSchema, type TaskInput } from "@/lib/validators/task";
import { useZodForm } from "@/components/form/use-zod-form";
import { FormDateTime, FormInput, FormSegmented, FormSelect, FormTags, FormTextarea, SubmitButton } from "@/components/form/fields";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tooltip";
import { useModalDirty } from "@/components/ui/modal";
import { useUI } from "@/components/layout/ui-context";
import { fieldClass } from "@/components/form/fields";

export const emptyTask: TaskInput = {
  title: "",
  description: "",
  type: "assignment",
  courseId: null,
  project: "",
  startAt: null,
  dueAt: null,
  estimatedHours: 1,
  priority: 3,
  status: "todo",
  subtasks: [],
  tags: [],
};

export function taskToInput(t: TaskDto): TaskInput {
  return {
    title: t.title,
    description: t.description,
    type: t.type,
    courseId: t.courseId,
    project: t.project,
    startAt: t.startAt,
    dueAt: t.dueAt,
    estimatedHours: t.estimatedHours,
    priority: t.priority,
    status: t.status,
    tags: t.tags,
    subtasks: t.subtasks.map((s) => ({ id: s.id, title: s.title, done: s.done, estimatedHours: s.estimatedHours })),
  };
}

export function TaskForm({ task, defaults, onDone }: { task?: TaskDto; defaults?: Partial<TaskInput>; onDone: () => void }) {
  const ui = useUI();
  const courses = useCourses();
  const invalidate = useInvalidateData();
  const form = useZodForm<TaskInput>(taskSchema, { ...emptyTask, ...(task ? taskToInput(task) : {}), ...defaults });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "subtasks" });
  const [breaking, setBreaking] = useState(false);
  const { isSubmitting, isDirty } = form.formState;
  useModalDirty(isDirty);

  const submit = form.handleSubmit(async (values) => {
    try {
      await api(task ? `/api/tasks/${task.id}` : "/api/tasks", { method: task ? "PUT" : "POST", body: values });
      toast.success(task ? "Task updated" : "Task added");
      form.reset(values);
      void invalidate();
      onDone();
    } catch (err) {
      applyApiError(err, form);
    }
  });

  async function breakDown() {
    if (!task) return;
    setBreaking(true);
    try {
      const res = await api<{ subtasks: { title: string; done: boolean; estimatedHours: number }[] }>("/api/ai/breakdown", { body: { taskId: task.id } });
      res.subtasks.forEach((s) => append(s));
      toast.success(`Added ${res.subtasks.length} suggested subtasks. Review them, then save.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't break that down.");
    } finally {
      setBreaking(false);
    }
  }

  async function remove_() {
    if (!task || !window.confirm(`Delete “${task.title}”?`)) return;
    await api(`/api/tasks/${task.id}`, { method: "DELETE" });
    toast.success("Task deleted");
    void invalidate();
    form.reset();
    onDone();
  }

  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <FormInput name="title" label="Title" placeholder="e.g. Networking report" autoFocus />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormSelect name="type" label="Type" options={TASK_TYPES.map((t) => ({ value: t, label: TASK_LABELS[t] }))} />
          <FormSelect name="courseId" label="Module" nullable placeholder="No module" options={(courses.data ?? []).map((c) => ({ value: c.id, label: `${c.code} ${c.name}`.trim() }))} />
        </div>
        <FormInput name="project" label="Project or ticket group" placeholder="Optional, e.g. Admin portal" />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormDateTime name="startAt" label="Start" nullable />
          <FormDateTime name="dueAt" label="Due" nullable />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormInput name="estimatedHours" label="Estimated hours" number step="0.25" hint="Between 0.25 and 40" />
          <FormSelect name="status" label="Status" options={TASK_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))} />
        </div>
        <FormSegmented name="priority" label="Priority" options={[1, 2, 3, 4].map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))} />
        <FormTags name="tags" label="Tags" />
        <FormTextarea name="description" label="Description" placeholder="Notes, links, marking criteria…" />

        <fieldset className="space-y-2">
          <div className="flex items-center justify-between">
            <legend className="text-[13px] font-medium">Subtasks</legend>
            {task && (
              <Tip label={ui.aiReason} disabled={ui.aiReady}>
                <span>
                  <Button type="button" variant="soft" size="sm" loading={breaking} disabled={!ui.aiReady} onClick={breakDown}>
                    <Sparkles className="size-3.5" strokeWidth={1.75} />
                    Break down with AI
                  </Button>
                </span>
              </Tip>
            )}
          </div>
          <AnimatePresence initial={false}>
            {fields.map((f, i) => (
              <motion.div key={f.id} variants={collapse} initial="hidden" animate="show" exit="exit" className="overflow-hidden">
                <div className="flex items-start gap-2 py-1">
                  <input type="checkbox" aria-label={`Subtask ${i + 1} done`} className="mt-3 size-4 accent-[var(--ink)]" {...form.register(`subtasks.${i}.done`)} />
                  <div className="min-w-0 flex-1">
                    <input aria-label={`Subtask ${i + 1} title`} aria-invalid={!!form.formState.errors.subtasks?.[i]?.title} placeholder="Describe the step" className={fieldClass} {...form.register(`subtasks.${i}.title`)} />
                    {form.formState.errors.subtasks?.[i]?.title && <p role="alert" className="mt-1 text-[11px] text-bad-fg">{form.formState.errors.subtasks[i]?.title?.message}</p>}
                  </div>
                  <input aria-label={`Subtask ${i + 1} hours`} type="number" step="0.25" className={`${fieldClass} !w-20`} {...form.register(`subtasks.${i}.estimatedHours`, { valueAsNumber: true })} />
                  <Button type="button" variant="ghost" size="icon" aria-label="Remove subtask" onClick={() => remove(i)}>
                    <Trash2 className="size-4" strokeWidth={1.5} />
                  </Button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
          <Button type="button" variant="ghost" size="sm" onClick={() => append({ title: "", done: false, estimatedHours: 0.5 })}>
            <Plus className="size-3.5" /> Add subtask
          </Button>
        </fieldset>

        <div className="flex items-center justify-between gap-3 pt-2">
          {task ? (
            <Button type="button" variant="danger" onClick={remove_}>
              Delete
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="soft" onClick={onDone}>
              Cancel
            </Button>
            <SubmitButton submitting={isSubmitting}>{task ? "Save changes" : "Add task"}</SubmitButton>
          </div>
        </div>
      </form>
    </FormProvider>
  );
}
