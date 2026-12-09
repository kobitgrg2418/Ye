import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import { ApiError } from "./api/client";

/** Map a server validation error (Zod issues) back onto the form fields. Returns true if any field was set. */
export function applyApiError<T extends FieldValues>(err: unknown, form: UseFormReturn<T>): boolean {
  if (err instanceof ApiError && err.issues.length > 0) {
    err.issues.forEach((issue, i) => {
      form.setError(issue.path as Path<T>, { type: "server", message: issue.message }, { shouldFocus: i === 0 });
    });
    return true;
  }
  toast.error(err instanceof Error ? err.message : "Something went wrong.");
  return false;
}
