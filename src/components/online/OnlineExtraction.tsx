"use client";

import { useEffect, useRef } from "react";
import { addOnlineCargo, drainOnlineCargo, onlineCargoState } from "@/lib/online/cargo";
import { creditColonyStock } from "@/lib/online/colonyStock";
import { findNearestDepot } from "@/lib/online/depots";
import { getEncounterAbundanceProfile } from "@/lib/online/encounterAbundance";
import { getOnlineOrbitDate } from "@/lib/online/orbitTime";
import { isWithinFullRange } from "@/lib/online/proximityLabel";
import { MINOR_BODY_RESOURCES } from "@/lib/online/resources";
import { isPeacetime } from "@/lib/online/sectorStatus";
import { findNearestTrackable } from "@/lib/online/trackables";

/** Static table first (truth/hand-authored game nodes), else seeded abundance for fog-of-war encounters. */
function hasResources(id: string): boolean {
  return Boolean(
    MINOR_BODY_RESOURCES[id] ?? getEncounterAbundanceProfile(id, new Date()),
  );
}

/** Extraction rate while holding E in range of a resourced body (cargo units/sec). */
const EXTRACTION_RATE_PER_SEC = 40;
const TICK_MS = 200;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

/**
 * Peacetime extract → cargo → deposit loop (hold E). No UI of its own —
 * cargo/colony stock are read from the existing Craft systems panel.
 */
export function OnlineExtraction({ active }: { active: boolean }) {
  const holding = useRef(false);

  useEffect(() => {
    if (!active) {
      holding.current = false;
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      if (e.key.toLowerCase() !== "e") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      holding.current = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "e") holding.current = false;
    };

    const id = window.setInterval(() => {
      if (!isPeacetime()) return;

      // Deposit first — always runs, independent of whether E is held.
      const depot = findNearestDepot();
      if (
        depot &&
        onlineCargoState.used > 0 &&
        isWithinFullRange(depot.distanceKm, "depot")
      ) {
        const amount = drainOnlineCargo();
        creditColonyStock(depot.factionId, amount);
      }

      if (!holding.current) return;
      const nearest = findNearestTrackable(getOnlineOrbitDate());
      if (!nearest || !isWithinFullRange(nearest.distanceKm, nearest.bodyClass)) {
        return;
      }
      if (!hasResources(nearest.id)) return;
      addOnlineCargo((EXTRACTION_RATE_PER_SEC * TICK_MS) / 1000);
    }, TICK_MS);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      holding.current = false;
    };
  }, [active]);

  return null;
}
