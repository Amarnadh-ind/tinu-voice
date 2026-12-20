"use client";

import { useMemo, useState } from "react";
import type { LatencyRun, Mode } from "@/lib/engines/types";
import { runsToCsv, statsBySetup } from "@/lib/runs";
import { VAD_OPTIONS, type VadSetting } from "@/lib/scenarios";
import { DotPlot, PipelineBreakdown, StatsTable } from "./LatencyChart";
import styles from "./Notebook.module.css";

interface Props {
  mode: Mode;
  vad: VadSetting;
  runs: LatencyRun[];
  inCall: boolean;
  userKey: string;
  onMode(m: Mode): void;
  onVad(v: VadSetting): void;
  onClear(): void;
  onUserKey(k: string): void;
}

export default function Notebook({ mode, vad, runs, inCall, userKey, onMode, onVad, onClear, onUserKey }: Props) {
  const [asTable, setAsTable] = useState(false);
  const stats = useMemo(() => statsBySetup(runs), [runs]);
  const pipeline = stats.find((s) => s.key === "pipeline");

  const download = () => {
    const blob = new Blob([runsToCsv(runs)], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `tinu-latency-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <aside className={styles.notebook}>
      <section aria-labelledby="lab-title">
        <h2 id="lab-title" className={styles.h2}>
          How long Tinu takes to answer
        </h2>
        <p className={styles.p}>
          Each reply is timed from the moment you stop talking to the first sound from Tinu, in your browser and on your
          network. Switch setups between calls to compare them.
        </p>

        <div className={styles.controls}>
          <div className={styles.segmented} role="radiogroup" aria-label="Voice setup">
            {(["realtime", "pipeline"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                disabled={inCall}
                onClick={() => onMode(m)}
              >
                {m === "realtime" ? "Realtime" : "Pipeline"}
              </button>
            ))}
          </div>
          {mode === "realtime" && (
            <label className={styles.inline}>
              <span>Wait after you stop</span>
              <select value={vad} disabled={inCall} onChange={(e) => onVad(e.target.value as VadSetting)}>
                {VAD_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <p className={styles.small}>
          {mode === "realtime"
            ? "Realtime streams your voice to Gemini Live and streams audio back. The wait setting is how long Gemini listens to silence before it decides you've finished."
            : "Pipeline is the usual first build: the browser turns speech into text, Gemini Flash writes a reply, and the browser reads it out, starting at the first full sentence."}
          {inCall ? " End the call to change this." : ""}
        </p>

        {stats.length === 0 ? (
          <p className={styles.empty}>
            No replies timed yet. Have a short back-and-forth with Tinu and each answer lands here as a dot.
          </p>
        ) : (
          <>
            {asTable ? <StatsTable stats={stats} /> : <DotPlot stats={stats} />}
            {pipeline && !asTable && <PipelineBreakdown stat={pipeline} />}
            <div className={styles.labActions}>
              <button type="button" className={styles.textBtn} onClick={() => setAsTable((v) => !v)}>
                {asTable ? "Show the chart" : "Show as a table"}
              </button>
              <button type="button" className={styles.textBtn} onClick={download}>
                Download CSV
              </button>
              <button type="button" className={styles.textBtn} onClick={onClear}>
                Clear timings
              </button>
            </div>
          </>
        )}
      </section>

      <section aria-labelledby="notes-title">
        <h2 id="notes-title" className={styles.h2}>
          Why it works this way
        </h2>
        <dl className={styles.notes}>
          <dt>No button to hold</dt>
          <dd>
            Parents reach for help mid-meltdown, often with a child on one arm. Tinu listens the whole time and decides when
            you&rsquo;ve finished, so you never need a free thumb.
          </dd>
          <dt>You can talk over it</dt>
          <dd>
            When you start speaking, Tinu stops mid-word and the transcript marks where you cut in. Real conversations
            overlap, and a parent shouldn&rsquo;t have to wait out advice that no longer fits.
          </dd>
          <dt>One step, then quiet</dt>
          <dd>
            Spoken answers are capped at a few short sentences with one thing to do, often the exact words to say. You can
            hold that in your head; you can&rsquo;t hold a list.
          </dd>
          <dt>A screen that stays dim</dt>
          <dd>
            Night light turns on after 9 pm, so checking the phone in a dark room doesn&rsquo;t wake anyone. Tinu&rsquo;s face is
            the brightest thing on the screen, so you can tell at a glance whether it&rsquo;s listening or talking.
          </dd>
          <dt>Knows where to stop</dt>
          <dd>
            Tinu gives everyday behaviour guidance only. It won&rsquo;t name medicines or diagnose, and anything that sounds like
            danger gets one instruction: call 112, or your local emergency number.
          </dd>
          <dt>Says where your voice goes</dt>
          <dd>
            A phone in a family room hears the child too. Before the mic turns on, a short screen explains what&rsquo;s sent and
            what&rsquo;s kept, in plain words.
          </dd>
        </dl>
      </section>

      <section aria-labelledby="cut-title">
        <h2 id="cut-title" className={styles.h2}>
          Left out to ship it
        </h2>
        <p className={styles.p}>
          Accounts and saved history, real TinyPal goal content, a mode for children to talk to Tinu directly, and
          languages beyond what Gemini picks up on its own. Each needs research with parents first, and a child-facing
          mode needs a much stricter safety review.
        </p>
      </section>

      <details className={styles.settings}>
        <summary>Use your own Gemini key</summary>
        <p className={styles.small}>
          If the demo runs out of free quota, paste a free key from Google AI Studio. It stays in this tab&rsquo;s memory and
          goes straight to Google, never to this site&rsquo;s server.
        </p>
        <label className={styles.keyField}>
          <span className={styles.srOnly}>Gemini API key</span>
          <input
            type="password"
            value={userKey}
            autoComplete="off"
            spellCheck={false}
            placeholder="Paste a key"
            onChange={(e) => onUserKey(e.target.value.trim())}
          />
        </label>
      </details>
    </aside>
  );
}
