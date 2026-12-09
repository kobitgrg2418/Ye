import { z } from "zod";

/** Server-side only. The browser never talks to Ollama directly. */

export type OllamaErrorCode = "offline" | "model_missing" | "timeout" | "bad_output" | "http" | "aborted";

export class OllamaError extends Error {
  constructor(
    public code: OllamaErrorCode,
    message: string,
    public status: number = 502,
  ) {
    super(message);
    this.name = "OllamaError";
  }
}

export const ollamaBaseUrl = () => (process.env.OLLAMA_BASE_URL ?? "http://localhost:11434").replace(/\/$/, "");
export const defaultModel = () => process.env.OLLAMA_MODEL || "llama3.1:8b";
export const DEFAULT_TIMEOUT_MS = 120_000;

export function openAiConfig() {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;
  return {
    apiKey,
    baseUrl: (process.env.OPENAI_BASE_URL || "https://openrouter.ai/api/v1").replace(/\/$/, ""),
    model: process.env.OPENAI_MODEL || "liquid/lfm-3-1.7b:free",
  };
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/** JSON Schema for Ollama's `format` field, generated from a Zod schema. */
export function toJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const js = z.toJSONSchema(schema) as Record<string, unknown>;
  delete js.$schema;
  return js;
}

interface CallOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
}

async function ollamaFetch(path: string, init: RequestInit, { timeoutMs = DEFAULT_TIMEOUT_MS, signal }: CallOptions = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("timeout")), timeoutMs);
  const onAbort = () => controller.abort(new Error("aborted"));
  signal?.addEventListener("abort", onAbort);
  try {
    const res = await fetch(`${ollamaBaseUrl()}${path}`, { ...init, signal: controller.signal });
    return res;
  } catch {
    const reason = controller.signal.reason as Error | undefined;
    if (reason?.message === "timeout") {
      throw new OllamaError("timeout", "The model took too long to answer. Try a smaller model or a shorter request.", 504);
    }
    if (reason?.message === "aborted") throw new OllamaError("aborted", "Request cancelled.", 499);
    throw new OllamaError("offline", "Can't reach Ollama. Start it with `ollama serve`, then try again.", 503);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

async function failFromResponse(res: Response, model: string): Promise<never> {
  let detail = "";
  try {
    detail = ((await res.json()) as { error?: string }).error ?? "";
  } catch {
    /* ignore */
  }
  if (res.status === 404 || /not found/i.test(detail)) {
    throw new OllamaError("model_missing", `Model “${model}” isn't installed. Run: ollama pull ${model}`, 424);
  }
  throw new OllamaError("http", detail || `Ollama answered with HTTP ${res.status}.`, 502);
}

export interface StructuredArgs<S extends z.ZodType> extends CallOptions {
  system: string;
  user: string;
  schema: S;
  model?: string;
  temperature?: number;
}

async function openAiFetch(path: string, init: RequestInit, apiKey: string, timeoutMs: number, signal?: AbortSignal) {
  const config = openAiConfig();
  if (!config) throw new OllamaError("offline", "OpenAI-compatible API is not configured.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("timeout")), timeoutMs);
  const onAbort = () => controller.abort(new Error("aborted"));
  signal?.addEventListener("abort", onAbort);
  try {
    const res = await fetch(`${config.baseUrl}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        ...(init.headers ?? {}),
      },
      signal: controller.signal,
    });
    return res;
  } catch {
    const reason = controller.signal.reason as Error | undefined;
    if (reason?.message === "timeout") {
      throw new OllamaError("timeout", "The model took too long to answer. Try a shorter request.", 504);
    }
    if (reason?.message === "aborted") throw new OllamaError("aborted", "Request cancelled.", 499);
    throw new OllamaError("offline", "Can't reach the OpenAI-compatible API.", 503);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

async function failFromOpenAiResponse(res: Response, model: string): Promise<never> {
  let detail = "";
  try {
    detail = ((await res.json()) as { error?: { message?: string } }).error?.message ?? "";
  } catch {
    /* ignore */
  }
  if (res.status === 404 || /model/i.test(detail)) {
    throw new OllamaError("model_missing", `Model "${model}" isn't available. Set OPENAI_MODEL to another chat model.`, 424);
  }
  if (res.status === 401 || res.status === 403) {
    throw new OllamaError("http", "The API key was rejected. Check OPENAI_API_KEY.", 502);
  }
  throw new OllamaError("http", detail || `The API answered with HTTP ${res.status}.`, 502);
}

/**
 * One structured call: JSON Schema in `format`, stream:false, low temperature.
 * The result is validated with Zod. On failure we retry once with the validation error appended.
 */
export async function chatStructured<S extends z.ZodType>(args: StructuredArgs<S>): Promise<z.output<S>> {
  const model = args.model || defaultModel();
  const format = toJsonSchema(args.schema);
  const messages: ChatMessage[] = [
    { role: "system", content: args.system },
    { role: "user", content: args.user },
  ];
  const openAi = openAiConfig();
  const chatModel = openAi
    ? (args.model && args.model !== defaultModel() ? args.model : openAi.model)
    : model;

  let lastProblem = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    let content = "";
    if (openAi) {
      const res = await openAiFetch(
        "/chat/completions",
        {
          method: "POST",
          body: JSON.stringify({
            model: chatModel,
            messages,
            stream: false,
            temperature: args.temperature ?? 0.2,
            response_format: { type: "json_object" },
          }),
        },
        openAi.apiKey,
        args.timeoutMs ?? DEFAULT_TIMEOUT_MS,
        args.signal,
      );
      if (!res.ok) await failFromOpenAiResponse(res, chatModel);
      const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      content = body.choices?.[0]?.message?.content ?? "";
    } else {
      const res = await ollamaFetch(
        "/api/chat",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            messages,
            stream: false,
            format,
            options: { temperature: args.temperature ?? 0.2, num_ctx: 8192 },
          }),
        },
        args,
      );
      if (!res.ok) await failFromResponse(res, model);
      const body = (await res.json()) as { message?: { content?: string } };
      content = body.message?.content ?? "";
    }

    let problem = "";
    try {
      const parsed = args.schema.safeParse(JSON.parse(content));
      if (parsed.success) return parsed.data;
      problem = z.prettifyError(parsed.error);
    } catch {
      problem = "The reply was not valid JSON.";
    }
    lastProblem = problem;
    messages.push(
      { role: "assistant", content },
      { role: "user", content: `Your reply failed validation:\n${problem}\nReply again with corrected JSON only.` },
    );
  }
  throw new OllamaError("bad_output", `The model returned an unusable answer twice (${lastProblem.split("\n")[0]}). Try again or switch models.`, 502);
}

