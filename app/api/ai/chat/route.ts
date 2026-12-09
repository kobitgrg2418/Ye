import { getDb } from "@/lib/db/client";
import { body, route } from "@/lib/api/handler";
import { chatStream } from "@/lib/ollama";
import { chatSystem } from "@/lib/prompts/chat";
import { snapshotText } from "@/lib/services/ai-facts";
import { getSettings } from "@/lib/services/data";
import { chatRequest } from "@/lib/validators/ai";

export const POST = route(async (req) => {
  const { messages } = await body(req, chatRequest);
  const db = getDb();
  const { text } = snapshotText(db);
  const iterator = chatStream(
    [{ role: "system", content: chatSystem(text) }, ...messages],
    { model: getSettings(db).model, signal: req.signal },
  )[Symbol.asyncIterator]();

  // Pull the first chunk before answering so connection/model errors keep a proper HTTP status.
  const first = await iterator.next();
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        if (!first.done) controller.enqueue(encoder.encode(first.value));
        for (let r = first.done ? first : await iterator.next(); !r.done; r = await iterator.next()) {
          controller.enqueue(encoder.encode(r.value));
        }
      } catch (err) {
        controller.enqueue(encoder.encode(`\n\n[The answer was cut off: ${err instanceof Error ? err.message : "unknown error"}]`));
      } finally {
        controller.close();
      }
    },
    cancel() {
      void iterator.return(undefined);
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
});
