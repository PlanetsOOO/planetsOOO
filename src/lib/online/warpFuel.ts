/**
 * Orbit Online ludicrous / F-key warp fuel.
 *
 * - 1× lightspeed (Shift+W, no F) never consumes fuel.
 * - Full fuel + F: 100× for 5s, then 10s taper (100× → 1×), then recharge.
 * - F during partial recharge: max ×c = fuel × 100.
 * - Full recharge takes 10s while F is not held.
 * - Online label / autopilot warp uses the same cap and drain rules.
 */

import { LIGHTSPEED_MAX } from "@/lib/lightspeed";

export const ONLINE_LUDICROUS_BURST_SEC = 5;
export const ONLINE_LUDICROUS_TAPER_SEC = 10;
export const ONLINE_LUDICROUS_RECHARGE_SEC = 10;
export const ONLINE_LUDICROUS_MAX_MULTIPLE = 100;

export type OnlineWarpFuelPhase =
  | "idle"
  | "burst"
  | "taper"
  | "recharge";

/** Shared telemetry for HUD (FlightControls writes, UI reads). */
export const onlineWarpFuelState = {
  fuel: 1,
  phase: "idle" as OnlineWarpFuelPhase,
  /** Current F-key cap as multiples of c (1–100). */
  maxMultiple: ONLINE_LUDICROUS_MAX_MULTIPLE,
  /** Show thrust bar only while F / ludicrous path is engaged. */
  visible: false,
};

export function resetOnlineWarpFuel() {
  onlineWarpFuelState.fuel = 1;
  onlineWarpFuelState.phase = "idle";
  onlineWarpFuelState.maxMultiple = ONLINE_LUDICROUS_MAX_MULTIPLE;
  onlineWarpFuelState.visible = false;
  burstElapsed = 0;
  taperElapsed = 0;
}

let burstElapsed = 0;
let taperElapsed = 0;

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

/**
 * Advance fuel simulation for one frame.
 * @param fHeld — Shift+W+F ludicrous path requested this frame
 * @returns max allowed lightspeed multiple when F is held (ignore when not)
 */
export function tickOnlineWarpFuel(dt: number, fHeld: boolean): number {
  const s = onlineWarpFuelState;
  const safeDt = Math.min(Math.max(dt, 0), 0.1);

  if (!fHeld) {
    s.visible = false;
    if (s.phase === "burst" || s.phase === "taper") {
      s.phase = "recharge";
      burstElapsed = 0;
      taperElapsed = 0;
    }
    if (s.fuel < 1) {
      s.phase = "recharge";
      s.fuel = clamp01(s.fuel + safeDt / ONLINE_LUDICROUS_RECHARGE_SEC);
      if (s.fuel >= 1) {
        s.fuel = 1;
        s.phase = "idle";
      }
    } else {
      s.phase = "idle";
      s.fuel = 1;
    }
    s.maxMultiple = Math.max(
      1,
      s.fuel * ONLINE_LUDICROUS_MAX_MULTIPLE,
    );
    return s.maxMultiple;
  }

  // F held — bar visible; consume / gate ludicrous.
  s.visible = true;

  if (s.phase === "idle") {
    if (s.fuel >= 0.995) {
      s.phase = "burst";
      burstElapsed = 0;
      s.fuel = 1;
      s.maxMultiple = ONLINE_LUDICROUS_MAX_MULTIPLE;
    } else {
      s.phase = "recharge";
    }
  }

  if (s.phase === "burst") {
    burstElapsed += safeDt;
    // One continuous bar: drain over burst + taper (15s total).
    const cycleSec =
      ONLINE_LUDICROUS_BURST_SEC + ONLINE_LUDICROUS_TAPER_SEC;
    s.fuel = clamp01(1 - burstElapsed / cycleSec);
    s.maxMultiple = ONLINE_LUDICROUS_MAX_MULTIPLE;
    if (burstElapsed >= ONLINE_LUDICROUS_BURST_SEC) {
      s.phase = "taper";
      taperElapsed = 0;
    }
    return s.maxMultiple;
  }

  if (s.phase === "taper") {
    taperElapsed += safeDt;
    const cycleSec =
      ONLINE_LUDICROUS_BURST_SEC + ONLINE_LUDICROUS_TAPER_SEC;
    const elapsed = ONLINE_LUDICROUS_BURST_SEC + taperElapsed;
    s.fuel = clamp01(1 - elapsed / cycleSec);
    const t = clamp01(taperElapsed / ONLINE_LUDICROUS_TAPER_SEC);
    // 100× → 1× over the taper window (bar already tracks remaining fuel).
    s.maxMultiple =
      ONLINE_LUDICROUS_MAX_MULTIPLE * (1 - t) + 1 * t;
    if (taperElapsed >= ONLINE_LUDICROUS_TAPER_SEC) {
      s.phase = "recharge";
      s.fuel = 0;
      s.maxMultiple = 1;
      burstElapsed = 0;
      taperElapsed = 0;
    }
    return s.maxMultiple;
  }

  // recharge while still holding F — speed tracks remaining fuel.
  s.maxMultiple = Math.max(1, s.fuel * ONLINE_LUDICROUS_MAX_MULTIPLE);
  // Drain residual over the same 15s envelope if they keep holding F.
  const drainSec =
    ONLINE_LUDICROUS_BURST_SEC + ONLINE_LUDICROUS_TAPER_SEC;
  s.fuel = clamp01(s.fuel - safeDt / drainSec);
  if (s.fuel <= 0.001) {
    s.fuel = 0;
    s.maxMultiple = 1;
  }
  return s.maxMultiple;
}

/**
 * Autopilot (label travel) fuel cycle for Orbit Online:
 * ludicrous → taper → 1× while recharging 10s → auto-reengage ludicrous,
 * until the caller stops requesting (`wantLudicrous` false).
 */
export function tickOnlineAutopilotWarpFuel(
  dt: number,
  wantLudicrous: boolean,
): number {
  const s = onlineWarpFuelState;
  const safeDt = Math.min(Math.max(dt, 0), 0.1);

  if (!wantLudicrous) {
    return tickOnlineWarpFuel(dt, false);
  }

  // Forced recharge window at 1× — do not keep burning; refill then re-burst.
  if (
    s.phase === "recharge" ||
    (s.fuel < 0.995 && s.phase !== "burst" && s.phase !== "taper")
  ) {
    s.visible = true;
    s.phase = "recharge";
    s.fuel = clamp01(s.fuel + safeDt / ONLINE_LUDICROUS_RECHARGE_SEC);
    if (s.fuel >= 1) {
      s.fuel = 1;
      s.phase = "idle";
      // Immediately start the next ludicrous burst.
      return tickOnlineWarpFuel(dt, true);
    }
    s.maxMultiple = 1;
    return 1;
  }

  return tickOnlineWarpFuel(dt, true);
}

/**
 * Cap a desired warp speed by Online fuel. Speeds at/under 1× c do not drain;
 * anything faster consumes fuel like F-key ludicrous and is limited to the bar.
 */
export function applyOnlineWarpFuelToSpeed(
  dt: number,
  desiredSpeedUnits: number,
): number {
  const overdrive = desiredSpeedUnits > LIGHTSPEED_MAX * 1.02;
  const mult = tickOnlineWarpFuel(dt, overdrive);
  const cap = LIGHTSPEED_MAX * Math.max(1, mult);
  return Math.min(desiredSpeedUnits, cap);
}
