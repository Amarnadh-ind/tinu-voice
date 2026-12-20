import { lineId, type EngineOptions, type TranscriptLine, type VoiceEngine } from "./types";

// A scripted walk-through for screenshots and for viewers without a mic.
// No model, no microphone, and it never writes to the latency log: the
// chart only ever shows real measurements.
const SCRIPT: { who: "parent" | "tinu"; text: string; cut?: boolean }[] = [
  { who: "tinu", text: "I'm here. Is Sam still on the floor, or has the screaming started to ease?" },
  { who: "parent", text: "Still screaming. He's kicking the sofa." },
  { who: "tinu", text: "Okay. Get down to his level, stay close, and say: \"You're really angry the TV stopped. I'm right here.\" Then just wait with him for a moment, and" , cut: true },
  { who: "parent", text: "He's throwing the remote now." },
  { who: "tinu", text: "Calmly pick up the remote and put it out of reach. Don't argue. Tell him, \"I won't let you throw. You can stomp your feet instead.\"" },
];

export class PreviewEngine implements VoiceEngine {
  levels = { input: 0, output: 0 };
  private timers: ReturnType<typeof setTimeout>[] = [];
  private raf = 0;
  private stopped = false;
  private mode: "idle" | "in" | "out" = "idle";
  private lines: TranscriptLine[] = [];

  constructor(private opts: EngineOptions) {}

  async start() {
    this.opts.onState("connecting");
    this.loop();
    let t = 700;
    const at = (ms: number, fn: () => void) => this.timers.push(setTimeout(() => !this.stopped && fn(), ms));
    at(t, () => this.opts.onState("thinking"));
    t += 600;
    for (const step of SCRIPT) {
      const words = step.text.split(" ");
      const dur = words.length * (step.who === "tinu" ? 260 : 300);
      at(t, () => {
        this.mode = step.who === "tinu" ? "out" : "in";
        this.opts.onState(step.who === "tinu" ? "speaking" : "listening");
        const line: TranscriptLine = { id: lineId(), role: step.who, text: "" };
        this.lines.push(line);
        words.forEach((_, i) =>
          at((i * dur) / words.length, () => {
            line.text = words.slice(0, i + 1).join(" ");
            this.opts.onTranscript(this.lines.map((l) => ({ ...l })));
          }),
        );
      });
      t += dur;
      at(t, () => {
        this.mode = "idle";
        if (step.cut) {
          const last = this.lines[this.lines.length - 1];
          if (last) last.cutOff = true;
          this.opts.onTranscript(this.lines.map((l) => ({ ...l })));
          this.opts.onState("listening");
        } else {
          this.opts.onState(step.who === "parent" ? "thinking" : "listening");
        }
      });
      t += step.cut ? 120 : step.who === "parent" ? 900 : 700;
    }
  }

  private loop = () => {
    if (this.stopped) return;
    const n = performance.now() / 1000;
    const wobble = Math.abs(Math.sin(n * 7.3) * Math.sin(n * 3.1));
    this.levels.input = this.mode === "in" ? 0.02 + wobble * 0.08 : 0.003;
    this.levels.output = this.mode === "out" ? 0.03 + wobble * 0.12 : 0;
    this.raf = requestAnimationFrame(this.loop);
  };

  setMuted() {}

  interrupt() {}

  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.timers.forEach(clearTimeout);
    this.levels = { input: 0, output: 0 };
  }
}
