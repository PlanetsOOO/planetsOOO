"use client";

import { useEffect, useState } from "react";
import { earthFlightRegimeState } from "@/lib/earth/earthFlightRegime";

/**
 * Momentary atmospheric obscure during space→atmosphere.
 * Driven by `earthFlightRegimeState.entryVeil` (0–1).
 */
export function EarthEntryVeil() {
  const [veil, setVeil] = useState(0);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      setVeil(earthFlightRegimeState.entryVeil);
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  if (veil < 0.02) return null;

  const opacity = Math.min(1, veil * 0.92);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[35] select-none"
      aria-hidden
      style={{
        opacity,
        background:
          "radial-gradient(ellipse at 50% 42%, rgba(210,228,245,0.88) 0%, rgba(140,175,210,0.72) 42%, rgba(55,85,120,0.55) 78%, rgba(8,14,24,0.35) 100%)",
        transition: "opacity 80ms linear",
      }}
    />
  );
}
