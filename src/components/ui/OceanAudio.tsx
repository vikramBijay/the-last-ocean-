"use client";

import { useEffect, useRef, useState } from "react";

const OCEAN_AUDIO_SRC =
  "/assets/" +
  encodeURIComponent(
    "10 Minutes of Relaxing Ocean Sounds HD Footage of Whales & Jellyfish OceanXplorers.mp3"
  );

/**
 * Ambient looping ocean soundtrack:
 * - Attempts automatic playback immediately when the site opens
 * - If a browser blocks unmuted autoplay prior to user gesture, seamlessly
 *   starts on the very first interaction (click, tap, key, or wheel)
 * - Includes a minimal documentary-style mute toggle in the bottom-left HUD
 */
export function OceanAudio() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    audio.volume = 0.55;
    audio.loop = true;

    let unlocked = false;
    let disposed = false;

    const removeUnlockListeners = () => {
      window.removeEventListener("pointerdown", unlockAndPlay);
      window.removeEventListener("touchstart", unlockAndPlay);
      window.removeEventListener("keydown", unlockAndPlay);
      window.removeEventListener("wheel", unlockAndPlay);
    };

    const tryPlay = () => {
      if (disposed || !audioRef.current) return;
      const promise = audioRef.current.play();
      if (promise !== undefined) {
        promise
          .then(() => {
            unlocked = true;
            if (!disposed) setPlaying(true);
            removeUnlockListeners();
          })
          .catch(() => {
            // Browser blocked autoplay before user gesture; fallback listener will retry
          });
      }
    };

    const unlockAndPlay = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-ocean-audio-toggle]")) return;
      if (unlocked || disposed || audio.muted) return;
      tryPlay();
    };

    // Attempt immediate autoplay on open
    tryPlay();

    // Attach passive gesture listeners in case autoplay policy requires first interaction
    window.addEventListener("pointerdown", unlockAndPlay, { passive: true });
    window.addEventListener("touchstart", unlockAndPlay, { passive: true });
    window.addEventListener("keydown", unlockAndPlay, { passive: true });
    window.addEventListener("wheel", unlockAndPlay, { passive: true });

    const onPlay = () => {
      if (!disposed) setPlaying(true);
    };
    const onPause = () => {
      if (!disposed) setPlaying(false);
    };
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);

    return () => {
      disposed = true;
      removeUnlockListeners();
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
    };
  }, []);

  const toggleSound = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (audio.paused) {
      audio.muted = false;
      setMuted(false);
      audio
        .play()
        .then(() => setPlaying(true))
        .catch(() => {});
      return;
    }

    const nextMuted = !audio.muted;
    audio.muted = nextMuted;
    setMuted(nextMuted);
  };

  const isActive = playing && !muted;

  return (
    <>
      <audio
        ref={audioRef}
        src={OCEAN_AUDIO_SRC}
        loop
        preload="auto"
        playsInline
        aria-hidden="true"
      />
      <button
        type="button"
        data-ocean-audio-toggle="true"
        onClick={toggleSound}
        aria-label={isActive ? "Mute ocean sound" : "Unmute ocean sound"}
        aria-pressed={isActive}
        className="fixed bottom-5 left-5 sm:bottom-6 sm:left-7 md:bottom-7 md:left-9 z-40 inline-flex items-center gap-2 font-mono text-[8.5px] md:text-[9px] tracking-[0.28em] text-cyan-100/50 uppercase transition-colors duration-300 hover:text-cyan-100/85 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-200/60"
      >
        <span className="inline-flex items-end gap-[2px] h-2.5" aria-hidden="true">
          <span
            className={`w-[1.5px] rounded-full bg-current transition-all duration-300 ${
              isActive ? "h-1.5 animate-pulse" : "h-0.5 opacity-50"
            }`}
          />
          <span
            className={`w-[1.5px] rounded-full bg-current transition-all duration-300 ${
              isActive ? "h-2.5 animate-pulse" : "h-0.5 opacity-50"
            }`}
          />
          <span
            className={`w-[1.5px] rounded-full bg-current transition-all duration-300 ${
              isActive ? "h-1 animate-pulse" : "h-0.5 opacity-50"
            }`}
          />
        </span>
        <span>{isActive ? "Sound On" : "Sound Off"}</span>
      </button>
    </>
  );
}
