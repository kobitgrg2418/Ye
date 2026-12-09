"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type DefaultValues, type FieldValues } from "react-hook-form";
import type { z } from "zod";

/** useForm wired to a Zod schema: validate after first blur, then on change. defaultValues are always set. */
export function useZodForm<T extends FieldValues>(schema: z.ZodType<T, T>, defaultValues: DefaultValues<T>) {
  return useForm<T>({
    resolver: zodResolver(schema as never) as never,
    mode: "onTouched",
    defaultValues,
    shouldFocusError: true,
  });
}
