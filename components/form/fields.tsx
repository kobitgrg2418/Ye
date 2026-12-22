"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, Loader2, X } from "lucide-react";
import { Controller, get, useFormContext } from "react-hook-form";
import { tween } from "@/lib/motion";
import { endOfDayUtc, isoToLocalInput, localDateKey, localInputToIso } from "@/lib/time";
import { cn } from "@/lib/utils";
import { WEEKDAYS } from "@/lib/constants";
import { Button } from "@/components/ui/button";

export const fieldClass =
  "h-10 w-full rounded-field bg-muted/70 px-3.5 text-[15px] text-fg outline-none transition placeholder:text-fg-faint focus:ring-2 focus:ring-fg/20 aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-bad-fg/40";

interface ShellProps {
  name: string;
  label: string;
  hint?: string;
  className?: string;
  children: (a: { id: string; invalid: boolean; describedBy?: string }) => React.ReactNode;
}

/** Label + control + friendly inline error (fades in, aria wired up). */
export function FormField({ name, label, hint, className, children }: ShellProps) {
  const {
    formState: { errors },
  } = useFormContext();
  const error = (get(errors, name) as { message?: string } | undefined)?.message;
  const id = `f-${name.replace(/\./g, "-")}`;
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-[13px] font-medium leading-[18px]">
        {label}
      </label>
      {children({ id, invalid: !!error, describedBy })}
      {hint && !error && (
        <p id={`${id}-hint`} className="t-callout">
          {hint}
        </p>
      )}
      <AnimatePresence initial={false}>
        {error && (
          <motion.p
            key="err"
            id={`${id}-error`}
            role="alert"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={tween}
            className="text-[11px] leading-[14px] text-bad-fg"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

interface Base {
  name: string;
  label: string;
  hint?: string;
  className?: string;
}

export function FormInput({
  name,
  label,
  hint,
  className,
  type = "text",
  number,
  ...rest
}: Base & { type?: string; number?: boolean } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name" | "type">) {
  const { register } = useFormContext();
  return (
    <FormField name={name} label={label} hint={hint} className={className}>
      {({ id, invalid, describedBy }) => (
        <input
          id={id}
          type={number ? "number" : type}
          inputMode={number ? "decimal" : undefined}
          step={number ? (rest.step ?? "any") : rest.step}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          className={fieldClass}
          {...rest}
          {...register(name, { valueAsNumber: !!number })}
        />
      )}
    </FormField>
  );
}

export function FormTextarea({ name, label, hint, className, rows = 3, ...rest }: Base & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "name">) {
  const { register } = useFormContext();
  return (
    <FormField name={name} label={label} hint={hint} className={className}>
      {({ id, invalid, describedBy }) => (
        <textarea
          id={id}
          rows={rows}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          className={cn(fieldClass, "h-auto resize-y py-2.5")}
          {...rest}
          {...register(name)}
        />
      )}
    </FormField>
  );
}

export function FormSelect({
  name,
  label,
  hint,
  className,
  options,
  nullable,
  numeric,
  placeholder,
}: Base & { options: { value: string | number; label: string }[]; nullable?: boolean; numeric?: boolean; placeholder?: string }) {
  const { control } = useFormContext();
  return (
    <FormField name={name} label={label} hint={hint} className={className}>
      {({ id, invalid, describedBy }) => (
        <Controller
          name={name}
          control={control}
          render={({ field }) => (
            <div className="relative">
              <select
                id={id}
                ref={field.ref}
                value={field.value ?? ""}
                onBlur={field.onBlur}
                aria-invalid={invalid}
                aria-describedby={describedBy}
                onChange={(e) => {
                  const v = e.target.value;
                  field.onChange(nullable && v === "" ? null : numeric ? Number(v) : v);
                }}
                className={cn(fieldClass, "appearance-none pr-9")}
              >
                {(nullable || placeholder) && <option value="">{placeholder ?? "None"}</option>}
                {options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted" strokeWidth={1.5} />
            </div>
          )}
        />
      )}
    </FormField>
  );
}

/** UTC ISO in the form state, shown in the app timezone. */
export function FormDateTime({ name, label, hint, className, nullable }: Base & { nullable?: boolean }) {
  const { control } = useFormContext();
  return (
    <FormField name={name} label={label} hint={hint} className={className}>
      {({ id, invalid, describedBy }) => (
        <Controller
          name={name}
          control={control}
          render={({ field }) => (
            <input
              id={id}
              ref={field.ref}
              type="datetime-local"
              value={isoToLocalInput(field.value)}
              onBlur={field.onBlur}
              aria-invalid={invalid}
              aria-describedby={describedBy}
              onChange={(e) => field.onChange(localInputToIso(e.target.value) ?? (nullable ? null : ""))}
              className={fieldClass}
            />
          )}
        />
      )}
    </FormField>
  );
}

/** Date only; stored as the end of that local day (used for "repeat until"). */
export function FormDate({ name, label, hint, className }: Base) {
  const { control } = useFormContext();
  return (
    <FormField name={name} label={label} hint={hint} className={className}>
      {({ id, invalid, describedBy }) => (
        <Controller
          name={name}
          control={control}
          render={({ field }) => (
            <input
              id={id}
              ref={field.ref}
              type="date"
              value={field.value ? localDateKey(field.value) : ""}
              onBlur={field.onBlur}
              aria-invalid={invalid}
              aria-describedby={describedBy}
              onChange={(e) => field.onChange(e.target.value ? endOfDayUtc(e.target.value).toISOString() : null)}
              className={fieldClass}
            />
          )}
        />
      )}
    </FormField>
  );
}

export function FormSegmented({
  name,
  label,
  options,
  className,
}: Base & { options: { value: string | number; label: string }[] }) {
  const { control } = useFormContext();
  return (
    <FormField name={name} label={label} className={className}>
      {({ id, invalid, describedBy }) => (
        <Controller
          name={name}
          control={control}
          render={({ field }) => (
            <div id={id} role="radiogroup" aria-invalid={invalid} aria-describedby={describedBy} className="flex gap-1 rounded-pill bg-muted/70 p-1">
              {options.map((o, i) => {
                const active = field.value === o.value;
                return (
                  <button
                    key={o.value}
                    ref={i === 0 ? field.ref : undefined}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => field.onChange(o.value)}
                    onBlur={field.onBlur}
                    className={cn(
                      "h-8 flex-1 rounded-pill px-2 text-[13px] font-medium transition-colors",
                      active ? "bg-accent text-accent-ink" : "text-fg-muted hover:text-fg",
                    )}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          )}
        />
      )}
    </FormField>
  );
}

export function FormWeekdays({ name, label, className }: Base) {
  const { control } = useFormContext();
  return (
    <FormField name={name} label={label} className={className}>
      {({ id, describedBy }) => (
        <Controller
          name={name}
          control={control}
          render={({ field }) => {
            const days: number[] = field.value ?? [];
            return (
              <div id={id} aria-describedby={describedBy} className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((d, i) => {
                  const on = days.includes(i);
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={on}
                      onClick={() => field.onChange(on ? days.filter((x) => x !== i) : [...days, i].sort())}
                      className={cn(
                        "h-9 min-w-11 rounded-pill px-3 text-[13px] font-medium transition-colors",
                        on ? "bg-accent text-accent-ink" : "bg-muted/70 text-fg-muted hover:text-fg",
                      )}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            );
          }}
        />
      )}
    </FormField>
  );
}

export function FormTags({ name, label, hint, className }: Base) {
  const { control } = useFormContext();
  const [draft, setDraft] = useState("");
  return (
    <FormField name={name} label={label} hint={hint} className={className}>
      {({ id, invalid, describedBy }) => (
        <Controller
          name={name}
          control={control}
          render={({ field }) => {
            const tags: string[] = field.value ?? [];
            const add = () => {
              const t = draft.trim().replace(/,$/, "");
              if (t && !tags.includes(t)) field.onChange([...tags, t]);
              setDraft("");
            };
            return (
              <div className={cn(fieldClass, "flex h-auto min-h-10 flex-wrap items-center gap-1.5 py-1.5")} aria-invalid={invalid}>
                {tags.map((t) => (
                  <span key={t} className="inline-flex h-6 items-center gap-1 rounded-pill bg-surface px-2.5 text-[12px] font-medium">
                    {t}
                    <button type="button" aria-label={`Remove ${t}`} onClick={() => field.onChange(tags.filter((x) => x !== t))}>
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
                <input
                  id={id}
                  ref={field.ref}
                  value={draft}
                  aria-describedby={describedBy}
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={() => {
                    add();
                    field.onBlur();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      add();
                    } else if (e.key === "Backspace" && !draft && tags.length) field.onChange(tags.slice(0, -1));
                  }}
                  placeholder={tags.length ? "" : "Add a tag, press Enter"}
                  className="min-w-24 flex-1 bg-transparent text-[15px] outline-none placeholder:text-fg-faint"
                />
              </div>
            );
          }}
        />
      )}
    </FormField>
  );
}

export function SubmitButton({ submitting, children, variant = "primary" }: { submitting: boolean; children: React.ReactNode; variant?: "primary" | "accent" }) {
  return (
    <Button type="submit" variant={variant} disabled={submitting} className="min-w-28">
      {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </Button>
  );
}
