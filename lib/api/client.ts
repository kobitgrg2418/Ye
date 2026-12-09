import type { ApiErrorBody } from "../validators/common";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
    public issues: { path: string; message: string }[] = [],
  ) {
    super(message);
  }
}

export async function api<T>(url: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(url, {
    method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
    headers: init.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  if (!res.ok) {
    let parsed: ApiErrorBody | null = null;
    try {
      parsed = (await res.json()) as ApiErrorBody;
    } catch {
      /* ignore */
    }
    throw new ApiError(parsed?.error.message ?? `Request failed (${res.status})`, res.status, parsed?.error.code ?? "unknown", parsed?.error.issues);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}
