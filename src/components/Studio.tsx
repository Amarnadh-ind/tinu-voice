"use client";

import { useCallback, useEffect, useState } from "react";
import type { LatencyRun, Mode } from "@/lib/engines/types";
import { loadRuns, saveRuns } from "@/lib/runs";
import { DEFAULT_CHILD, type ChildProfile, type ScenarioId, type VadSetting } from "@/lib/scenarios";
import Notebook from "./Notebook";
import VoiceApp from "./VoiceApp";
import { MoonIcon, SunIcon } from "./icons";
import styles from "./Studio.module.css";

export default function Studio({ repoUrl }: { repoUrl?: string }) {
  const [preview, setPreview] = useState(false);
  const [mode, setMode] = useState<Mode>("realtime");
  const [vad, setVad] = useState<VadSetting>("default");
  const [scenarioId, setScenarioId] = useState<ScenarioId>("tantrum-tv");
  const [child, setChild] = useState<ChildProfile>(DEFAULT_CHILD);
  const [runs, setRuns] = useState<LatencyRun[]>([]);
  const [userKey, setUserKey] = useState("");
  const [inCall, setInCall] = useState(false);
  const [night, setNight] = useState(false);

  useEffect(() => {
    // Hydrate from the browser once; the server render has no storage.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRuns(loadRuns());
    setPreview(new URLSearchParams(window.location.search).get("preview") === "1");
    setNight(document.documentElement.dataset.theme === "night");
  }, []);

  const toggleNight = () => {
    const next = !night;
    setNight(next);
    document.documentElement.dataset.theme = next ? "night" : "day";
    try {
      localStorage.setItem("tinu.theme", next ? "night" : "day");
    } catch {
      /* private mode */
    }
  };

  const addRun = useCallback(
    (run: Omit<LatencyRun, "id" | "at" | "scenario" | "network">) => {
      const conn = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection;
      setRuns((prev) => {
        const next = [
          ...prev,
          { ...run, id: crypto.randomUUID(), at: new Date().toISOString(), scenario: scenarioId, network: conn?.effectiveType },
        ];
        saveRuns(next);
        return next;
      });
    },
    [scenarioId],
  );

  const clearRuns = () => {
    setRuns([]);
    saveRuns([]);
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Talk to Tinu</h1>
          <p className={styles.lede}>
            A hands-free voice mode for TinyPal&rsquo;s parenting assistant, for the moments when you can&rsquo;t type. A working
            concept by Sai Sontem, not an official TinyPal product.
          </p>
        </div>
        <button
          type="button"
          className={styles.nightToggle}
          aria-pressed={night}
          onClick={toggleNight}
          title="Night light dims the screen so it won't light up a dark room"
        >
          {night ? <MoonIcon size={18} /> : <SunIcon size={18} />}
          <span>Night light {night ? "on" : "off"}</span>
        </button>
      </header>

      <main className={styles.layout}>
        <VoiceApp
          preview={preview}
          mode={mode}
          vad={vad}
          scenarioId={scenarioId}
          child={child}
          userKey={userKey}
          onScenario={setScenarioId}
          onChild={setChild}
          onRun={addRun}
          onCallChange={setInCall}
        />
        <Notebook
          mode={mode}
          vad={vad}
          runs={runs}
          inCall={inCall}
          userKey={userKey}
          onMode={setMode}
          onVad={setVad}
          onClear={clearRuns}
          onUserKey={setUserKey}
        />
      </main>

      <footer className={styles.footer}>
        <p>
          Built by Sai Sontem for TinyPal&rsquo;s Design Engineer (AI + Voice) role. Voice by Google Gemini Live.
          {repoUrl ? (
            <>
              {" "}
              <a href={repoUrl}>Read the code on GitHub</a>.
            </>
          ) : null}
        </p>
      </footer>
    </div>
  );
}
