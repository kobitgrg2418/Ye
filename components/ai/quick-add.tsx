"use client";

import { useState } from "react";
import { FormProvider } from "react-hook-form";
import { Sparkles } from "lucide-react";
import { api } from "@/lib/api/client";
import { applyApiError } from "@/lib/form-errors";
import type { Prefill } from "@/lib/types";
import { quickAddSchema, type QuickAddInput } from "@/lib/validators/quick-add";
import { useZodForm } from "@/components/form/use-zod-form";
import { FormInput, SubmitButton } from "@/components/form/fields";
import { Modal, useModalClose } from "@/components/ui/modal";
import { TaskForm } from "@/components/tasks/task-form";
import { EventForm } from "@/components/calendar/event-form";

function Body() {
  const close = useModalClose();
  const [prefill, setPrefill] = useState<Prefill | null>(null);
  const form = useZodForm<QuickAddInput>(quickAddSchema, { text: "" });

  const submit = form.handleSubmit(async ({ text }) => {
    try {
      const res = await api<{ prefill: Prefill }>("/api/ai/parse-task", { body: { text } });
      setPrefill(res.prefill);
    } catch (err) {
      applyApiError(err, form);
    }
  });

  if (prefill?.kind === "task") return <TaskForm defaults={prefill.task} onDone={close} />;
  if (prefill?.kind === "event") return <EventForm defaults={prefill.event} onDone={close} />;

  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <FormInput name="text" label="What do you need to do?" placeholder="submit networking report Friday 5pm, about 4 hours" autoFocus />
        <p className="t-callout">You&apos;ll review and edit the result before anything is saved.</p>
        <div className="flex justify-end">
          <SubmitButton submitting={form.formState.isSubmitting} variant="accent">
            <Sparkles className="size-4" strokeWidth={1.75} />
            Parse
          </SubmitButton>
        </div>
      </form>
    </FormProvider>
  );
}

export function QuickAddDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Quick add" description="Describe it in a sentence. Dates like “tomorrow” or “next Sunday” are resolved for you.">
      {open && <Body />}
    </Modal>
  );
}
