import { GoogleGenAI, type LiveConnectConfig, type LiveServerMessage, type Session } from "@google/genai";
import { openMic, bytesToBase64, SpeechClock, type Mic } from "../audio/mic";
import { PcmPlayer } from "../audio/player";
import { buildLiveConfig } from "../liveConfig";
import { buildGreetingCue } from "../prompt";
import { getScenario } from "../scenarios";
import { lineId, type EngineOptions, type TranscriptLine, type VoiceEngine } from "./types";

// One continuous audio stream both ways. Gemini decides when the parent has
// finished (server-side voice activity detection), and the browser keeps its
// own clock of when they actually went quiet so we can time the gap honestly.
export class RealtimeEngine implements VoiceEngine {
  levels = { input: 0, output: 0 };
  private session: Session | null = null;
  private mic: Mic | null = null;
  private player: PcmPlayer | null = null;
  private clock = new SpeechClock();
  private lines: TranscriptLine[] = [];
  private parentLine: TranscriptLine | null = null;
  private tinuLine: TranscriptLine | null = null;
  private muted = false;
  private sentStreamEnd = false;
  private turnEndAt: number | null = null; // when the parent last stopped talking
  private awaitingFirstAudio = false;
  private thinkingTimer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  private raf = 0;

  constructor(private opts: EngineOptions) {}

  async start() {
    const { opts } = this;
    opts.onState("connecting");
    this.player = new PcmPlayer();
    await this.player.resume();
    this.player.onDrained = () => {
      if (!this.stopped && this.state === "speaking") this.setState("listening");
    };

    let ai: GoogleGenAI;
    let model: string;
    let config: LiveConnectConfig;
    const scenario = getScenario(opts.scenarioId);
    if (opts.userKey) {
      ai = new GoogleGenAI({ apiKey: opts.userKey });
      model = "gemini-3.8-live";
      config = buildLiveConfig(scenario, opts.child, opts.vad);
    } else {
      const res = await fetch("/api/token", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scenarioId: opts.scenarioId, child: opts.child, vad: opts.vad }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Couldn't start a voice session.");
      ai = new GoogleGenAI({ apiKey: data.token, httpOptions: { apiVersion: "v1alpha" } });
      model = data.model;
      config = data.config;
    }

    this.session = await ai.live.connect({
      model,
      config,
      callbacks: {
        onmessage: (m) => this.onMessage(m),
        onerror: () => this.fail("The voice connection dropped. Check your internet and start again."),
        onclose: (e) => {
          if (!this.stopped) this.fail(e.reason ? `Session ended: ${e.reason}` : "The session ended. Start again to keep talking.");
        },
      },
    });

    this.mic = await openMic(({ pcm, rms }) => this.onMicChunk(pcm, rms));
    this.loop();

    // Let Tinu open the conversation. Not timed: nobody spoke yet.
    this.session.sendClientContent({
      turns: [{ role: "user", parts: [{ text: buildGreetingCue(scenario, opts.child) }] }],
      turnComplete: true,
    });
    this.setState("thinking");
  }

  private state: string = "idle";
  private setState(s: "listening" | "thinking" | "speaking") {
    this.state = s;
    this.opts.onState(s);
  }

  private onMicChunk(pcm: ArrayBuffer, rms: number) {
    if (!this.session || this.stopped) return;
    const now = performance.now();
    this.levels.input = this.muted ? 0 : rms;
    if (this.muted) {
      if (!this.sentStreamEnd) {
        this.session.sendRealtimeInput({ audioStreamEnd: true });
        this.sentStreamEnd = true;
      }
      return;
    }
    this.sentStreamEnd = false;
    this.session.sendRealtimeInput({ audio: { data: bytesToBase64(pcm), mimeType: "audio/pcm;rate=16000" } });

    const edge = this.clock.feed(rms, now);
    if (edge === "start" && this.state !== "speaking") {
      this.clearThinkingTimer();
      if (this.state === "thinking" && !this.awaitingFirstAudio) this.setState("listening");
    }
    if (edge === "end" && this.state !== "speaking") {
      this.turnEndAt = this.clock.lastVoiceAt;
      this.awaitingFirstAudio = true;
      this.setState("thinking");
      // If Gemini decides that was just a cough, go back to listening.
      this.clearThinkingTimer();
      this.thinkingTimer = setTimeout(() => {
        if (this.state === "thinking") {
          this.awaitingFirstAudio = false;
          this.setState("listening");
        }
      }, 6000);
    }
  }

  private onMessage(msg: LiveServerMessage) {
    const content = msg.serverContent;
    if (msg.goAway) {
      this.opts.onState(this.state as never, "This session is about to time out. Start a new one in a moment.");
    }
    if (!content) return;

    if (content.interrupted) {
      this.player?.flush();
      if (this.tinuLine) this.tinuLine.cutOff = true;
      this.tinuLine = null;
      this.emitLines();
      this.setState("listening");
    }

    if (content.inputTranscription?.text) {
      if (!this.parentLine) {
        this.parentLine = { id: lineId(), role: "parent", text: "" };
        this.lines.push(this.parentLine);
      }
      this.parentLine.text += content.inputTranscription.text;
      this.emitLines();
    }

    const parts = content.modelTurn?.parts ?? [];
    for (const part of parts) {
      const data = part.inlineData?.data;
      if (!data || !this.player) continue;
      const heardAt = this.player.enqueue(data);
      if (this.state !== "speaking") {
        this.clearThinkingTimer();
        this.parentLine = null; // next words from the parent start a new line
        if (this.awaitingFirstAudio && this.turnEndAt !== null && !this.clock.speaking) {
          const ms = heardAt - this.turnEndAt;
          if (ms > 0 && ms < 15000) this.opts.onRun({ mode: "realtime", vad: this.opts.vad, ms });
        }
        this.awaitingFirstAudio = false;
        this.turnEndAt = null;
        this.setState("speaking");
      }
    }

    if (content.outputTranscription?.text) {
      if (!this.tinuLine) {
        this.tinuLine = { id: lineId(), role: "tinu", text: "" };
        this.lines.push(this.tinuLine);
      }
      this.tinuLine.text += content.outputTranscription.text;
      this.emitLines();
    }

    if (content.turnComplete) {
      this.tinuLine = null;
      if (!this.player?.playing && this.state === "speaking") this.setState("listening");
    }
  }

  private emitLines() {
    this.opts.onTranscript(this.lines.map((l) => ({ ...l })));
  }

  private loop = () => {
    if (this.stopped) return;
    this.levels.output = this.player?.level() ?? 0;
    this.raf = requestAnimationFrame(this.loop);
  };

  private clearThinkingTimer() {
    if (this.thinkingTimer) clearTimeout(this.thinkingTimer);
    this.thinkingTimer = null;
  }

  private fail(message: string) {
    if (this.stopped) return;
    this.stop();
    this.opts.onState("error", message);
  }

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.clearThinkingTimer();
    this.mic?.stop();
    this.player?.close();
    try {
      this.session?.close();
    } catch {
      /* already closed */
    }
    this.session = null;
    this.levels = { input: 0, output: 0 };
  }
}
