import { Modality, type LiveConnectConfig } from "@google/genai";
import { buildSystemPrompt } from "./prompt";
import type { ChildProfile, Scenario, VadSetting } from "./scenarios";

export const LIVE_MODEL = process.env.GEMINI_LIVE_MODEL || "gemini-3.8-live";
export const TEXT_MODEL = process.env.GEMINI_TEXT_MODEL || "gemini-3.8-flash";
export const VOICE_NAME = process.env.GEMINI_VOICE || "Kore";

// Used by the server when it locks a token, and by the browser when a
// visitor brings their own key. Keeping one builder means both paths behave
// the same, and the latency numbers stay comparable.
export function buildLiveConfig(
  scenario: Scenario,
  child: ChildProfile,
  vad: VadSetting,
  voiceName: string = VOICE_NAME,
): LiveConnectConfig {
  const config: LiveConnectConfig = {
    responseModalities: [Modality.AUDIO],
    systemInstruction: buildSystemPrompt(scenario, child),
    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
    inputAudioTranscription: {},
    outputAudioTranscription: {},
  };
  if (vad !== "default") {
    config.realtimeInputConfig = {
      automaticActivityDetection: {
        silenceDurationMs: Number(vad),
        // Below about 100 ms the first syllable can get clipped.
        prefixPaddingMs: 120,
      },
    };
  }
  return config;
}
