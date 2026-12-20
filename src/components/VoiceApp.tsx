"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PipelineEngine } from "@/lib/engines/pipeline";
import { PreviewEngine } from "@/lib/engines/preview";
import { RealtimeEngine } from "@/lib/engines/realtime";
import type { EngineOptions, LatencyRun, Mode, TranscriptLine, VoiceEngine, VoiceState } from "@/lib/engines/types";
import { getScenario, SCENARIOS, type ChildProfile, type ScenarioId, type VadSetting } from "@/lib/scenarios";
import ConsentDialog from "./ConsentDialog";
import TinuBlob from "./TinuBlob";
import { EndIcon, MicIcon, MicOffIcon, StopIcon } from "./icons";
import styles from "./VoiceApp.module.css";

interface Props {
  preview: boolean;
  mode: Mode;
  vad: VadSetting;
  scenarioId: ScenarioId;
  child: ChildProfile;
  userKey: string;
  onScenario(id: ScenarioId): void;
  onChild(c: ChildProfile): void;
  onRun(run: Omit<LatencyRun, "id" | "at" | "scenario" | "network">): void;
  onCallChange(inCall: boolean): void;
}

const CAPTIONS: Record<VoiceState, string> = {
  idle: "",
  connecting: "Waking Tinu up",
  listening: "Listening. Talk whenever you're ready.",
  thinking: "Thinking",
  speaking: "Tinu is talking. Start speaking to cut in.",
  error: "",
};

const CONSENT_KEY = "tinu.consent.v1";

export default function VoiceApp(props: Props) {
  const { preview, mode, vad, scenarioId, child, userKey, onScenario, onChild, onRun, onCallChange } = props;
  const [state, setState] = useState<VoiceState>("idle");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  const [muted, setMuted] = useState(false);
  const [askConsent, setAskConsent] = useState(false);
  const engine = useRef<VoiceEngine | null>(null);
  const transcriptEnd = useRef<HTMLDivElement>(null);
  const scenario = getScenario(scenarioId);
  const active = state !== "idle" && state !== "error";

  const getLevels = useCallback(() => engine.current?.levels ?? { input: 0, output: 0 }, []);

  useEffect(() => onCallChange(active), [active, onCallChange]);
  useEffect(() => () => engine.current?.stop(), []);
  // Scroll the transcript box only. scrollIntoView would drag the whole
  // page on phones every time a new word arrived.
  useEffect(() => {
    const box = transcriptEnd.current?.parentElement;
    if (box) box.scrollTop = box.scrollHeight;
  }, [lines]);

  const begin = async () => {
    setError("");
    setNotice("");
    setLines([]);
    setMuted(false);
    const opts: EngineOptions = {
      scenarioId,
      child,
      vad,
      userKey: userKey || undefined,
      onState: (s, detail) => {
        setState(s);
        if (s === "error") setError(detail ?? "Something went wrong.");
        else if (detail) setNotice(detail);
      },
      onTranscript: setLines,
      onRun,
    };
    const e = preview ? new PreviewEngine(opts) : mode === "pipeline" ? new PipelineEngine(opts) : new RealtimeEngine(opts);
    engine.current = e;
    try {
      await e.start();
    } catch (err) {
      e.stop();
      setState("error");
      const msg = err instanceof Error ? err.message : String(err);
      setError(
        /Permission|NotAllowed/i.test(msg)
          ? "Tinu can't hear you yet. Allow the microphone in your browser's address bar, then start again."
          : msg,
      );
    }
  };

  const start = () => {
    let ok = preview;
    try {
      ok = ok || sessionStorage.getItem(CONSENT_KEY) === "yes";
    } catch {
      /* storage blocked: ask every time */
    }
    if (ok) void begin();
    else setAskConsent(true);
  };

  const end = () => {
    engine.current?.stop();
    engine.current = null;
    setState("idle");
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    engine.current?.setMuted(next);
  };

  return (
    <section className={styles.app} aria-label="Tinu voice mode" data-state={state}>
      {preview && <p className={styles.previewBadge}>Scripted preview, with no microphone or AI.</p>}

      {!active ? (
        <SetupView
          state={state}
          error={error}
          scenarioId={scenarioId}
          child={child}
          mode={mode}
          onScenario={onScenario}
          onChild={onChild}
          onStart={start}
          getLevels={getLevels}
        />
      ) : (
        <div className={styles.call}>
          <p className={styles.callFor}>
            {scenario.title} <span className={styles.callChild}>with {child.name}, {child.age}</span>
          </p>

          <div className={styles.stage}>
            <TinuBlob state={state} getLevels={getLevels} />
            <p className={styles.caption} aria-live="polite">
              {muted ? "You're muted. Tinu can't hear you." : mode === "pipeline" && state === "speaking" ? "Tinu is talking. Tap Stop to cut in." : CAPTIONS[state]}
              {state === "thinking" || state === "connecting" ? <span className={styles.dots} aria-hidden /> : null}
            </p>
            {notice && <p className={styles.notice}>{notice}</p>}
          </div>

          <div className={styles.transcript} aria-label="Conversation so far">
            {lines.length === 0 ? (
              <p className={styles.empty}>What you both say shows up here, so you can glance back at the steps.</p>
            ) : (
              lines.map((l) => (
                <p key={l.id} className={styles.line} data-role={l.role} data-cut={l.cutOff || undefined}>
                  <span className={styles.who}>{l.role === "tinu" ? "Tinu" : "You"}</span>
                  {l.text}
                  {l.cutOff && <span className={styles.cutNote}> (you cut in)</span>}
                </p>
              ))
            )}
            <div ref={transcriptEnd} />
          </div>

          <div className={styles.controls}>
            <button type="button" className={styles.ctrl} aria-pressed={muted} onClick={toggleMute}>
              {muted ? <MicOffIcon /> : <MicIcon />}
              <span>{muted ? "Unmute" : "Mute"}</span>
            </button>
            {mode === "pipeline" && !preview && (
              <button
                type="button"
                className={styles.ctrl}
                onClick={() => engine.current?.interrupt?.()}
                disabled={state !== "speaking"}
              >
                <StopIcon />
                <span>Stop Tinu</span>
              </button>
            )}
            <button type="button" className={`${styles.ctrl} ${styles.end}`} onClick={end}>
              <EndIcon />
              <span>End</span>
            </button>
          </div>
        </div>
      )}

      <ConsentDialog
        open={askConsent}
        onCancel={() => setAskConsent(false)}
        onAccept={() => {
          setAskConsent(false);
          try {
            sessionStorage.setItem(CONSENT_KEY, "yes");
          } catch {
            /* fine */
          }
          void begin();
        }}
      />
    </section>
  );
}