/** Streaming chat: yields text chunks as they arrive. */
export async function* chatStream(
  messages: ChatMessage[],
  opts: CallOptions & { model?: string; temperature?: number } = {},
): AsyncGenerator<string> {
  const model = opts.model || defaultModel();
  const openAi = openAiConfig();
  const chatModel = openAi
    ? (opts.model && opts.model !== defaultModel() ? opts.model : openAi.model)
    : model;
  if (openAi) {
    const res = await openAiFetch(
      "/chat/completions",
      {
        method: "POST",
        body: JSON.stringify({
          model: chatModel,
          messages,
          stream: true,
          temperature: opts.temperature ?? 0.5,
        }),
      },
      openAi.apiKey,
      opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      opts.signal,
    );
    if (!res.ok) await failFromOpenAiResponse(res, chatModel);
    if (!res.body) throw new OllamaError("http", "The API sent an empty response.");

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line.startsWith("data: ")) continue;
        const data = line.slice(6);
        if (data === "[DONE]") return;
        try {
          const obj = JSON.parse(data) as { choices?: { delta?: { content?: string } }[]; error?: { message?: string } };
          if (obj.error) throw new OllamaError("http", obj.error.message || "The API returned an error.");
          const content = obj.choices?.[0]?.delta?.content;
          if (content) yield content;
        } catch (err) {
          if (err instanceof OllamaError) throw err;
        }
      }
    }
    return;
  }

  const res = await ollamaFetch(
    "/api/chat",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages, stream: true, options: { temperature: opts.temperature ?? 0.5, num_ctx: 8192 } }),
    },
    opts,
  );
  if (!res.ok) await failFromResponse(res, model);
  if (!res.body) throw new OllamaError("http", "Ollama sent an empty response.");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line) continue;
      try {
        const obj = JSON.parse(line) as { message?: { content?: string }; error?: string };
        if (obj.error) throw new OllamaError("http", obj.error);
        if (obj.message?.content) yield obj.message.content;
      } catch (err) {
        if (err instanceof OllamaError) throw err;
      }
    }
  }
}

export type HealthStatus = "online" | "offline" | "model_missing";
export interface Health {
  status: HealthStatus;
  model: string;
  installed: string[];
  fix?: string;
  message: string;
}

export function modelIsInstalled(model: string, installed: string[]): boolean {
  const want = model.includes(":") ? model : `${model}:latest`;
  return installed.some((n) => n === want || n === model);
}

export async function checkHealth(model: string = defaultModel()): Promise<Health> {
  const openAi = openAiConfig();
  if (openAi) {
    const chatModel = model && model !== defaultModel() ? model : openAi.model;
    try {
      const res = await openAiFetch("/models", { method: "GET" }, openAi.apiKey, 4000);
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          return { status: "offline", model: chatModel, installed: [], fix: "Check OPENAI_API_KEY", message: "The API key was rejected." };
        }
        return { status: "offline", model: chatModel, installed: [], message: `API answered with HTTP ${res.status}.` };
      }
      const data = (await res.json()) as { data?: { id: string }[] };
      const installed = (data.data ?? []).map((item) => item.id);
      if (!installed.includes(chatModel)) {
        return { status: "model_missing", model: chatModel, installed, fix: "Set OPENAI_MODEL to an available chat model", message: `Model "${chatModel}" isn't available to this API key.` };
      }
      return { status: "online", model: chatModel, installed, message: "OpenAI-compatible API is ready." };
    } catch (err) {
      if (err instanceof OllamaError) {
        return { status: "offline", model: chatModel, installed: [], fix: "Check OPENAI_BASE_URL and OPENAI_API_KEY", message: err.message };
      }
      return { status: "offline", model: chatModel, installed: [], fix: "Check OPENAI_BASE_URL and OPENAI_API_KEY", message: "Can't reach the OpenAI-compatible API." };
    }
  }

  try {
    const res = await ollamaFetch("/api/tags", { method: "GET" }, { timeoutMs: 4000 });
    if (!res.ok) return { status: "offline", model, installed: [], message: `Ollama answered with HTTP ${res.status}.` };
    const data = (await res.json()) as { models?: { name: string }[] };
    const installed = (data.models ?? []).map((m) => m.name);
    if (!modelIsInstalled(model, installed)) {
      return { status: "model_missing", model, installed, fix: `ollama pull ${model}`, message: `Model “${model}” isn't installed yet.` };
    }
    return { status: "online", model, installed, message: "Ollama is ready." };
  } catch {
    return { status: "offline", model, installed: [], fix: "ollama serve", message: "Can't reach Ollama. Is it running?" };
  }
}
