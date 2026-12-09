import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { chatStream, chatStructured, checkHealth, modelIsInstalled, OllamaError, toJsonSchema } from "@/lib/ollama";

const schema = z.object({ title: z.string(), hours: z.number() });
const reply = (content: string) => new Response(JSON.stringify({ message: { content } }), { status: 200 });

afterEach(() => vi.unstubAllGlobals());

describe("ollama client", () => {
  it("sends the JSON schema, stream:false and a low temperature", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply('{"title":"x","hours":2}'));
    vi.stubGlobal("fetch", fetchMock);
    const out = await chatStructured({ system: "s", user: "u", schema, model: "m" });
    expect(out).toEqual({ title: "x", hours: 2 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/chat$/);
    const sent = JSON.parse(init.body);
    expect(sent.stream).toBe(false);
    expect(sent.options.temperature).toBeLessThanOrEqual(0.2);
    expect(sent.format.type).toBe("object");
    expect(sent.format.$schema).toBeUndefined();
  });

  it("retries once with the validation error appended", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(reply('{"title":"x"}')).mockResolvedValueOnce(reply('{"title":"x","hours":1}'));
    vi.stubGlobal("fetch", fetchMock);
    const out = await chatStructured({ system: "s", user: "u", schema });
    expect(out.hours).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const second = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(second.messages.at(-1).content).toMatch(/failed validation/);
  });

  it("returns a clean error after two bad answers", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => reply("not json")));
    await expect(chatStructured({ system: "s", user: "u", schema })).rejects.toMatchObject({ code: "bad_output" });
  });

  it("maps connection failures to an offline error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    await expect(chatStructured({ system: "s", user: "u", schema })).rejects.toMatchObject({ code: "offline", status: 503 });
  });

  it("maps a missing model to a helpful message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "model 'zzz' not found" }), { status: 404 })));
    const err = await chatStructured({ system: "s", user: "u", schema, model: "zzz" }).catch((e) => e);
    expect(err).toBeInstanceOf(OllamaError);
    expect(err.code).toBe("model_missing");
    expect(err.message).toContain("ollama pull zzz");
  });

  it("streams chunks from newline-delimited JSON", async () => {
    const lines = ['{"message":{"content":"Hel"}}\n', '{"message":{"content":"lo"}}\n{"done":true}\n'];
    const body = new ReadableStream({
      start(c) {
        for (const l of lines) c.enqueue(new TextEncoder().encode(l));
        c.close();
      },
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body, { status: 200 })));
    let text = "";
    for await (const chunk of chatStream([{ role: "user", content: "hi" }])) text += chunk;
    expect(text).toBe("Hello");
  });
});

describe("health", () => {
  it("reports online when the model is installed", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ models: [{ name: "llama3.1:8b" }] }))));
    expect((await checkHealth("llama3.1:8b")).status).toBe("online");
  });

  it("reports model_missing with the fix command", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ models: [{ name: "other:7b" }] }))));
    const h = await checkHealth("qwen2.5:7b");
    expect(h.status).toBe("model_missing");
    expect(h.fix).toBe("ollama pull qwen2.5:7b");
  });

  it("reports offline when unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    expect((await checkHealth("x")).status).toBe("offline");
  });

  it("matches :latest tags", () => {
    expect(modelIsInstalled("mistral", ["mistral:latest"])).toBe(true);
    expect(toJsonSchema(schema).type).toBe("object");
  });
});
