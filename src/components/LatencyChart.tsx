"use client";

import { useState } from "react";
import { SETUPS, type SetupStats } from "@/lib/runs";
import styles from "./LatencyChart.module.css";

const ms = (v: number) => `${Math.round(v).toLocaleString("en-IN")} ms`;

function niceMax(v: number) {
  const steps = [1000, 1500, 2000, 3000, 4000, 5000, 6000, 8000, 10000, 15000];
  return steps.find((s) => s >= v) ?? Math.ceil(v / 5000) * 5000;
}

const W = 560;
const LABEL_W = 132;
const ROW_H = 52;
const PAD_R = 16;

// One row per setup, one dot per reply, a tick at the median. A dot plot
// keeps every real run visible, so a single bad network blip can't hide
// inside an average.
export function DotPlot({ stats }: { stats: SetupStats[] }) {
  const [hover, setHover] = useState<{ x: number; y: number; text: string } | null>(null);
  const max = niceMax(Math.max(...stats.flatMap((s) => s.values.map((v) => v.ms))) * 1.05);
  const plotW = W - LABEL_W - PAD_R;
  const x = (v: number) => LABEL_W + (v / max) * plotW;
  const H = stats.length * ROW_H + 30;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);

  return (
    <div className={styles.wrap}>
      <svg viewBox={`0 0 ${W} ${H}`} className={styles.svg} role="img" aria-label="Reply delay per setup, each dot is one reply">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={4} y2={H - 24} className={styles.grid} />
            <text x={x(t)} y={H - 8} className={styles.axis} textAnchor="middle">
              {t === 0 ? "0" : `${(t / 1000).toLocaleString("en-IN", { maximumFractionDigits: 2 })} s`}
            </text>
          </g>
        ))}
        {stats.map((s, row) => {
          const cy = row * ROW_H + ROW_H / 2 + 2;
          const setup = SETUPS.find((d) => d.key === s.key)!;
          return (
            <g key={s.key}>
              <text x={0} y={cy - 4} className={styles.rowLabel}>
                {setup.label}
              </text>
              <text x={0} y={cy + 13} className={styles.rowSub}>
                {s.n} {s.n === 1 ? "reply" : "replies"}
              </text>
              {s.values.map((v, i) => {
                const jitter = ((i * 37) % 9) - 4;
                return (
                  <g key={v.id}>
                    <circle cx={x(v.ms)} cy={cy + jitter} r={5} className={styles.dot} data-setup={s.key} />
                    <circle
                      cx={x(v.ms)}
                      cy={cy + jitter}
                      r={11}
                      className={styles.hit}
                      tabIndex={0}
                      aria-label={`${setup.label}: ${ms(v.ms)}`}
                      onMouseEnter={() => setHover({ x: x(v.ms), y: cy + jitter, text: `${ms(v.ms)}, ${new Date(v.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` })}
                      onFocus={() => setHover({ x: x(v.ms), y: cy + jitter, text: ms(v.ms) })}
                      onMouseLeave={() => setHover(null)}
                      onBlur={() => setHover(null)}
                    />
                  </g>
                );
              })}
              <line x1={x(s.median)} x2={x(s.median)} y1={cy - 15} y2={cy + 15} className={styles.median} />
              <text
                x={Math.min(x(s.median) + 6, W - PAD_R)}
                y={cy - 17}
                className={styles.medianLabel}
                textAnchor={x(s.median) > W - 120 ? "end" : "start"}
              >
                {ms(s.median)}
              </text>
            </g>
          );
        })}
      </svg>
      {hover && (
        <div className={styles.tip} style={{ left: `${(hover.x / W) * 100}%`, top: `${(hover.y / H) * 100}%` }} role="status">
          {hover.text}
        </div>
      )}
      <p className={styles.key}>
        <span className={styles.keyDot} /> one reply <span className={styles.keyTick} /> median
      </p>
    </div>
  );
}

// Where a pipeline reply spends its time, using medians of each hand-off.
export function PipelineBreakdown({ stat }: { stat: SetupStats }) {
  const parts = [
    { key: "stt", label: "Speech-to-text", v: stat.sttMedian ?? 0 },
    { key: "model", label: "First sentence from the model", v: stat.modelMedian ?? 0 },
    { key: "tts", label: "Voice starts", v: stat.ttsMedian ?? 0 },
  ];
  const total = parts.reduce((a, p) => a + p.v, 0);
  if (!total) return null;
  return (
    <figure className={styles.breakdown}>
      <figcaption className={styles.breakdownTitle}>Where a pipeline reply waits (medians)</figcaption>
      <div className={styles.bar}>
        {parts.map((p) => (
          <span key={p.key} className={styles.seg} data-part={p.key} style={{ flexGrow: Math.max(p.v, total * 0.02) }} />
        ))}
      </div>
      <ul className={styles.parts}>
        {parts.map((p) => (
          <li key={p.key}>
            <span className={styles.swatch} data-part={p.key} />
            {p.label} <strong>{ms(p.v)}</strong>
          </li>
        ))}
      </ul>
    </figure>
  );
}

export function StatsTable({ stats }: { stats: SetupStats[] }) {
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">Setup</th>
          <th scope="col">Replies</th>
          <th scope="col">Median</th>
          <th scope="col">Slowest 10%</th>
        </tr>
      </thead>
      <tbody>
        {stats.map((s) => (
          <tr key={s.key}>
            <th scope="row">{SETUPS.find((d) => d.key === s.key)!.detail}</th>
            <td>{s.n}</td>
            <td>{ms(s.median)}</td>
            <td>{s.n >= 5 ? ms(s.p90) : "Need 5+"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