function SetupView(p: {
  state: VoiceState;
  error: string;
  scenarioId: ScenarioId;
  child: ChildProfile;
  mode: Mode;
  onScenario(id: ScenarioId): void;
  onChild(c: ChildProfile): void;
  onStart(): void;
  getLevels: () => { input: number; output: number };
}) {
  const { state, error, scenarioId, child, mode, onScenario, onChild, onStart, getLevels } = p;
  return (
    <div className={styles.setup}>
      <div className={styles.setupHead}>
        <TinuBlob state={state === "error" ? "error" : "idle"} getLevels={getLevels} />
        {state === "error" ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : (
          <p className={styles.setupIntro}>Tell Tinu what&rsquo;s going on, then just talk. You won&rsquo;t need to press anything.</p>
        )}
      </div>

      <fieldset className={styles.scenarios}>
        <legend className={styles.label}>What&rsquo;s happening?</legend>
        {SCENARIOS.map((s) => (
          <label key={s.id} className={styles.scenario}>
            <input
              type="radio"
              name="scenario"
              value={s.id}
              checked={scenarioId === s.id}
              onChange={() => onScenario(s.id)}
            />
            <span className={styles.scenarioText}>
              <span className={styles.scenarioTitle}>{s.title}</span>
              <span className={styles.scenarioSub}>{s.situation}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className={styles.childRow}>
        <label className={styles.field}>
          <span className={styles.label}>Child&rsquo;s first name</span>
          <input
            type="text"
            value={child.name}
            maxLength={20}
            autoComplete="off"
            onChange={(e) => onChild({ ...child, name: e.target.value })}
          />
        </label>
        <label className={`${styles.field} ${styles.ageField}`}>
          <span className={styles.label}>Age</span>
          <select value={child.age} onChange={(e) => onChild({ ...child, age: Number(e.target.value) })}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
      </div>

      <button type="button" className={styles.start} onClick={onStart}>
        <MicIcon size={22} />
        {state === "error" ? "Try again" : "Start talking to Tinu"}
      </button>
      <p className={styles.hint}>
        {mode === "realtime"
          ? "Headphones help: Tinu hears you better over its own voice."
          : "Pipeline mode works in Chrome and Edge. Tap Stop to cut Tinu off."}
      </p>
    </div>
  );
}
