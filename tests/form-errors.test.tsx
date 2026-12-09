import { describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useForm } from "react-hook-form";

const { toast } = vi.hoisted(() => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("sonner", () => ({ toast }));

import { applyApiError } from "@/lib/form-errors";
import { ApiError } from "@/lib/api/client";

describe("applyApiError", () => {
  it("maps server issues onto form fields", () => {
    const { result } = renderHook(() => {
      const form = useForm<{ title: string; dueAt: string }>();
      return { form, errors: form.formState.errors };
    });
    let handled = false;
    act(() => {
      handled = applyApiError(new ApiError("Some fields need attention.", 422, "validation_error", [{ path: "title", message: "That title is taken" }]), result.current.form);
    });
    expect(handled).toBe(true);
    expect(result.current.errors.title?.message).toBe("That title is taken");
  });
  it("falls back to a toast for errors without field issues", () => {
    const { result } = renderHook(() => useForm<{ title: string }>());
    expect(applyApiError(new ApiError("Server exploded", 500, "internal"), result.current)).toBe(false);
    expect(toast.error).toHaveBeenCalledWith("Server exploded");
  });
});
