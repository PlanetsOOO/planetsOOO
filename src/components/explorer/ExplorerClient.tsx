"use client";

import { useEffect, useLayoutEffect } from "react";
import { installThreeClockCompat } from "@/lib/threeClockCompat";
import { activateScreensaverPresentation } from "@/lib/screensaverPresentation";
import { isScreensaverMode } from "@/lib/screensaverConfig";
import { freezeSimulationClock } from "@/lib/simulationTime";
import {
  freezeXCardOpeningView,
  isXCardCaptureMode,
  isXEmbedMode,
  xCardOpeningDate,
} from "@/lib/xEmbed";
import { ExplorerView } from "./ExplorerView";

export function ExplorerClient() {
  // Freeze before child layout effects spawn the homepage Earth camera.
  if (
    typeof window !== "undefined" &&
    (isXEmbedMode() || isXCardCaptureMode())
  ) {
    freezeSimulationClock(xCardOpeningDate());
    freezeXCardOpeningView();
  }

  useLayoutEffect(() => {
    if (!isScreensaverMode()) return;
    return activateScreensaverPresentation();
  }, []);

  useEffect(() => {
    installThreeClockCompat();
  }, []);

  return <ExplorerView />;
}
