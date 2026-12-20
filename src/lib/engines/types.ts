import type { ChildProfile, ScenarioId, VadSetting } from "../scenarios";

export type VoiceState = "idle" | "connecting" | "listening" | "thinking" | "speaking" | "error";
export type Mode = "realtime" | "pipeline";

export interface TranscriptLine {
  id: string;
  role: "parent" | "tinu";
  text: string;
  cutOff?: boolean;
}

export interface LatencyRun {
  id: string;
  at: string; // ISO time
  mode: Mode;
  vad: VadSetting | null; // realtime only
  ms: number; // end of parent's speech to first sound from Tinu
  // Pipeline only: where the time went.
  sttMs?: number;
  modelMs?: number;
  ttsMs?: number;
  scenario: ScenarioId;
  network?: string;
}

export interface EngineOptions {
  scenarioId: ScenarioId;
  child: ChildProfile;
  vad: VadSetting;
  userKey?: string;
  onState(state: VoiceState, detail?: string): void;
  onTranscript(lines: TranscriptLine[]): void;
  onRun(run: Omit<LatencyRun, "id" | "at" | "scenario" | "network">): void;
}

export interface VoiceEngine {
  start(): Promise<void>;
  stop(): void;
  setMuted(muted: boolean): void;
  // Pipeline can't hear the parent while it talks, so it needs a button.
  interrupt?(): void;
  // Read every frame by Tinu's face; kept off React state on purpose.
  levels: { input: number; output: number };
}

let counter = 0;
export const lineId = () => `l${Date.now().toString(36)}${(counter++).toString(36)}`;
