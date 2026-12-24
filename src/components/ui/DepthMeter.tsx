"use client";

import { useState } from "react";
import { motion, useMotionValueEvent, useTransform, type MotionValue } from "motion/react";
import { SCENE_CHAPTERS, progressToDepth } from "@/lib/scenes";

/**
 * Lightweight depth HUD powered directly by motion.dev MotionValues —
 * ZERO extra requestAnimationFrame loops!
 */
export function DepthMeter({ progress }: { progress: MotionValue<number> }) {
  const [meters, setMeters] = useState(0);
  const [chapterIdx, setChapterIdx] = useState(0);

  const scaleY = useTransform(progress, [0, 1], [0.02, 1]);

  useMotionValueEvent(progress, "change", (p) => {
    const clamped = Math.max(0, Math.min(1, p));
    const nextMeters = Math.round(progressToDepth(clamped));
    setMeters((prev) => (prev === nextMeters ? prev : nextMeters));

    let nextIdx = 0;
    for (let i = 0; i < SCENE_CHAPTERS.length; i++) {
      if (clamped >= SCENE_CHAPTERS[i].start && clamped <= SCENE_CHAPTERS[i].end) {
        nextIdx = i;
        break;
      }
    }
    setChapterIdx((prev) => (prev === nextIdx ? prev : nextIdx));
  });

  const active = SCENE_CHAPTERS[chapterIdx];

  return (
    <>
      <header className="fixed top-6 left-6 md:top-8 md:left-10 z-30 pointer-events-none select-none flex items-center gap-3">
        <span className="h-px w-6 bg-cyanGlow-400/60" />
        <span className="font-mono text-[10px] md:text-[11px] tracking-[0.3em] text-cyan-100/75 uppercase">
          The Last Ocean
        </span>
      </header>

      <div
        className="fixed top-6 right-6 md:top-8 md:right-10 z-30 pointer-events-none select-none text-right"
        aria-hidden="true"
      >
        <div className="font-mono text-[11px] md:text-xs tracking-[0.22em] text-cyan-200/85 tabular-nums">
          {meters.toLocaleString("en-US")} m
        </div>
        <div className="mt-1 flex items-center justify-end gap-2 font-mono text-[9px] md:text-[10px] tracking-[0.24em] text-cyan-100/45 uppercase">
          <span>{active.index}</span>
          <span>/</span>
          <span>{active.title}</span>
        </div>
      </div>

      <div
        className="hidden sm:flex fixed right-6 md:right-10 top-1/2 -translate-y-1/2 z-30 pointer-events-none select-none flex-col items-center gap-3"
        aria-hidden="true"
      >
        <span className="font-mono text-[8px] tracking-[0.2em] text-cyan-100/35">0m</span>
        <div className="relative h-36 w-[1px] bg-cyan-100/15 overflow-hidden">
          <motion.div
            className="absolute inset-0 origin-top bg-gradient-to-b from-cyanGlow-300/70 to-cyanGlow-400"
            style={{ scaleY }}
          />
        </div>
        <span className="font-mono text-[8px] tracking-[0.2em] text-cyan-100/35">3.8k</span>
      </div>
    </>
  );
}
