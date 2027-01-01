"use client";

import { useEffect, useRef } from "react";
import { useExplorer } from "@/context/ExplorerContext";
import { useOnline } from "@/context/OnlineContext";
import { idleOrbitState } from "@/lib/idleOrbitState";
import { applyOnlineDivisionSpawn } from "@/lib/online/divisions";
import { isOnlineMode } from "@/lib/screensaverConfig";

/**
 * After faction pick: spawn in the faction’s home division, disable scenic
 * autopilot, and prepare spacecraft flight. Pointer lock still needs a click.
 */
export function OnlineFlightBootstrap() {
  const { enabled, access } = useOnline();
  const {
    setDiscoveryAutopilotActive,
    setNavigationActive,
    setShowOrbits,
    setShowLabels,
    dismissInfo,
    setMenuOpen,
  } = useExplorer();
  const bootedFactionRef = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled || !isOnlineMode()) return;
    if (!access?.online || access.needsFaction || !access.factionId) {
      bootedFactionRef.current = null;
      return;
    }
    if (bootedFactionRef.current === access.factionId) return;
    bootedFactionRef.current = access.factionId;

    applyOnlineDivisionSpawn(access.factionId);
    idleOrbitState.active = false;
    idleOrbitState.anchorId = "sun";

    setDiscoveryAutopilotActive(false);
    setShowOrbits(false);
    setShowLabels(true);
    dismissInfo();
    setMenuOpen(false);
    setNavigationActive(false);
  }, [
    access?.factionId,
    access?.needsFaction,
    access?.online,
    dismissInfo,
    enabled,
    setDiscoveryAutopilotActive,
    setMenuOpen,
    setNavigationActive,
    setShowLabels,
    setShowOrbits,
  ]);

  return null;
}
