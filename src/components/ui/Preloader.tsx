"use client";

import { useEffect, useState } from "react";

export function Preloader({ ready }: { ready: boolean }) {
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!ready) return;
    setFading(true);
    const t = setTimeout(() => setVisible(false), 750);
    return () => clearTimeout(t);
  }, [ready]);

  if (!visible) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#01050c] transition-opacity duration-700 ${
        fading ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
      aria-live="polite"
      aria-label="Loading THE LAST OCEAN"
    >
      <div className="font-display text-xl md:text-2xl tracking-[0.34em] text-cyan-50/90">
        THE LAST OCEAN
      </div>
      <div className="mt-6 h-[1px] w-44 overflow-hidden bg-cyan-100/15">
        <div className="h-full w-1/2 animate-pulse bg-gradient-to-r from-transparent via-cyanGlow-300 to-transparent mx-auto" />
      </div>
      <div className="mt-4 font-mono text-[9px] tracking-[0.35em] text-cyan-200/50 uppercase">
        Calibrating Depth
      </div>
    </div>
  );
}
