"use client";

import { Fragment, useEffect, useRef } from "react";
import { motion, useTransform, type MotionValue } from "motion/react";
import {
  MAX_RIPPLES,
  RIPPLE_DURATION,
  rippleState,
  subscribeRippleStart,
} from "@/lib/ripples";

interface StoryOverlaysProps {
  progress: MotionValue<number>;
  reducedMotion: boolean;
  onReturnToSurface: () => void;
}

interface LetterState {
  x: number;
  y: number;
  rot: number;
}

/**
 * Splits a headline string into lightweight nested inline-block spans:
 * - Outer span: pure CSS subtle underwater buoyancy float (GPU only, staggered)
 * - Inner span: viscous ripple-driven wave displacement (0% JS CPU when settled)
 */
function WaveHeadline({
  text,
  register,
}: {
  text: string;
  register: (el: HTMLSpanElement | null) => void;
}) {
  const lines = text.split("\n");
  let charIdx = 0;
  return (
    <>
      {lines.map((line, li) => (
        <Fragment key={li}>
          {Array.from(line).map((ch, ci) => {
            if (ch === " ") {
              return (
                <span key={ci} className="inline-block w-[0.34em]" aria-hidden="true">
                  {"\u00A0"}
                </span>
              );
            }
            const delay = `${-((charIdx++ * 0.42) % 6.2).toFixed(2)}s`;
            return (
              <span
                key={ci}
                className="inline-block ocean-letter-drift"
                style={{ animationDelay: delay }}
              >
                <span ref={register} className="inline-block will-change-transform">
                  {ch}
                </span>
              </span>
            );
          })}
          {li < lines.length - 1 ? <br /> : null}
        </Fragment>
      ))}
    </>
  );
}

/**
 * Editorial HTML typography layers driven purely by motion.dev GPU transforms,
 * plus organic viscous underwater letter-wave displacement synchronized to
 * active water ripples (zero snapping, zero feedback bounce, 0% CPU when settled).
 */
