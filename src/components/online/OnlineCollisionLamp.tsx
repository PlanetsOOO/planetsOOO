"use client";

import { useEffect, useState } from "react";
import { unitsToKm } from "@/data/astronomy";
import {
  onlineCollisionState,
  type OnlineHazardLevel,
} from "@/lib/online/collision";
import { onlineHazardCollisionState } from "@/lib/online/hazardCollision";
import { onlineHudChrome } from "@/lib/online/hudChrome";

/** Ignore near-zero relative motion so the closing/receding cue doesn't flicker. */
const CLOSING_CUE_EPSILON = 0.02;

function formatRangeKm(km: number): string {
  const v = Math.max(0, km);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)} Gm`;
  if (v >= 10_000) return `${(v / 1_000).toFixed(1)} Mm`;
  return `${Math.round(v).toLocaleString()} km`;
}

/**
 * Cockpit threat readout — quiet nearest-body SA line at all times the craft
 * is tracking a body, escalating to a flashing lamp only when impact is
 * imminent (closing speed × clearance). Merges two independent telemetry
 * sources: real planets/Moon/ISS (`collision.ts`) and fog-of-war hazard
 * rocks (`hazardCollision.ts`) — whichever is more urgent wins.
 */
export function OnlineCollisionLamp({ active }: { active: boolean }) {
  const [snap, setSnap] = useState({
    level: "none" as OnlineHazardLevel,
    imminent: false,
    bodyName: null as string | null,
    severity: 0,
    timeToImpact: Infinity,
    clearance: Infinity,
    closingSpeed: 0,
  });

  useEffect(() => {
    if (!active) {
      setSnap({
        level: "none",
        imminent: false,
        bodyName: null,
        severity: 0,
        timeToImpact: Infinity,
        clearance: Infinity,
        closingSpeed: 0,
      });
      return;
    }
    const id = window.setInterval(() => {
      // Prefer whichever source is more urgent: an imminent hazard rock over
      // a merely-tracked planet, higher severity between two imminents, and
      // whichever is nearer (smaller clearance — both in the same scene-unit
      // frame) when neither is imminent.
      const real = onlineCollisionState;
      const hazard = onlineHazardCollisionState;
      const chosen =
        hazard.imminent && (!real.imminent || hazard.severity >= real.severity)
          ? hazard
          : real.imminent
            ? real
            : hazard.clearance < real.clearance
              ? hazard
              : real;

      setSnap({
        level: chosen.level,
        imminent: chosen.imminent,
        bodyName: chosen.bodyName,
        severity: chosen.severity,
        timeToImpact: chosen.timeToImpact,
        clearance: chosen.clearance,
        closingSpeed: chosen.closingSpeed,
      });
    }, 40);
    return () => window.clearInterval(id);
  }, [active]);

  if (!active || !snap.bodyName) return null;

  if (!snap.imminent) {
    const cue =
      snap.closingSpeed > CLOSING_CUE_EPSILON
        ? "closing"
        : snap.closingSpeed < -CLOSING_CUE_EPSILON
          ? "receding"
          : "holding";
    return (
      <div
        className={`pointer-events-none ${onlineHudChrome.collisionLamp} z-40 select-none font-mono text-[8px] uppercase tracking-[0.22em] text-cyan-200/45`}
        aria-live="polite"
      >
        {snap.bodyName} · {formatRangeKm(unitsToKm(snap.clearance))} · {cue}
      </div>
    );
  }

  const flashMs = Math.round(420 - snap.severity * 260);
  const impact = snap.level === "impact";
  const flashStyle = {
    animation: `online-collision-flash ${flashMs}ms ease-in-out infinite`,
  } as const;

  return (
    <>
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          ...flashStyle,
          background:
            "radial-gradient(ellipse at center, transparent 55%, rgba(255,40,40,0.2) 100%)",
        }}
        aria-hidden
      />

      <div
        className={`pointer-events-none ${onlineHudChrome.collisionLamp} z-50 flex flex-col items-center gap-1.5`}
        aria-live="assertive"
        aria-label={
          snap.bodyName
            ? `Collision warning ${snap.bodyName}`
            : "Collision warning"
        }
      >
        <div
          className="relative flex h-11 w-11 items-center justify-center rounded-full border border-rose-200/35 bg-black/75 shadow-[0_0_20px_rgba(255,48,48,0.5)]"
          style={flashStyle}
        >
          <span
            className={`block h-6 w-6 rounded-full ${
              impact ? "bg-rose-300" : "bg-rose-500"
            }`}
            style={{
              ...flashStyle,
              boxShadow: impact
                ? "0 0 18px 5px rgba(255,90,90,0.95)"
                : "0 0 16px 4px rgba(255,55,55,0.9)",
            }}
          />
          <span
            className="pointer-events-none absolute inset-[3px] rounded-full border border-rose-100/25"
            aria-hidden
          />
        </div>
        <p className="font-mono text-[8px] uppercase tracking-[0.32em] text-rose-200/90">
          {impact ? "Impact" : "Collision"}
        </p>
        {snap.bodyName ? (
          <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-rose-200/60">
            {snap.bodyName}
            {Number.isFinite(snap.timeToImpact) && !impact
              ? ` · ${Math.max(0, snap.timeToImpact).toFixed(1)}s`
              : ""}
          </p>
        ) : null}
      </div>
    </>
  );
}
