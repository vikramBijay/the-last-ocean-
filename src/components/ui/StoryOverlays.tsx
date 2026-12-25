"use client";

import { Fragment } from "react";
import { motion, useTransform, type MotionValue } from "motion/react";

interface StoryOverlaysProps {
  progress: MotionValue<number>;
  reducedMotion: boolean;
  onReturnToSurface: () => void;
}

function MultilineText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <>
      {lines.map((line, i) => (
        <Fragment key={i}>
          {line}
          {i < lines.length - 1 ? <br /> : null}
        </Fragment>
      ))}
    </>
  );
}

/**
 * Restrained documentary typography overlays driven purely by GPU opacity &
 * subtle vertical drift via motion.dev. The ocean, lighting, and 3D creatures
 * remain the undisputed visual focus across all six scenes.
 */
export function StoryOverlays({
  progress,
  reducedMotion,
  onReturnToSurface,
}: StoryOverlaysProps) {
  const travel = reducedMotion ? 0 : 1;

  // Scene 1 — Opening Title (subtle fade + gentle upward release)
  const s1Opacity = useTransform(progress, [0, 0.09, 0.16], [1, 1, 0]);
  const s1Y = useTransform(progress, [0, 0.16], [0, -14 * travel]);
  const cueOpacity = useTransform(progress, [0, 0.04, 0.1], [1, 1, 0]);

  // Scene 2 — Into the Deep
  const s2Opacity = useTransform(progress, [0.15, 0.2, 0.25, 0.3], [0, 1, 1, 0]);
  const s2Y = useTransform(progress, [0.15, 0.3], [10 * travel, -8 * travel]);

  // Scene 3 — The Giants (cleanly exits by 0.49 with the whale)
  const s3Opacity = useTransform(progress, [0.30, 0.35, 0.44, 0.49], [0, 1, 1, 0]);
  const s3Y = useTransform(progress, [0.30, 0.49], [10 * travel, -8 * travel]);

  // Scene 4 — Lost Civilization
  const s4Opacity = useTransform(progress, [0.53, 0.58, 0.67, 0.72], [0, 1, 1, 0]);
  const s4Y = useTransform(progress, [0.53, 0.72], [10 * travel, -8 * travel]);

  // Scene 5 — The Abyss
  const s5Opacity = useTransform(progress, [0.74, 0.79, 0.85, 0.89], [0, 1, 1, 0]);
  const s5Y = useTransform(progress, [0.74, 0.89], [10 * travel, -8 * travel]);

  // Scene 6 — Final Reveal
  const s6Opacity = useTransform(progress, [0.90, 0.955, 1.0], [0, 1, 1]);
  const s6Y = useTransform(progress, [0.90, 1.0], [10 * travel, 0]);
  const s6Pointer = useTransform(s6Opacity, (v) => (v > 0.45 ? "auto" : "none"));

  return (
    <div className="fixed inset-0 z-30 pointer-events-none select-none overflow-hidden">
      {/* SCENE 1 — THE BEGINNING (elevated cleanly above horizon & shark path) */}
      <motion.div
        style={{ opacity: s1Opacity, y: s1Y }}
        className="absolute inset-0 flex flex-col items-center justify-start pt-[25vh] sm:pt-[24vh] md:pt-[23vh] px-6 text-center will-change-transform"
      >
        <p className="font-mono text-[8.5px] sm:text-[9px] md:text-[10px] tracking-[0.42em] text-cyan-50/68 uppercase mb-3 text-shadow-subtle">
          A Descent Into Uncharted Water
        </p>
        <h1 className="font-display font-normal tracking-[0.26em] sm:tracking-[0.3em] md:tracking-[0.34em] text-[clamp(1.6rem,4vw,3.3rem)] leading-[1.16] text-cyan-50/92 text-shadow-cinematic">
          <MultilineText text={"THE LAST\nOCEAN"} />
        </h1>
      </motion.div>

      <motion.div
        style={{ opacity: cueOpacity }}
        className="absolute bottom-7 inset-x-0 flex justify-center"
      >
        <div className="flex flex-col items-center gap-2.5 ocean-scroll-cue">
          <span className="font-mono text-[8px] tracking-[0.38em] text-cyan-100/50 uppercase text-shadow-subtle">
            Scroll to Dive
          </span>
          <span className="h-7 w-px bg-gradient-to-b from-cyan-100/45 to-transparent" />
        </div>
      </motion.div>

      {/* SCENE 2 — INTO THE DEEP (quiet lower-left documentary caption) */}
      <motion.div
        style={{ opacity: s2Opacity, y: s2Y }}
        className="absolute inset-0 flex flex-col items-start justify-end pb-[10vh] md:pb-[12vh] px-7 sm:px-10 md:px-16 lg:px-24 will-change-transform"
      >
        <div className="ocean-caption-scrim-left" aria-hidden="true" />
        <div className="relative">
          <span className="block font-mono text-[8.5px] md:text-[9px] tracking-[0.36em] text-cyan-100/52 uppercase mb-2 text-shadow-subtle">
            02 — 180 Meters
          </span>
          <h2 className="font-display font-normal text-[clamp(1.22rem,2.4vw,2.05rem)] tracking-[0.2em] text-cyan-50/90 leading-snug text-shadow-cinematic">
            INTO THE DEEP
          </h2>
          <p className="mt-2 max-w-sm text-xs md:text-[13px] font-light leading-relaxed text-cyan-100/58 text-shadow-subtle">
            Sunlight fractures and dissolves. Pressure rises, silence deepens, and
            every breath from the surface fades behind you.
          </p>
        </div>
      </motion.div>

      {/* SCENE 3 — THE GIANTS (minimal lower-center label keeping whale unobstructed) */}
      <motion.div
        style={{ opacity: s3Opacity, y: s3Y }}
        className="absolute inset-0 flex flex-col items-center justify-end pb-[8vh] md:pb-[9vh] px-6 text-center will-change-transform"
      >
        <div className="ocean-caption-scrim-bottom" aria-hidden="true" />
        <div className="relative">
          <span className="block font-mono text-[8.5px] md:text-[9px] tracking-[0.36em] text-cyan-100/52 uppercase mb-1.5 text-shadow-subtle">
            03 — 620 Meters
          </span>
          <h2 className="font-display font-normal text-[clamp(1.2rem,2.3vw,1.98rem)] tracking-[0.24em] text-cyan-50/90 text-shadow-cinematic">
            THE GIANTS
          </h2>
          <p className="mt-2 max-w-sm mx-auto text-xs md:text-[13px] font-light leading-relaxed text-cyan-100/58 text-shadow-subtle">
            Out of the blue void, a sovereign silhouette crosses the current.
          </p>
        </div>
      </motion.div>

      {/* SCENE 4 — LOST CIVILIZATION (restrained lower-right caption freeing citadel & fish) */}
      <motion.div
        style={{ opacity: s4Opacity, y: s4Y }}
        className="absolute inset-0 flex flex-col items-end justify-end pb-[10vh] md:pb-[11vh] px-7 sm:px-10 md:px-16 lg:px-24 text-right will-change-transform"
      >
        <div className="ocean-caption-scrim-right" aria-hidden="true" />
        <div className="relative">
          <span className="block font-mono text-[8.5px] md:text-[9px] tracking-[0.36em] text-cyan-100/52 uppercase mb-2 text-shadow-subtle">
            04 — 1,480 Meters
          </span>
          <h2 className="font-display font-normal text-[clamp(1.22rem,2.4vw,2.05rem)] tracking-[0.22em] text-cyan-50/90 text-shadow-cinematic">
            LOST CIVILIZATION
          </h2>
          <p className="mt-2 max-w-sm ml-auto text-xs md:text-[13px] font-light leading-relaxed text-cyan-100/58 text-shadow-subtle">
            Monoliths and broken arches lie suspended in perpetual twilight,
            reclaimed by salt and drifting schools of silver.
          </p>
        </div>
      </motion.div>

      {/* SCENE 5 — THE ABYSS (shifted low-left so center jellyfish remain focal) */}
      <motion.div
        style={{ opacity: s5Opacity, y: s5Y }}
        className="absolute inset-0 flex flex-col items-start justify-end pb-[12vh] md:pb-[15vh] px-7 sm:px-10 md:px-16 lg:px-24 will-change-transform"
      >
        <div className="ocean-caption-scrim-left" aria-hidden="true" />
        <div className="relative">
          <span className="block font-mono text-[8.5px] md:text-[9px] tracking-[0.36em] text-cyan-100/52 uppercase mb-2 text-shadow-subtle">
            05 — 3,420 Meters
          </span>
          <h2 className="font-display font-normal text-[clamp(1.22rem,2.4vw,2.05rem)] tracking-[0.24em] text-cyan-50/90 text-shadow-cinematic">
            THE ABYSS
          </h2>
          <p className="mt-2 max-w-xs text-xs md:text-[13px] font-light leading-relaxed text-cyan-100/56 text-shadow-subtle">
            No ray from the sky survives this trench. Only cold bioluminescence
            breathes in the dark.
          </p>
        </div>
      </motion.div>

      {/* SCENE 6 — FINAL REVEAL (poetic, understated closing frame) */}
      <motion.div
        style={{ opacity: s6Opacity, y: s6Y, pointerEvents: s6Pointer }}
        className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center will-change-transform"
      >
        <span className="font-mono text-[8.5px] md:text-[9.5px] tracking-[0.4em] text-cyan-100/52 uppercase mb-4 text-shadow-subtle">
          3,850 Meters — Abyssal Floor
        </span>
        <h2 className="font-display font-normal max-w-2xl text-[clamp(1.35rem,2.85vw,2.5rem)] tracking-[0.22em] leading-[1.3] text-cyan-50/90 text-shadow-cinematic">
          <MultilineText text={"THE OCEAN IS STILL\nFULL OF SECRETS."} />
        </h2>
        <button
          type="button"
          onClick={onReturnToSurface}
          className="mt-9 group inline-flex items-center gap-2.5 rounded-full border border-cyan-200/25 bg-[#020c18]/40 px-6 py-2.5 font-mono text-[9px] md:text-[9.5px] tracking-[0.3em] text-cyan-100/80 uppercase backdrop-blur-sm transition-colors duration-300 hover:border-cyan-100/55 hover:text-cyan-50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-200/70"
        >
          <span className="transition-transform duration-300 group-hover:-translate-y-0.5">
            ↑
          </span>
          Return to Surface
        </button>
      </motion.div>
    </div>
  );
}
