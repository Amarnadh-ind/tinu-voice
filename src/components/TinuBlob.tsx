"use client";

import { useEffect, useRef } from "react";
import type { VoiceState } from "@/lib/engines/types";
import styles from "./TinuBlob.module.css";

interface Props {
  state: VoiceState;
  getLevels: () => { input: number; output: number };
}

const N = 10;
const CX = 120;
const CY = 124;
const R = 74;
const PHASES = Array.from({ length: N }, (_, i) => i * 2.399); // golden-angle offsets

// Closed Catmull-Rom spline through the points, as cubic Béziers.
function smoothPath(pts: [number, number][]): string {
  const n = pts.length;
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d + "Z";
}

function shape(t: number, energy: number, calm: boolean, scale = 1): string {
  const pts: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 - Math.PI / 2;
    // Four soft lobes give the cloud; the rest is motion on top.
    const lobes = 0.055 * Math.cos(4 * a + 0.7);
    const breathe = calm ? 0 : 0.028 * Math.sin(t * 1.3 + PHASES[i]);
    const voice = energy * (0.55 + 0.45 * Math.sin(t * 9 + PHASES[i] * 1.7));
    const r = R * scale * (1 + lobes + breathe + voice);
    pts.push([CX + Math.cos(a) * r, CY + Math.sin(a) * r * 0.94]);
  }
  return smoothPath(pts);
}

export default function TinuBlob({ state, getLevels }: Props) {
  const body = useRef<SVGPathElement>(null);
  const halo = useRef<SVGPathElement>(null);
  const eyes = useRef<SVGGElement>(null);
  const leftEye = useRef<SVGEllipseElement>(null);
  const rightEye = useRef<SVGEllipseElement>(null);
  const mouth = useRef<SVGPathElement>(null);
  const stateRef = useRef(state);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let energy = 0;
    let look = { x: 0, y: 0 };
    let nextBlink = performance.now() + 2500;
    let blinkUntil = 0;
    const start = performance.now();

    const frame = (now: number) => {
      const t = (now - start) / 1000;
      const s = stateRef.current;
      const { input, output } = getLevels();
      const level = s === "speaking" ? output : s === "listening" ? input : 0;
      const target = Math.min(0.16, level * (s === "speaking" ? 1.4 : 2.2)) * (calm ? 0.3 : 1);
      energy += (target - energy) * 0.25;

      body.current?.setAttribute("d", shape(t, energy, calm));
      halo.current?.setAttribute("d", shape(t * 0.8, energy * 0.6, calm, 1.17 + energy * 0.8));

      // Thinking: Tinu glances up and aside, the way people do.
      const want = s === "thinking" ? { x: 9, y: -9 } : s === "listening" ? { x: 0, y: -2 } : { x: 0, y: 0 };
      look = { x: look.x + (want.x - look.x) * 0.12, y: look.y + (want.y - look.y) * 0.12 };
      eyes.current?.setAttribute("transform", `translate(${look.x.toFixed(2)} ${look.y.toFixed(2)})`);

      if (!calm && now > nextBlink) {
        blinkUntil = now + 130;
        nextBlink = now + 2600 + Math.random() * 3200;
      }
      const eyeRy = now < blinkUntil ? 1.2 : s === "listening" ? 11 : s === "speaking" ? 8.5 : 9.5;
      leftEye.current?.setAttribute("ry", eyeRy.toFixed(1));
      rightEye.current?.setAttribute("ry", eyeRy.toFixed(1));

      // A "D" smile that opens wider as Tinu's voice gets louder.
      if (s === "speaking") {
        const depth = Math.min(10, 2.5 + output * 70);
        const my = CY + 15;
        mouth.current?.setAttribute("d", `M${CX - 10},${my} Q${CX},${(my + depth * 2).toFixed(1)} ${CX + 10},${my} Z`);
        mouth.current?.setAttribute("opacity", "1");
      } else {
        mouth.current?.setAttribute("opacity", "0");
      }

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [getLevels]);

  return (
    <svg className={styles.blob} data-state={state} viewBox="0 0 240 240" role="img" aria-label="Tinu">
      <path ref={halo} className={styles.halo} />
      <path ref={body} className={styles.body} />
      <g ref={eyes}>
        <ellipse ref={leftEye} className={styles.eye} cx={CX - 23} cy={CY - 8} rx={7.5} ry={9.5} />
        <ellipse ref={rightEye} className={styles.eye} cx={CX + 23} cy={CY - 8} rx={7.5} ry={9.5} />
        <path ref={mouth} className={styles.mouth} opacity={0} />
      </g>
    </svg>
  );
}
