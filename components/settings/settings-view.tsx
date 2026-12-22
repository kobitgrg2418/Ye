"use client";

import { FormProvider } from "react-hook-form";
import { useTheme } from "next-themes";
import { useHydrated } from "@/lib/use-hydrated";
import { toast } from "sonner";
import { api } from "@/lib/api/client";
import { applyApiError } from "@/lib/form-errors";
import { useAiHealth, useInvalidateData, useSettings } from "@/lib/hooks";
import type { SettingsDto } from "@/lib/types";
import { settingsSchema, type SettingsInput } from "@/lib/validators/settings";
import { cn } from "@/lib/utils";
import { useZodForm } from "@/components/form/use-zod-form";
import { FormInput, FormTextarea, SubmitButton } from "@/components/form/fields";
import Link from "next/link";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { AiStatus } from "@/components/layout/ai-status";

function SettingsForm({ settings }: { settings: SettingsDto }) {
  const invalidate = useInvalidateData();
  const form = useZodForm<SettingsInput>(settingsSchema, settings);
  const submit = form.handleSubmit(async (v) => {
    try {
      await api("/api/settings", { method: "PUT", body: v });
      toast.success("Settings saved");
      form.reset(v);
      void invalidate();
    } catch (err) {
      applyApiError(err, form);
    }
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate className="mt-6 space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormInput name="userName" label="Your name" />
          <FormInput name="company" label="Internship company" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormInput name="workStart" label="Day starts" type="time" hint="The AI never schedules before this." />
          <FormInput name="workEnd" label="Day ends" type="time" hint="Or after this. At least 4 hours wide." />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormInput name="breakMinutes" label="Break length (minutes)" number step="1" />
          <FormInput name="breakEveryMinutes" label="Break after (minutes of focus)" number step="5" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormInput name="model" label="Ollama model" placeholder="llama3.1:8b" hint="Try qwen2.5:7b. Pull it first with ollama pull." />
          <FormInput name="timezone" label="Timezone" readOnly hint="Set APP_TIMEZONE in .env.local to change it." />
        </div>
        <FormTextarea name="weeklyLearningGoal" label="Weekly learning goal" rows={2} />
        <div className="flex justify-end"><SubmitButton submitting={form.formState.isSubmitting}>Save settings</SubmitButton></div>
      </form>
    </FormProvider>
  );
}

export function SettingsView({ initial }: { initial: SettingsDto }) {
  const { data } = useSettings(initial);
  const health = useAiHealth();
  const { theme: storedTheme, setTheme } = useTheme();
  const hydrated = useHydrated();
  const theme = hydrated ? storedTheme : undefined;
  const h = health.data;
  const modes = ["light", "dark", "system"] as const;

  return (
    <div className="space-y-3">
      <div>
        <p className="t-caption">Settings</p>
        <h1 className="t-large mt-2">Make it yours.</h1>
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader title="Planning" subtitle="Used by every AI plan and the workload meter." />
          <SettingsForm key={JSON.stringify(data ?? initial)} settings={data ?? initial} />
        </Card>
        <div className="space-y-3 lg:col-span-4">
          <Card tone="muted">
            <CardHeader title="AI status" action={<AiStatus />} />
            <p className="t-callout mt-3">{h?.message ?? "Checking…"}</p>
            {h && h.status !== "online" && h.fix && (
              <pre className="mt-3 overflow-x-auto rounded-field bg-ink px-4 py-3 font-mono text-[13px] text-ink-fg">{h.fix}</pre>
            )}
            {h?.status === "online" && <p className="t-callout mt-2">Model: <span className="font-mono">{h.model}</span></p>}
            <Button variant="soft" size="sm" className="mt-4" onClick={() => void health.refetch()}>Check again</Button>
          </Card>
          <Card>
            <CardHeader title="Bulk import" subtitle="Upload tasks, events, modules, assessments or work logs from CSV or JSON." />
            <Link href="/import" className={buttonClass("soft", "sm", "mt-4")}>Open import</Link>
          </Card>
          <Card>
            <CardHeader title="Appearance" />
            <div role="radiogroup" aria-label="Theme" className="mt-4 flex gap-1 rounded-pill bg-muted/70 p-1">
              {modes.map((m) => (
                <button key={m} role="radio" aria-checked={theme === m} onClick={() => setTheme(m)} className={cn("h-8 flex-1 rounded-pill text-[13px] font-medium capitalize", theme === m ? "bg-accent text-accent-ink" : "text-fg-muted")}>{m}</button>
              ))}
            </div>
            <p className="t-callout mt-4">Shortcuts: N new task, C chat, / search, Ctrl K command palette.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
