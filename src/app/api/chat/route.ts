import { GoogleGenAI } from "@google/genai";
import { TEXT_MODEL } from "@/lib/liveConfig";
import { buildSystemPrompt } from "@/lib/prompt";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { cleanChild, getScenario } from "@/lib/scenarios";

type Turn = { role: "user" | "model"; text: string };

// Text half of the pipeline baseline: browser speech-to-text sends the
// transcript here, and the reply streams back so the browser can start
// speaking at the first full sentence.
export async function POST(req: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return Response.json({ error: "no-key", message: "The demo key isn't set up on this deployment." }, { status: 503 });
  }
  const limit = rateLimit(`chat:${clientIp(req)}`, 60, 10 * 60_000);
  if (!limit.ok) {
    return Response.json({ error: "rate-limited", message: `Too many requests. Try again in ${limit.retryAfterS} seconds.` }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const scenario = getScenario(body.scenarioId);
  const child = cleanChild(body.child);
  const history: Turn[] = Array.isArray(body.history) ? body.history.slice(-10) : [];
  const contents = history
    .filter((t) => (t.role === "user" || t.role === "model") && typeof t.text === "string")
    .map((t) => ({ role: t.role, parts: [{ text: t.text.slice(0, 1200) }] }));
  if (!contents.length || contents[contents.length - 1].role !== "user") {
    return Response.json({ error: "bad-request", message: "Nothing to reply to." }, { status: 400 });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const stream = await ai.models.generateContentStream({
      model: TEXT_MODEL,
      contents,
      config: { systemInstruction: buildSystemPrompt(scenario, child), maxOutputTokens: 160 },
    });
    const encoder = new TextEncoder();
    const body = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of stream) {
            if (chunk.text) controller.enqueue(encoder.encode(chunk.text));
          }
        } finally {
          controller.close();
        }
      },
    });
    return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const quota = /quota|429|RESOURCE_EXHAUSTED/i.test(message);
    return Response.json(
      { error: quota ? "quota" : "chat-failed", message: quota ? "The demo key is out of free quota for now." : "The model didn't answer. Try again." },
      { status: quota ? 429 : 502 },
    );
  }
}
