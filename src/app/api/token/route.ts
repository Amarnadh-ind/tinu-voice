import { GoogleGenAI } from "@google/genai";
import { buildLiveConfig, LIVE_MODEL } from "@/lib/liveConfig";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { cleanChild, cleanVad, getScenario } from "@/lib/scenarios";

// Hands the browser a short-lived, single-use token instead of the API key.
// The model, voice and system prompt are locked into the token, so a visitor
// can't reuse it to run a different prompt on this key.
export async function POST(req: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return Response.json(
      { error: "no-key", message: "The demo key isn't set up on this deployment. Open “Use your own Gemini key” on this page and paste a free key to try it." },
      { status: 503 },
    );
  }

  const limit = rateLimit(`token:${clientIp(req)}`, 12, 10 * 60_000);
  if (!limit.ok) {
    return Response.json(
      { error: "rate-limited", message: `Too many calls from this network. Try again in ${limit.retryAfterS} seconds.` },
      { status: 429 },
    );
  }

  const body = await req.json().catch(() => ({}));
  const scenario = getScenario(body.scenarioId);
  const child = cleanChild(body.child);
  const vad = cleanVad(body.vad);
  const config = buildLiveConfig(scenario, child, vad);

  try {
    const ai = new GoogleGenAI({ apiKey });
    const now = Date.now();
    const token = await ai.authTokens.create({
      config: {
        uses: 1,
        expireTime: new Date(now + 15 * 60_000).toISOString(),
        newSessionExpireTime: new Date(now + 60_000).toISOString(),
        liveConnectConstraints: { model: LIVE_MODEL, config },
        httpOptions: { apiVersion: "v1alpha" },
      },
    });
    return Response.json({ token: token.name, model: LIVE_MODEL, config });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const quota = /quota|429|RESOURCE_EXHAUSTED/i.test(message);
    return Response.json(
      {
        error: quota ? "quota" : "token-failed",
        message: quota
          ? "The demo key has used up its free quota for now. Open “Use your own Gemini key” on this page and paste a free key, or try again later."
          : "Couldn't start a voice session. Check that GEMINI_API_KEY is valid and has access to the Live API.",
      },
      { status: quota ? 429 : 502 },
    );
  }
}
