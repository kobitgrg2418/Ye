import { NextResponse } from "next/server";
import { z } from "zod";
import { OllamaError } from "../ollama";
import { NotFoundError, RuleError } from "../services/data";
import type { ApiErrorBody } from "../validators/common";

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function fail(code: string, message: string, status: number, extra: Partial<ApiErrorBody["error"]> = {}) {
  const body: ApiErrorBody = { error: { code, message, ...extra } };
  return NextResponse.json(body, { status });
}

type Ctx<P> = { params: Promise<P> };

/** Wrap a route: consistent JSON error shape for validation, not-found, rule and Ollama failures. */
export function route<P = Record<string, never>>(fn: (req: Request, ctx: Ctx<P>) => Promise<Response>) {
  return async (req: Request, ctx: Ctx<P>) => {
    try {
      return await fn(req, ctx);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return fail("validation_error", "Some fields need attention.", 422, {
          fields: z.flattenError(err),
          issues: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        });
      }
      if (err instanceof NotFoundError) return fail("not_found", err.message, 404);
      if (err instanceof RuleError) {
        return fail("validation_error", err.message, 422, {
          fields: { formErrors: [], fieldErrors: { [err.path]: [err.message] } },
          issues: [{ path: err.path, message: err.message }],
        });
      }
      if (err instanceof OllamaError) return fail(`ai_${err.code}`, err.message, err.status);
      if (err instanceof SyntaxError) return fail("bad_json", "The request body was not valid JSON.", 400);
      console.error(err);
      return fail("internal_error", "Something went wrong on the server.", 500);
    }
  };
}

export async function body<S extends z.ZodType>(req: Request, schema: S): Promise<z.output<S>> {
  const raw: unknown = await req.json();
  return schema.parse(raw);
}

export function searchParams(req: Request): URLSearchParams {
  return new URL(req.url).searchParams;
}
