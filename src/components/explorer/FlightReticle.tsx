"use client";

import { useEffect, useRef } from "react";
import { useExplorer } from "@/context/ExplorerContext";
import { useOnlineMode } from "@/hooks/useExplorerModeFlags";
import { onlineFlightTelemetry } from "@/lib/online/telemetry";
import {
  isExtensionPackaged,
  isExtensionScreensaverFlight,
} from "@/lib/screensaverConfig";

export function FlightReticle() {
  const {
    navigationActive,
    autoNavigating,
    discoveryAutopilotActive,
    flightReticleVisible,
  } = useExplorer();
  const online = useOnlineMode();
  const bankRef = useRef<HTMLDivElement>(null);

  const extensionFlight = isExtensionScreensaverFlight(navigationActive);
  const active =
    navigationActive &&
    (extensionFlight || (!autoNavigating && !discoveryAutopilotActive));

  // Orbit Online: pip with vertical bars. Everyone else (web Basic, extension): dot only.
  const crosshair = online && !isExtensionPackaged();

  // Rotate the pip's bars with camera roll so bank reads directly in the
  // canopy — a live style write (not React state) keeps it at frame rate.
  useEffect(() => {
    if (!active || !crosshair) return;
    let raf = 0;
    const tick = () => {
      const el = bankRef.current;
      if (el) {
        // Screen "up" banks with the craft — horizon-relative roll from
        // flightOrientation, written each frame into onlineFlightTelemetry.
        const deg = (onlineFlightTelemetry.roll * 180) / Math.PI;
        el.style.transform = `rotate(${deg}deg)`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, crosshair]);

  if (!active) return null;

  return (
    <div
      className={`fixed inset-0 z-40 flex items-center justify-center pointer-events-none select-none transition-opacity duration-700 ${
        isExtensionPackaged() || flightReticleVisible
          ? "opacity-100"
          : "opacity-0"
      }`}
      aria-hidden
    >
      {crosshair ? (
        <div ref={bankRef} className="flex flex-col items-center opacity-35">
          <span className="block h-4 w-px bg-zinc-300/80" />
          <span className="my-0.5 block h-1.5 w-1.5 rounded-full bg-zinc-200/90 shadow-[0_0_6px_rgba(200,220,255,0.35)]" />
          <span className="block h-4 w-px bg-zinc-300/80" />
        </div>
      ) : (
        <span
          className={`block rounded-full ${
            isExtensionPackaged()
              ? "h-1 w-1 bg-zinc-400/30 shadow-[0_0_4px_rgba(200,220,255,0.15)]"
              : "h-1.5 w-1.5 bg-zinc-200/90 opacity-35 shadow-[0_0_6px_rgba(200,220,255,0.35)]"
          }`}
        />
      )}
    </div>
  );
}
