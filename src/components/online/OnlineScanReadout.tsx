"use client";

import { useEffect, useRef, useState } from "react";
import { useExplorer } from "@/context/ExplorerContext";
import { getEncounterAbundanceProfile } from "@/lib/online/encounterAbundance";
import { onlineHudChrome } from "@/lib/online/hudChrome";
import { getOnlineOrbitDate } from "@/lib/online/orbitTime";
import { isWithinFullRange, isWithinScanRange } from "@/lib/online/proximityLabel";
import { MINOR_BODY_RESOURCES, type ResourceProfile } from "@/lib/online/resources";
import { findNearestTrackable } from "@/lib/online/trackables";

/** Panel stays up this long after a scan before fading back out. */
const SCAN_READOUT_MS = 6000;

/** Above this speed, a hazard rock's survey reads as "too fast" — see `resolveProfile`. */
const SLOW_APPROACH_MAX_KM_PER_SEC = 200;

type ScanResultKind =
  | "surveyed"
  | "empty"
  | "detected"
  | "too-fast"
  | "out-of-range";

interface ScanResult {
  kind: ScanResultKind;
  bodyName: string | null;
  profile: ResourceProfile | null;
  rangeKm: number | null;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

function rarityLabel(reserves: number): string {
  if (reserves >= 0.66) return "High";
  if (reserves >= 0.33) return "Moderate";
  return "Low";
}

function formatRangeKm(km: number): string {
  if (km >= 1_000_000) return `${(km / 1_000_000).toFixed(2)} Gm`;
  if (km >= 10_000) return `${(km / 1_000).toFixed(1)} Mm`;
  return `${Math.round(km).toLocaleString()} km`;
}

/** Static table first (truth/hand-authored game nodes), else seeded abundance for fog-of-war encounters. */
function resolveProfile(id: string): ResourceProfile | null {
  return MINOR_BODY_RESOURCES[id] ?? getEncounterAbundanceProfile(id, new Date());
}

/**
 * Prospecting scan (R) — a long-range sensor sweep, wider than the
 * automatic proximity label. Outside label range but inside scan range:
 * a dim "contact detected" ping (no name, no materials — that's what the
 * auto-label is for). Inside label range: full survey — except hazard
 * rocks, which only reveal resources on a slow approach (a fast flyby
 * still names the rock, but not what it's carrying).
 */
export function OnlineScanReadout({ active }: { active: boolean }) {
  const [result, setResult] = useState<ScanResult | null>(null);
  const hideTimer = useRef<number | null>(null);
  const { displaySpeedKmPerSec } = useExplorer();
  const speedRef = useRef(displaySpeedKmPerSec);

  useEffect(() => {
    speedRef.current = displaySpeedKmPerSec;
  }, [displaySpeedKmPerSec]);

  useEffect(() => {
    if (!active) {
      setResult(null);
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      if (e.key.toLowerCase() !== "r") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();

      const nearest = findNearestTrackable(getOnlineOrbitDate());
      let next: ScanResult;
      if (!nearest || !isWithinScanRange(nearest.distanceKm, nearest.bodyClass)) {
        next = { kind: "out-of-range", bodyName: null, profile: null, rangeKm: null };
      } else if (!isWithinFullRange(nearest.distanceKm, nearest.bodyClass)) {
        next = {
          kind: "detected",
          bodyName: null,
          profile: null,
          rangeKm: nearest.distanceKm,
        };
      } else if (
        nearest.bodyClass === "hazardRock" &&
        speedRef.current > SLOW_APPROACH_MAX_KM_PER_SEC
      ) {
        next = {
          kind: "too-fast",
          bodyName: nearest.name,
          profile: null,
          rangeKm: nearest.distanceKm,
        };
      } else {
        const profile = resolveProfile(nearest.id);
        next = {
          kind: profile ? "surveyed" : "empty",
          bodyName: nearest.name,
          profile,
          rangeKm: nearest.distanceKm,
        };
      }

      setResult(next);
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
      hideTimer.current = window.setTimeout(() => {
        setResult(null);
      }, SCAN_READOUT_MS);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    };
  }, [active]);

  if (!active || !result) return null;

  return (
    <div
      className={`pointer-events-none ${onlineHudChrome.scanReadout} z-40 max-w-[11rem] select-none text-right font-mono text-[9px] uppercase tracking-[0.2em] text-cyan-200/70`}
      aria-live="polite"
    >
      {result.kind === "out-of-range" ? (
        <p>No contacts in range</p>
      ) : result.kind === "detected" ? (
        <>
          <p className="text-cyan-200/50">Unidentified contact</p>
          <p className="mt-1 text-cyan-200/35">
            {formatRangeKm(result.rangeKm!)} · approach to identify
          </p>
        </>
      ) : result.kind === "too-fast" ? (
        <>
          <p className="text-cyan-100/85">{result.bodyName}</p>
          <p className="mt-1 text-amber-200/60">
            Approach too fast to survey
          </p>
        </>
      ) : result.kind === "empty" ? (
        <>
          <p className="text-cyan-100/85">{result.bodyName}</p>
          <p className="mt-1 text-cyan-200/45">No deposits detected</p>
        </>
      ) : (
        <>
          <p className="text-cyan-100/85">{result.bodyName}</p>
          <p className="mt-1 text-cyan-200/45">
            Reserves · {rarityLabel(result.profile!.reserves)}
          </p>
          {result.profile!.deposits.map((d) => (
            <p key={d.material} className="text-cyan-200/45">
              {d.material} · {d.rarity}
            </p>
          ))}
        </>
      )}
    </div>
  );
}
