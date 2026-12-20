import { GoogleGenAI } from "@google/genai";
import { openMic, SpeechClock, type Mic } from "../audio/mic";
import { buildGreetingCue, buildSystemPrompt } from "../prompt";
import { getScenario } from "../scenarios";
import { lineId, type EngineOptions, type TranscriptLine, type VoiceEngine } from "./types";

// The baseline most teams build first: speech-to-text, then a text model,
// then text-to-speech, one after another. Built entirely from free browser
// APIs plus Gemini Flash, and instrumented at each hand-off so the chart can
// show where the waiting comes from.

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onspeechend: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};

function getRecognition(): Recognition | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return Ctor ? new Ctor() : null;
}

export function pipelineSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean((w.SpeechRecognition || w.webkitSpeechRecognition) && "speechSynthesis" in window);
}

function pickVoice(): SpeechSynthesisVoice | undefined {
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en"));
  const prefer = [/natural/i, /google uk english female/i, /samantha/i, /google us english/i, /en-IN/i];
  for (const re of prefer) {
    const hit = voices.find((v) => re.test(v.name) || re.test(v.lang));
    if (hit) return hit;
  }
  return voices[0];
}

export class PipelineEngine implements VoiceEngine {
  levels = { input: 0, output: 0 };
  private rec: Recognition | null = null;
  private mic: Mic | null = null;
  private clock = new SpeechClock();
  private lines: TranscriptLine[] = [];
  private history: { role: "user" | "model"; text: string }[] = [];
  private stopped = false;
  private muted = false;
  private speaking = false;
  private abort: AbortController | null = null;
  private raf = 0;
  private turn = 0;
  private ai: GoogleGenAI | null = null;

  constructor(private opts: EngineOptions) {}

  async start() {
    if (!pipelineSupported()) {
      throw new Error("This browser has no built-in speech recognition. Use Chrome or Edge for pipeline mode, or switch to realtime.");
    }
    this.opts.onState("connecting");
    if (this.opts.userKey) this.ai = new GoogleGenAI({ apiKey: this.opts.userKey });
    // The mic here only drives Tinu's face and the speech-end clock;
    // recognition runs separately inside the browser.
    this.mic = await openMic(({ rms }) => {
      const now = performance.now();
      this.levels.input = this.muted || this.speaking ? 0 : rms;
      if (!this.speaking) this.clock.feed(rms, now);
    });
    this.loop();
    const scenario = getScenario(this.opts.scenarioId);
    await this.respond(buildGreetingCue(scenario, this.opts.child), null, null, false);
  }

