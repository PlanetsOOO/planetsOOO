"use client";

import { useEffect, useState } from "react";
import { useExplorer } from "@/context/ExplorerContext";
import { LUDICROUS_SPEED_MULTIPLIER } from "@/lib/lightspeed";
import { onlineWarpFuelState } from "@/lib/online/warpFuel";
import { onlineFlightTelemetry } from "@/lib/online/telemetry";
import { formatScenicLightspeedMultiple } from "@/lib/scenicTransit";
import { onlineHudChrome } from "@/lib/online/hudChrome";
import { isExtensionPackaged, isOnlineMode } from "@/lib/screensaverConfig";
import { lightspeedState } from "@/lib/warpState";
import { isXEmbedMode } from "@/lib/xEmbed";

export function SpeedHud() {
  const {
    displaySpeedKmPerSec,
    displayLightspeedMultiple,
    speedUnit,
    navigationActive,
    autoNavigating,
    discoveryAutopilotActive,
    lightspeedActive,
  } = useExplorer();
  const [craftPower, setCraftPower] = useState({
    thrustVisible: false,
    thrustFuel: 1,
    powerActive: false,
    powerThrottle: 0,
  });

  useEffect(() => {
    if (!isOnlineMode()) {
      setCraftPower({
        thrustVisible: false,
        thrustFuel: 1,
        powerActive: false,
        powerThrottle: 0,
      });
      return;
    }
    const id = window.setInterval(() => {
      setCraftPower({
        thrustVisible: onlineWarpFuelState.visible,
        thrustFuel: onlineWarpFuelState.fuel,
        powerActive: onlineFlightTelemetry.active,
        powerThrottle: onlineFlightTelemetry.throttle,
      });
    }, 32);
    return () => window.clearInterval(id);
  }, [navigationActive]);

  const active = navigationActive || autoNavigating || discoveryAutopilotActive;
  const showCMultiple =
    displayLightspeedMultiple >= 0.95 && (autoNavigating || lightspeedActive);
  const ludicrous =
    lightspeedState.ludicrous &&
    displayLightspeedMultiple >= LUDICROUS_SPEED_MULTIPLIER * 0.95;
  const showThrustBar =
    isOnlineMode() &&
    (navigationActive || autoNavigating || discoveryAutopilotActive) &&
    craftPower.thrustVisible;
  // Persistent power readout — the craft's normal thrust output, shown
  // whenever powered up. Ludicrous fuel bar takes over during warp so only
  // one bar reads at a time.
  const showPowerGauge = isOnlineMode() && craftPower.powerActive && !showThrustBar;

  if (isExtensionPackaged() && !navigationActive) return null;
  // Label and route flights move the camera on a scripted path, so the
  // measured speed does not match what the craft is doing.
  if (autoNavigating || discoveryAutopilotActive) return null;

  if (
    displaySpeedKmPerSec < 0.01 &&
    !active &&
    !showCMultiple &&
    !showThrustBar
  ) {
    return null;
  }

  const value =
    speedUnit === "kph"
      ? displaySpeedKmPerSec * 3600
      : displaySpeedKmPerSec * 2236.9362920544;

  const label = speedUnit === "kph" ? "km/h" : "mph";

  const positionClass = isOnlineMode()
    ? onlineHudChrome.speed
    : isExtensionPackaged()
      ? "fixed top-5 right-5 z-40"
      : isXEmbedMode()
        ? "fixed top-[4.6rem] right-3 z-40"
        : "fixed top-5 right-14 z-40";

  return (
    <div
      className={`${positionClass} pointer-events-none select-none font-mono text-[10px] text-zinc-600/80 tabular-nums text-right`}
      aria-live="polite"
    >
      {showCMultiple ? (
        <>
          <p
            className={`mb-0.5 tracking-wider ${
              ludicrous ? "text-fuchsia-400/95" : "text-sky-400/90"
            }`}
          >
            {ludicrous ? "LUDICROUS" : "LIGHTSPEED"}
          </p>
          <p className={ludicrous ? "text-fuchsia-300/80" : "text-sky-300/75"}>
            {formatScenicLightspeedMultiple(displayLightspeedMultiple)} c
          </p>
        </>
      ) : (
        <>
          {lightspeedActive && (
            <p className="mb-0.5 tracking-wider text-sky-400/90">LIGHTSPEED</p>
          )}
          <p className={lightspeedActive ? "text-sky-300/75" : ""}>
            {value.toLocaleString(undefined, { maximumFractionDigits: 0 })}{" "}
            {label}
          </p>
        </>
      )}
      {showThrustBar ? (
        <div className="mt-1.5 flex items-center justify-end gap-1.5">
          <span
            className={ludicrous ? "text-fuchsia-300/80" : "text-sky-300/75"}
          >
            {Math.round(craftPower.thrustFuel * 100)}%
          </span>
          <div
            className={`h-1 w-[3.5rem] overflow-hidden rounded-full bg-black/55 ${
              ludicrous
                ? "border border-fuchsia-300/35"
                : "border border-sky-300/35"
            }`}
            aria-label={`Thrust ${Math.round(craftPower.thrustFuel * 100)} percent`}
          >
            <div
              className={`h-full w-full origin-left rounded-full transition-transform duration-100 ease-linear ${
                ludicrous ? "bg-fuchsia-300" : "bg-sky-300"
              }`}
              style={{ transform: `scaleX(${Math.max(0, Math.min(1, craftPower.thrustFuel))})` }}
            />
          </div>
        </div>
      ) : null}
      {showPowerGauge ? (
        <div className="mt-1.5 flex items-center justify-end gap-1.5">
          <span className="text-cyan-300/75">
            {Math.round(craftPower.powerThrottle * 100)}%
          </span>
          <div
            className="h-1 w-[3.5rem] overflow-hidden rounded-full border border-cyan-300/25 bg-black/55"
            aria-label={`Power ${Math.round(craftPower.powerThrottle * 100)} percent`}
          >
            <div
              className="h-full w-full origin-left rounded-full bg-cyan-300/80 transition-transform duration-100 ease-linear"
              style={{ transform: `scaleX(${Math.max(0, Math.min(1, craftPower.powerThrottle))})` }}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
