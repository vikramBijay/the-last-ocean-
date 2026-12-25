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
      <header className="fixed top-5 left-5 sm:top-6 sm:left-7 md:top-7 md:left-9 z-30 pointer-events-none select-none flex items-center gap-2.5">
        <span className="h-px w-4 bg-cyan-200/40" />
        <span className="font-mono text-[8.5px] md:text-[9.5px] tracking-[0.34em] text-cyan-100/55 uppercase">
          The Last Ocean
        </span>
      </header>

      <div
        className="fixed top-5 right-5 sm:top-6 sm:right-7 md:top-7 md:right-9 z-30 pointer-events-none select-none text-right"
        aria-hidden="true"
      >
        <div className="font-mono text-[10px] md:text-[11px] tracking-[0.22em] text-cyan-100/68 tabular-nums">
          {meters.toLocaleString("en-US")} m
        </div>
        <div className="mt-0.5 flex items-center justify-end gap-1.5 font-mono text-[8px] md:text-[9px] tracking-[0.24em] text-cyan-100/38 uppercase">
          <span>{active.index}</span>
          <span>/</span>
          <span>{active.title}</span>
        </div>
      </div>

      <div
        className="hidden sm:flex fixed right-7 md:right-9 top-1/2 -translate-y-1/2 z-30 pointer-events-none select-none flex-col items-center gap-2.5"
        aria-hidden="true"
      >
        <span className="font-mono text-[7.5px] tracking-[0.2em] text-cyan-100/30">0m</span>
        <div className="relative h-28 w-[1px] bg-cyan-100/12 overflow-hidden">
          <motion.div
            className="absolute inset-0 origin-top bg-gradient-to-b from-cyan-100/45 to-cyanGlow-300/65"
            style={{ scaleY }}
          />
        </div>
        <span className="font-mono text-[7.5px] tracking-[0.2em] text-cyan-100/30">3.8k</span>
      </div>
    </>
  );
}