export function StoryOverlays({
  progress,
  reducedMotion,
  onReturnToSurface,
}: StoryOverlaysProps) {
  const letterElsRef = useRef<HTMLSpanElement[]>([]);
  const letterStatesRef = useRef<LetterState[]>([]);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  const registerLetter = (el: HTMLSpanElement | null) => {
    if (el && !letterElsRef.current.includes(el)) {
      letterElsRef.current.push(el);
      letterStatesRef.current.push({ x: 0, y: 0, rot: 0 });
    }
  };

  // Run viscous wave displacement while ripples expand AND while letters gently settle back
  useEffect(() => {
    if (reducedMotion) return;

    const resetLetters = () => {
      const els = letterElsRef.current;
      const states = letterStatesRef.current;
      for (let i = 0; i < els.length; i++) {
        els[i].style.transform = "";
        states[i].x = 0;
        states[i].y = 0;
        states[i].rot = 0;
      }
    };

    const tick = (now: number) => {
      const dt =
        lastTimeRef.current > 0
          ? Math.min((now - lastTimeRef.current) / 1000, 0.05)
          : 0.016;
      lastTimeRef.current = now;

      // Viscous underwater exponential damping — silky drift, zero elastic spring or snap
      const damp = 1 - Math.exp(-dt * 4.2);

      const els = letterElsRef.current;
      const states = letterStatesRef.current;
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
      const aspect = vw / vh;
      const hasRipples = rippleState.anyActive;
      let maxMotion = 0;

      for (let i = 0; i < els.length; i++) {
        const el = els[i];
        const st = states[i];

        if (el.offsetParent === null) {
          if (st.x !== 0 || st.y !== 0 || st.rot !== 0) {
            st.x = 0;
            st.y = 0;
            st.rot = 0;
            el.style.transform = "";
          }
          continue;
        }

        let targetX = 0;
        let targetY = 0;
        let targetRot = 0;

        if (hasRipples) {
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;

          // Subtract current applied offset so measurements use the TRUE rest position
          // (eliminates positive-feedback shaking/bouncing loops completely!)
          const restCx = rect.left + rect.width * 0.5 - st.x;
          const restCy = rect.top + rect.height * 0.5 - st.y;
          const uvX = restCx / vw;
          const uvY = 1.0 - restCy / vh;

          for (let r = 0; r < MAX_RIPPLES; r++) {
            const s = rippleState.slots[r];
            if (!s.active || s.age < 0 || s.age > RIPPLE_DURATION) continue;

            const normAge = s.age / RIPPLE_DURATION;
            const dx = (uvX - s.x) * aspect;
            const dy = uvY - s.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 0.0001) continue;

            const ang = Math.atan2(dy, dx);
            const wobble =
              1.0 +
              0.045 * Math.sin(ang * 3.0 + s.seed) +
              0.025 * Math.cos(ang * 5.0 - s.seed * 1.4);
            const rr = dist / wobble;

            // Match shader's primary wave front with a broad smooth rolling swell
            const front = Math.pow(normAge, 0.72) * 0.44;
            const delta = rr - front;
            const width = 0.085 + normAge * 0.12;
            const env = Math.exp(-(delta * delta) / (width * width));
            const swell = Math.cos(delta * 20.0) * env;

            // Soft arrival & gradual decay — never jolts at click moment
            const smoothIn = normAge < 0.18 ? (normAge / 0.18) * (normAge / 0.18) * (3 - 2 * (normAge / 0.18)) : 1;
            const smoothOut = Math.pow(1 - normAge, 2.0);
            const spatial = Math.exp(-rr * 2.1);
            const energy = swell * smoothIn * smoothOut * spatial * s.strength;

            const dirX = dx / dist;
            const dirY = dy / dist;

            // Delicate horizontal & vertical buoyant glide along the advancing wave
            targetX += dirX * energy * 5.2;
            targetY += -dirY * energy * 4.4 - env * smoothIn * smoothOut * spatial * s.strength * 2.2;
            // Smooth continuous tilt (no abrupt sign flip across center!)
            targetRot += dirX * energy * 2.1;
          }
        }

        // Critically damped viscous interpolation toward target (and smoothly back to 0)
        st.x += (targetX - st.x) * damp;
        st.y += (targetY - st.y) * damp;
        st.rot += (targetRot - st.rot) * damp;

        const mag = Math.abs(st.x) + Math.abs(st.y) + Math.abs(st.rot);
        if (mag > maxMotion) maxMotion = mag;

        if (mag > 0.025) {
          el.style.transform = `translate3d(${st.x.toFixed(2)}px, ${st.y.toFixed(2)}px, 0) rotate(${st.rot.toFixed(2)}deg)`;
        } else if (el.style.transform) {
          st.x = 0;
          st.y = 0;
          st.rot = 0;
          el.style.transform = "";
        }
      }

      if (hasRipples || maxMotion > 0.025) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        resetLetters();
        lastTimeRef.current = 0;
        rafRef.current = null;
      }
    };

    const unsub = subscribeRippleStart(() => {
      if (rafRef.current === null) {
        lastTimeRef.current = 0;
        rafRef.current = requestAnimationFrame(tick);
      }
    });

    return () => {
      unsub();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      resetLetters();
    };
  }, [reducedMotion]);

  // Scene 1
  const s1Opacity = useTransform(progress, [0, 0.09, 0.16], [1, 1, 0]);
  const s1Y = useTransform(progress, [0, 0.16], [0, reducedMotion ? 0 : -26]);
  const cueOpacity = useTransform(progress, [0, 0.04, 0.1], [1, 1, 0]);

  // Scene 2 — Into the Deep
  const s2Opacity = useTransform(progress, [0.15, 0.2, 0.25, 0.3], [0, 1, 1, 0]);
  const s2Y = useTransform(progress, [0.15, 0.3], reducedMotion ? [0, 0] : [18, -18]);

  // Scene 3 — The Giants (cleanly fades out by 0.49 with the whale!)
  const s3Opacity = useTransform(progress, [0.30, 0.35, 0.44, 0.49], [0, 1, 1, 0]);
  const s3Y = useTransform(progress, [0.30, 0.49], reducedMotion ? [0, 0] : [18, -18]);

  // Scene 4 — Lost Civilization (cleanly enters at 0.53 after dark-water gap!)
  const s4Opacity = useTransform(progress, [0.53, 0.58, 0.67, 0.72], [0, 1, 1, 0]);
  const s4Y = useTransform(progress, [0.53, 0.72], reducedMotion ? [0, 0] : [18, -18]);

  // Scene 5 — The Abyss
  const s5Opacity = useTransform(progress, [0.74, 0.79, 0.85, 0.89], [0, 1, 1, 0]);
  const s5Y = useTransform(progress, [0.74, 0.89], reducedMotion ? [0, 0] : [16, -16]);

  // Scene 6 — Final Reveal (stays visible through 1.0)
  const s6Opacity = useTransform(progress, [0.90, 0.955, 1.0], [0, 1, 1]);
  const s6Y = useTransform(progress, [0.90, 1.0], reducedMotion ? [0, 0] : [18, 0]);
  const s6Pointer = useTransform(s6Opacity, (v) => (v > 0.45 ? "auto" : "none"));

  return (
    <div className="fixed inset-0 z-30 pointer-events-none select-none overflow-hidden">
      {/* SCENE 1 — THE BEGINNING */}
      <motion.div
        style={{ opacity: s1Opacity, y: s1Y }}
        className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center will-change-transform"
      >
        <p
          className="font-mono text-[10px] md:text-[11px] tracking-[0.42em] text-cyan-50/95 uppercase mb-5"
          style={{ textShadow: "0 2px 18px rgba(1,8,20,0.95), 0 0 8px rgba(1,8,20,0.85)" }}
        >
          A Descent Into Uncharted Water
        </p>
        <h1 className="font-display font-medium tracking-[0.22em] md:tracking-[0.28em] text-[clamp(2.35rem,7.2vw,6.2rem)] leading-[1.06] text-cyan-50 text-shadow-cinematic">
          <WaveHeadline text={"THE LAST\nOCEAN"} register={registerLetter} />
        </h1>
      </motion.div>

      <motion.div
        style={{ opacity: cueOpacity }}
        className="absolute bottom-9 inset-x-0 flex justify-center"
      >
        <div className="flex flex-col items-center gap-3 ocean-scroll-cue">
          <span className="font-mono text-[9px] tracking-[0.38em] text-cyan-100/70 uppercase text-shadow-subtle">
            Scroll to Dive
          </span>
          <span className="h-9 w-px bg-gradient-to-b from-cyanGlow-300/75 to-transparent" />
        </div>
      </motion.div>

      {/* SCENE 2 — INTO THE DEEP */}
      <motion.div
        style={{ opacity: s2Opacity, y: s2Y }}
        className="absolute inset-0 flex flex-col items-start justify-end pb-[16vh] px-8 md:px-20 lg:px-28 will-change-transform"
      >
        <span className="font-mono text-[10px] tracking-[0.38em] text-cyanGlow-300/80 uppercase mb-3">
          02 — 180 Meters
        </span>
        <h2 className="font-display text-[clamp(1.7rem,4vw,3.4rem)] tracking-[0.16em] text-cyan-50/95 leading-tight text-shadow-cinematic">
          <WaveHeadline text="INTO THE DEEP" register={registerLetter} />
        </h2>
        <p className="mt-3 max-w-md text-sm md:text-[15px] font-light leading-relaxed text-cyan-100/70 text-shadow-subtle">
          Sunlight fractures and dissolves. Pressure rises, silence deepens, and
          every breath from the surface fades behind you.
        </p>
      </motion.div>

      {/* SCENE 3 — THE GIANTS */}
      <motion.div
        style={{ opacity: s3Opacity, y: s3Y }}
        className="absolute inset-0 flex flex-col items-center justify-end pb-[11vh] px-6 text-center will-change-transform"
      >
        <span className="font-mono text-[10px] tracking-[0.38em] text-cyanGlow-300/80 uppercase mb-2">
          03 — 620 Meters
        </span>
        <h2 className="font-display text-[clamp(1.65rem,3.6vw,3.1rem)] tracking-[0.2em] text-cyan-50/95 text-shadow-cinematic">
          <WaveHeadline text="THE GIANTS" register={registerLetter} />
        </h2>
        <p className="mt-2 max-w-md text-sm font-light text-cyan-100/72 text-shadow-subtle">
          Out of the blue void, a sovereign silhouette crosses the current.
        </p>
      </motion.div>

      {/* SCENE 4 — LOST CIVILIZATION */}
      <motion.div
        style={{ opacity: s4Opacity, y: s4Y }}
        className="absolute inset-0 flex flex-col items-end justify-end pb-[15vh] px-8 md:px-20 lg:px-28 text-right will-change-transform"
      >
        <span className="font-mono text-[10px] tracking-[0.38em] text-cyanGlow-300/80 uppercase mb-3">
          04 — 1,480 Meters
        </span>
        <h2 className="font-display text-[clamp(1.65rem,3.8vw,3.3rem)] tracking-[0.18em] text-cyan-50/95 text-shadow-cinematic">
          <WaveHeadline text="LOST CIVILIZATION" register={registerLetter} />
        </h2>
        <p className="mt-3 max-w-md text-sm md:text-[15px] font-light leading-relaxed text-cyan-100/72 text-shadow-subtle">
          Monoliths and broken arches lie suspended in perpetual twilight,
          reclaimed by salt and drifting schools of silver.
        </p>
      </motion.div>

      {/* SCENE 5 — THE ABYSS */}
      <motion.div
        style={{ opacity: s5Opacity, y: s5Y }}
        className="absolute inset-0 flex flex-col items-start justify-center px-8 md:px-20 lg:px-28 will-change-transform"
      >
        <span className="font-mono text-[10px] tracking-[0.38em] text-cyanGlow-400/85 uppercase mb-3">
          05 — 3,420 Meters
        </span>
        <h2 className="font-display text-[clamp(1.7rem,4vw,3.4rem)] tracking-[0.22em] text-cyan-50/95 text-shadow-cinematic">
          <WaveHeadline text="THE ABYSS" register={registerLetter} />
        </h2>
        <p className="mt-3 max-w-sm text-sm md:text-[15px] font-light leading-relaxed text-cyan-100/68 text-shadow-subtle">
          No ray from the sky survives this trench. Only cold bioluminescence
          breathes in the dark.
        </p>
      </motion.div>

      {/* SCENE 6 — FINAL REVEAL */}
      <motion.div
        style={{ opacity: s6Opacity, y: s6Y, pointerEvents: s6Pointer }}
        className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center will-change-transform"
      >
        <span className="font-mono text-[10px] tracking-[0.42em] text-cyanGlow-300/75 uppercase mb-5 text-shadow-subtle">
          3,850 Meters — Abyssal Floor
        </span>
        <h2 className="font-display max-w-4xl text-[clamp(1.85rem,4.6vw,4.15rem)] tracking-[0.18em] leading-[1.2] text-cyan-50 text-shadow-cinematic">
          <WaveHeadline
            text={"THE OCEAN IS STILL\nFULL OF SECRETS."}
            register={registerLetter}
          />
        </h2>
        <motion.button
          type="button"
          onClick={onReturnToSurface}
          whileHover={reducedMotion ? undefined : { scale: 1.03 }}
          whileTap={reducedMotion ? undefined : { scale: 0.97 }}
          transition={{ type: "spring", stiffness: 360, damping: 24 }}
          className="mt-10 group inline-flex items-center gap-3 rounded-full border border-cyan-300/35 bg-[#020f1c]/55 px-7 py-3 font-mono text-[10px] md:text-[11px] tracking-[0.3em] text-cyan-100 uppercase backdrop-blur-sm transition-colors duration-300 hover:border-cyanGlow-300/80 hover:bg-cyanGlow-400/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyanGlow-300"
        >
          <span className="transition-transform duration-300 group-hover:-translate-y-0.5">
            ↑
          </span>
          Return to Surface
        </motion.button>
      </motion.div>
    </div>
  );
}
