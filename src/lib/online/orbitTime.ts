/**
 * Orbit Online orbit-time clock — an accelerated virtual date used only to
 * propagate minor-body + game-layer trackables, so districts feel alive
 * within a play session. Planets/Moon/ISS keep using the real, shared
 * `getSimulationDate()` clock — this module is never wired into their
 * position code, so Basic explorer cannot be affected even in principle.
 *
 * The acceleration is a sampling-rate choice, not a position fabrication:
 * trackables still propagate via real Keplerian mechanics (real elements for
 * the truth catalog, deterministic Kepler solving for the game catalog) —
 * they're just sampled at a faster virtual date than the real present.
 */
import { getSimulationDate } from "@/lib/simulationTime";

/**
 * A ~4yr (main-belt-like) period crosses one of 6 wedges in ~15–20 real
 * minutes at this scale; a ~1.5yr node crosses one in ~6–7 minutes. Very
 * long-period objects (e.g. Halley, ~76yr) still take real hours per
 * wedge — an accepted outlier, not the primary scarcity demonstration.
 */
export const ONLINE_ORBIT_TIME_SCALE = 20_000;

let anchorRealMs: number | null = null;
let anchorSimMs = 0;

/** Re-anchor the clock to the current real sim date (e.g. on session start). */
export function resetOnlineOrbitClock(): void {
  anchorRealMs = null;
}

export function getOnlineOrbitDate(): Date {
  const realNow = Date.now();
  if (anchorRealMs === null) {
    anchorRealMs = realNow;
    anchorSimMs = getSimulationDate().getTime();
  }
  const elapsedRealMs = realNow - anchorRealMs;
  return new Date(anchorSimMs + elapsedRealMs * ONLINE_ORBIT_TIME_SCALE);
}
