import { z } from "zod";

export const isoDate = z.iso.datetime({ error: "Pick a valid date and time" });
export const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-31");
export const hhmm = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour time like 09:30");

/** Consistent JSON error shape used by every API route. */
export type ApiErrorBody = {
  error: {
    code: string;
    message: string;
    /** Zod `flatten()` output, when the failure is a validation problem. */
    fields?: { formErrors: string[]; fieldErrors: Record<string, string[] | undefined> };
    /** Every issue with its full dotted path (for example `subtasks.0.title`), ready for react-hook-form `setError`. */
    issues?: { path: string; message: string }[];
  };
};