  private listen() {
    if (this.stopped || this.muted) return;
    const rec = getRecognition();
    if (!rec) return;
    this.rec = rec;
    rec.lang = "en-IN";
    rec.continuous = false;
    rec.interimResults = true;
    let finalText = "";
    let speechEndAt: number | null = null;
    let finalAt: number | null = null;
    let line: TranscriptLine | null = null;

    rec.onresult = (e) => {
      let interim = "";
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          finalText = r[0].transcript;
          finalAt = performance.now();
        } else interim += r[0].transcript;
      }
      const text = finalText || interim;
      if (!text.trim()) return;
      if (!line) {
        line = { id: lineId(), role: "parent", text };
        this.lines.push(line);
      }
      line.text = text;
      this.emit();
    };
    rec.onspeechend = () => {
      // The browser's own speech-end event fires late; the mic clock knows
      // when the person actually went quiet.
      speechEndAt = this.clock.lastVoiceAt || performance.now();
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed") this.fail("Microphone access was blocked. Allow it in the browser's address bar and start again.");
    };
    rec.onend = () => {
      this.rec = null;
      if (this.stopped) return;
      if (finalText.trim()) {
        const endAt = speechEndAt ?? this.clock.lastVoiceAt ?? finalAt ?? performance.now();
        void this.respond(finalText.trim(), endAt, finalAt ?? performance.now(), true);
      } else {
        this.listen();
      }
    };
    this.opts.onState("listening");
    rec.start();
  }

  private async respond(text: string, speechEndAt: number | null, finalAt: number | null, isParent: boolean) {
    this.opts.onState("thinking");
    this.history.push({ role: "user", text });
    this.abort = new AbortController();

    const sentences: string[] = [];
    let buffer = "";
    let full = "";
    let firstSentenceAt: number | null = null;
    let firstAudioAt: number | null = null;
    let streamDone = false;
    let utteranceActive = false;
    let finished = false;
    const turn = ++this.turn;
    const line: TranscriptLine = { id: lineId(), role: "tinu", text: "" };
    this.lines.push(line);

    const voice = pickVoice();
    const finish = () => {
      if (finished || turn !== this.turn) return;
      finished = true;
      this.speaking = false;
      this.levels.output = 0;
      if (full.trim()) this.history.push({ role: "model", text: full.trim() });
      if (!this.stopped) this.listen();
    };
    const speakNext = () => {
      if (this.stopped || turn !== this.turn) return;
      const next = sentences.shift();
      if (!next) {
        utteranceActive = false;
        if (streamDone) finish();
        return;
      }
      utteranceActive = true;
      const u = new SpeechSynthesisUtterance(next);
      if (voice) u.voice = voice;
      u.rate = 1.02;
      u.onstart = () => {
        this.speaking = true;
        if (firstAudioAt === null) {
          firstAudioAt = performance.now();
          if (isParent && speechEndAt !== null && finalAt !== null && firstSentenceAt !== null) {
            this.opts.onRun({
              mode: "pipeline",
              vad: null,
              ms: firstAudioAt - speechEndAt,
              sttMs: Math.max(0, finalAt - speechEndAt),
              modelMs: firstSentenceAt - finalAt,
              ttsMs: firstAudioAt - firstSentenceAt,
            });
          }
          this.opts.onState("speaking");
        }
      };
      u.onboundary = () => {
        this.levels.output = 0.08 + Math.random() * 0.06;
      };
      u.onend = () => speakNext();
      speechSynthesis.speak(u);
    };
    const push = (s: string) => {
      const clean = s.trim();
      if (!clean || turn !== this.turn) return;
      if (firstSentenceAt === null) firstSentenceAt = performance.now();
      sentences.push(clean);
      if (!utteranceActive) speakNext();
    };

    try {
      for await (const chunk of this.streamReply()) {
        if (turn !== this.turn) return;
        buffer += chunk;
        full += chunk;
        line.text = full;
        this.emit();
        // Speak each sentence as soon as it's complete instead of waiting
        // for the whole reply. That's the one trick a pipeline has.
        let m: RegExpMatchArray | null;
        while ((m = buffer.match(/[.!?]["”']?\s+/)) && m.index !== undefined) {
          const end = m.index + m[0].length;
          push(buffer.slice(0, end));
          buffer = buffer.slice(end);
        }
      }
      if (turn !== this.turn) return;
      streamDone = true;
      push(buffer);
      if (!sentences.length && !speechSynthesis.speaking && !speechSynthesis.pending) finish();
    } catch (err) {
      if (this.stopped || turn !== this.turn) return;
      this.fail(err instanceof Error ? err.message : "The model didn't answer. Try again.");
    }
  }

  private async *streamReply(): AsyncGenerator<string> {
    const { scenarioId, child } = this.opts;
    if (this.ai) {
      const stream = await this.ai.models.generateContentStream({
        model: "gemini-3.8-flash",
        contents: this.history.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
        config: { systemInstruction: buildSystemPrompt(getScenario(scenarioId), child), maxOutputTokens: 160 },
      });
      for await (const c of stream) if (c.text) yield c.text;
      return;
    }
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ scenarioId, child, history: this.history }),
      signal: this.abort?.signal,
    });
    if (!res.ok || !res.body) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.message || "The model didn't answer. Try again.");
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      yield decoder.decode(value, { stream: true });
    }
  }

  interrupt() {
    if (!this.speaking) return;
    this.turn++; // anything still streaming for the old reply is ignored
    speechSynthesis.cancel();
    const last = this.lines[this.lines.length - 1];
    if (last?.role === "tinu") {
      last.cutOff = true;
      if (last.text.trim()) this.history.push({ role: "model", text: `${last.text.trim()} [cut off by the parent]` });
    }
    this.emit();
    this.speaking = false;
    this.levels.output = 0;
    this.abort?.abort();
    this.listen();
  }

  private emit() {
    this.opts.onTranscript(this.lines.map((l) => ({ ...l })));
  }

  private loop = () => {
    if (this.stopped) return;
    this.levels.output *= 0.9;
    this.raf = requestAnimationFrame(this.loop);
  };

  private fail(message: string) {
    this.stop();
    this.opts.onState("error", message);
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) this.rec?.abort();
    else if (!this.rec && !this.speaking) this.listen();
  }

  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.rec?.abort();
    this.abort?.abort();
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    this.mic?.stop();
    this.levels = { input: 0, output: 0 };
  }
}
