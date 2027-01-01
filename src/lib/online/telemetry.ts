/**
 * Orbit Online cockpit telemetry — power output and attitude, written every
 * frame by FlightControls' online branch, read by DOM HUD overlays that sit
 * outside the R3F Canvas (same polling pattern as warpFuel.ts / collision.ts).
 */

export const onlineFlightTelemetry = {
  /** 0–1 smoothed thrust output (throttleSmoothed), independent of warp state. */
  throttle: 0,
  /** Camera roll in radians — drives the reticle bank ladder. */
  roll: 0,
  /** True once the craft is powered (pointer-locked / mobile flight active). */
  active: false,
};

export function resetOnlineFlightTelemetry() {
  onlineFlightTelemetry.throttle = 0;
  onlineFlightTelemetry.roll = 0;
  onlineFlightTelemetry.active = false;
}
