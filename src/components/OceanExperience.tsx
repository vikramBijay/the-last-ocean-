"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMotionValueEvent, useScroll, useSpring } from "motion/react";
import { OceanCanvas } from "@/components/scene/OceanCanvas";
import { DepthMeter } from "@/components/ui/DepthMeter";
import { StoryOverlays } from "@/components/ui/StoryOverlays";
import { Preloader } from "@/components/ui/Preloader";
import { OceanAudio } from "@/components/ui/OceanAudio";
import { SCENE_CHAPTERS, SCROLL_TRACK_VH, progressToDepth } from "@/lib/scenes";
import { scrollState } from "@/lib/scrollState";

/**
 * Lightweight scroll orchestrator powered solely by motion.dev
 * (replaces GSAP + ScrollTrigger + Lenis + 3 separate DOM rAF loops).
 */
export function OceanExperience() {
  const trackRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [lowSpec, setLowSpec] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const handleReady = useCallback(() => {
    setReady(true);
  }, []);

  // Safety timeout so preloader never stalls on slow hardware
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 4000);
    return () => clearTimeout(timer);
  }, []);

  // Auto-detect viewport size, reduced-motion, and low-spec 4GB devices
  useEffect(() => {
    const updateMedia = () => {
      const mobile = window.innerWidth < 768;
      const nav = navigator as Navigator & { deviceMemory?: number };
      const lowMem = typeof nav.deviceMemory === "number" && nav.deviceMemory <= 4;
      const lowCpu = typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency <= 4;
      const isLow = mobile || lowMem || lowCpu;
      setIsMobile(mobile);
      setLowSpec(isLow);
      scrollState.isMobile = mobile;
    };

    const motionMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => {
      setReducedMotion(motionMq.matches);
      scrollState.reducedMotion = motionMq.matches;
    };

    updateMedia();
    updateMotion();
    window.addEventListener("resize", updateMedia);
    motionMq.addEventListener("change", updateMotion);

    const onPointerMove = (e: PointerEvent) => {
      if (scrollState.reducedMotion) return;
      scrollState.pointerX = (e.clientX / window.innerWidth) * 2 - 1;
      scrollState.pointerY = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    return () => {
      window.removeEventListener("resize", updateMedia);
      motionMq.removeEventListener("change", updateMotion);
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ["start start", "end end"],
  });

  // Smooth spring replaces Lenis inertia cleanly with zero extra ticker overhead
  const smoothScroll = useSpring(scrollYProgress, {
    stiffness: reducedMotion ? 1000 : 120,
    damping: reducedMotion ? 100 : 28,
    mass: 0.4,
    restDelta: 0.0005,
  });

  const activeProgress = reducedMotion ? scrollYProgress : smoothScroll;

  useMotionValueEvent(activeProgress, "change", (latest) => {
    const safeLatest = Number.isFinite(latest) ? Math.max(0, Math.min(1, latest)) : 0;
    const prev = scrollState.progress;
    scrollState.progress = safeLatest;
    scrollState.velocity = (safeLatest - prev) * 60;
    scrollState.depthMeters = progressToDepth(safeLatest);
    for (let i = 0; i < SCENE_CHAPTERS.length; i++) {
      const ch = SCENE_CHAPTERS[i];
      if (safeLatest >= ch.start && safeLatest <= ch.end) {
        scrollState.activeScene = i;
        break;
      }
    }
  });

  const handleReturnToSurface = useCallback(() => {
    window.scrollTo({
      top: 0,
      behavior: scrollState.reducedMotion ? "auto" : "smooth",
    });
  }, []);

  return (
    <main className="relative w-full bg-[#01040a] overflow-x-clip">
      <Preloader ready={ready} />

      {/* Persistent fixed lightweight 3D underwater stage */}
      <OceanCanvas isMobile={isMobile} lowSpec={lowSpec} onReady={handleReady} />

      {/* Pure CSS theatrical vignette (heavy SVG turbulence grain removed for 4GB speed) */}
      <div className="ocean-vignette" aria-hidden="true" />

      {/* motion.dev-powered depth HUD */}
      <DepthMeter progress={activeProgress} />

      {/* Continuous looping ocean soundtrack with minimal mute toggle */}
      <OceanAudio />

      {/* motion.dev-powered editorial typography overlays */}
      <StoryOverlays
        progress={activeProgress}
        reducedMotion={reducedMotion}
        onReturnToSurface={handleReturnToSurface}
      />

      {/* Continuous vertical scroll track powering all 6 scenes */}
      <div
        ref={trackRef}
        className="relative z-10 w-full pointer-events-none"
        style={{ height: `${SCROLL_TRACK_VH}vh` }}
        aria-label="Scrollable deep ocean timeline"
      >
        {SCENE_CHAPTERS.map((chapter) => (
          <section
            key={chapter.id}
            id={chapter.id}
            className="sr-only"
            aria-label={`${chapter.title} (${chapter.depthRange}): ${chapter.subtitle}`}
          >
            <h2>{chapter.title}</h2>
            <p>{chapter.subtitle}</p>
          </section>
        ))}
      </div>
    </main>
  );
}
