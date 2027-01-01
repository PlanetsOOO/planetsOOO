/**
 * Earth flight regimes — schedule-based handoffs (speed-agnostic):
 *
 *   1. space       — free 6DOF / warp
 *   2. atmosphere  — entry corridor + momentary veil + cloud pass
 *   3. surface     — jet cruise + depth-scaled Mercator landscape
 *
 * Governor rule: every frame while closing on Earth,
 *   maxClosing = remainingDistance / scheduleSeconds
 * Faster approaches engage earlier automatically. Never clamp |v| as a whole
 * during the corridor (that left tangential orbit). Bleed radial first, then
 * settle into the jet band.
 */

import * as THREE from "three";
import { getPlanet } from "@/data/planets";
import { getTargetPosition } from "@/lib/targetPositions";
import { viewerPosition } from "@/lib/viewerState";

export type EarthFlightRegime = "space" | "atmosphere" | "surface";

/** Karman-line-ish interface — scenery commits to atmosphere. */
export const EARTH_ATMO_INTERFACE_ALT_KM = 100;

/** Seconds of inbound time we always reserve above the interface (any speed). */
export const EARTH_ATMO_ARRIVE_SEC = 22;

/** Lead time before interface when the corridor / warp-drop arms. */
export const EARTH_ATMO_IMMINENT_TTI_SEC = EARTH_ATMO_ARRIVE_SEC;

/** Hysteresis exit back to space. */
export const EARTH_ATMO_EXIT_ALT_KM = 160;

/** Seconds to descend interface → surface-lock band after commit. */
export const EARTH_ATMO_DESCENT_DWELL_SEC = 40;

/** Surface flight engages below this AGL. */
export const EARTH_SURFACE_LOCK_ALT_KM = 42;
export const EARTH_SURFACE_EXIT_ALT_KM = 85;

/** Soft floor above the ellipsoid (scene units). */
export const EARTH_SURFACE_FLOOR_UNITS = 0.00015;
export const EARTH_SURFACE_CRUISE_ALT_KM = 12;

/** Inward floor while committed (prevents orbit capture). */
export const EARTH_ATMO_MIN_DESCENT = 0.0008;

/** Cap on scheduled closing (scene units/s) — still far below warp. */
export const EARTH_ATMO_MAX_DESCENT = 40;

/** Base radial bleed (1/s); scales up with overshoot. */
export const EARTH_ATMO_BRAKE_RATE = 2.2;

/** Tangential damp during corridor (1/s). */
export const EARTH_ATMO_TANGENTIAL_DAMP = 0.9;

/**
 * Atmospheric / surface cruise — ~fighter jet (~1,100 km/h).
 * Scene units/s (1 unit = 1,000 km). Shift = ×2, F = ×5.
 */
export const EARTH_JET_CRUISE_KM_PER_H = 1_100;
export const EARTH_JET_CRUISE_SPEED =
  EARTH_JET_CRUISE_KM_PER_H / 3_600 / 1_000;
export const EARTH_JET_SHIFT_MULT = 2;
export const EARTH_JET_F_MULT = 5;
export const EARTH_JET_SPEED_SETTLE_RATE = 1.35;

/** @deprecated jet cruise owns surface speed */
export const EARTH_SURFACE_MAX_SPEED = EARTH_JET_CRUISE_SPEED * EARTH_JET_F_MULT;

/** Veil peaks around interface crossing, then clears into surface. */
export const EARTH_ENTRY_VEIL_LEAD_SEC = 3.5;
export const EARTH_ENTRY_VEIL_HOLD_SEC = 1.8;
export const EARTH_ENTRY_VEIL_FADE_SEC = 5.5;

export interface EarthFlightRegimeState {
  regime: EarthFlightRegime;
  altitudeKm: number;
  distanceRatio: number;
  radial: THREE.Vector3;
  earthCenter: THREE.Vector3 | null;
  entryCommitted: boolean;
  /** Seconds to atmosphere interface; Infinity if not inbound. */
  ttiAtmosphere: number;
  /** Corridor active (schedule overshoot or committed). */
  braking: boolean;
  surfaceLocked: boolean;
  /**
   * 0–1 momentary atmospheric obscure during space→atmo.
   * Peaks near interface; clears as landscape takes over.
   */
  entryVeil: number;
  /** 0–1 atmosphere scenery weight (clouds). */
  atmoBlend: number;
  /** 0–1 surface landscape weight (tiles), depth-smoothed. */
  surfaceBlend: number;
  /** Seconds since interface commit (veil timing). */
  entryAgeSec: number;
}

export const earthFlightRegimeState: EarthFlightRegimeState = {
  regime: "space",
  altitudeKm: Infinity,
  distanceRatio: Infinity,
  radial: new THREE.Vector3(0, 1, 0),
  earthCenter: null,
  entryCommitted: false,
  ttiAtmosphere: Infinity,
  braking: false,
  surfaceLocked: false,
  entryVeil: 0,
  atmoBlend: 0,
  surfaceBlend: 0,
  entryAgeSec: 0,
};

const _earth = new THREE.Vector3();
const _radial = new THREE.Vector3();
const _horizonF = new THREE.Vector3();
const _horizonR = new THREE.Vector3();
const _up = new THREE.Vector3();
const _levelQ = new THREE.Quaternion();
const _from = new THREE.Quaternion();
const _tmp = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _basis = new THREE.Matrix4();

function earthRadiusUnits(): number {
  return getPlanet("earth").radius;
}

export function resetEarthFlightRegime(): void {
  earthFlightRegimeState.regime = "space";
  earthFlightRegimeState.altitudeKm = Infinity;
  earthFlightRegimeState.distanceRatio = Infinity;
  earthFlightRegimeState.earthCenter = null;
  earthFlightRegimeState.entryCommitted = false;
  earthFlightRegimeState.ttiAtmosphere = Infinity;
  earthFlightRegimeState.braking = false;
  earthFlightRegimeState.surfaceLocked = false;
  earthFlightRegimeState.entryVeil = 0;
  earthFlightRegimeState.atmoBlend = 0;
  earthFlightRegimeState.surfaceBlend = 0;
  earthFlightRegimeState.entryAgeSec = 0;
}

export function resolveEarthFlightRegime(
  altitudeKm: number,
  distanceRatio: number,
  entryCommitted: boolean,
  surfaceLocked: boolean,
): EarthFlightRegime {
  if (surfaceLocked) {
    if (altitudeKm <= EARTH_SURFACE_EXIT_ALT_KM && distanceRatio <= 1.05) {
      return "surface";
    }
  } else if (
    altitudeKm <= EARTH_SURFACE_LOCK_ALT_KM &&
    distanceRatio <= 1.02
  ) {
    return "surface";
  }

  if (entryCommitted || altitudeKm <= EARTH_ATMO_INTERFACE_ALT_KM) {
    if (altitudeKm <= EARTH_ATMO_EXIT_ALT_KM) return "atmosphere";
  }
  return "space";
}

/**
 * Max inward speed (scene units/s) so the remaining altitude band
 * is crossed in `scheduleSec`. Faster craft → smaller allowed closing
 * relative to distance → earlier engagement.
 */
export function earthScheduleClosingCap(
  remainingKm: number,
  scheduleSec: number,
): number {
  const remainingUnits = Math.max(0, remainingKm) / 1_000;
  if (remainingUnits <= 1e-9) return EARTH_ATMO_MIN_DESCENT;
  return THREE.MathUtils.clamp(
    remainingUnits / Math.max(scheduleSec, 0.5),
    EARTH_ATMO_MIN_DESCENT,
    EARTH_ATMO_MAX_DESCENT,
  );
}

export function earthAtmosphereTargetDescent(altitudeKm: number): number {
  if (altitudeKm > EARTH_ATMO_INTERFACE_ALT_KM) {
    return earthScheduleClosingCap(
      altitudeKm - EARTH_ATMO_INTERFACE_ALT_KM,
      EARTH_ATMO_ARRIVE_SEC,
    );
  }
  return earthScheduleClosingCap(
    Math.max(0, altitudeKm - EARTH_SURFACE_LOCK_ALT_KM),
    EARTH_ATMO_DESCENT_DWELL_SEC,
  );
}

function targetEntryVeil(
  altitudeKm: number,
  tti: number,
  entryCommitted: boolean,
  entryAgeSec: number,
  closing: number,
): number {
  if (entryCommitted) {
    if (entryAgeSec < EARTH_ENTRY_VEIL_HOLD_SEC) return 1;
    const fadeT =
      (entryAgeSec - EARTH_ENTRY_VEIL_HOLD_SEC) / EARTH_ENTRY_VEIL_FADE_SEC;
    return THREE.MathUtils.clamp(1 - fadeT, 0, 1);
  }
  if (closing <= 0 || !Number.isFinite(tti)) return 0;
  if (tti > EARTH_ENTRY_VEIL_LEAD_SEC) return 0;
  return THREE.MathUtils.smoothstep(
    1 - tti / EARTH_ENTRY_VEIL_LEAD_SEC,
    0,
    1,
  );
}

function targetAtmoBlend(
  regime: EarthFlightRegime,
  altitudeKm: number,
  entryVeil: number,
): number {
  if (regime === "space" && entryVeil < 0.05) return 0;
  if (regime === "surface") {
    return THREE.MathUtils.clamp(0.35 - altitudeKm / 200, 0.05, 0.25);
  }
  // Peak mid-atmosphere; veil can fully obscure underneath.
  const depth = THREE.MathUtils.clamp(
    1 - Math.abs(altitudeKm - 70) / 100,
    0.15,
    1,
  );
  return THREE.MathUtils.clamp(depth * 0.85 + entryVeil * 0.4, 0, 1);
}

function targetSurfaceBlend(
  altitudeKm: number,
  entryVeil: number,
  regime: EarthFlightRegime,
): number {
  // Distant landscape from ~5,000 km; full by ~280 km; veiled during peak entry.
  const emerge = 1 - THREE.MathUtils.smoothstep(altitudeKm, 280, 5_000);
  if (regime === "space" && emerge < 0.02) return 0;
  const reveal = 1 - entryVeil * 0.92;
  return THREE.MathUtils.clamp(emerge * reveal, 0, 1);
}

export function tickEarthFlightRegime(
  velocity?: THREE.Vector3,
  dt = 0,
): EarthFlightRegimeState {
  const earth = getTargetPosition("earth");
  if (!earth) {
    resetEarthFlightRegime();
    return earthFlightRegimeState;
  }

  _earth.copy(earth);
  const radius = earthRadiusUnits();
  const dist = viewerPosition.distanceTo(_earth);
  const distanceRatio = dist / Math.max(radius, 1e-6);
  const altitudeKm = Math.max(0, (dist - radius) * 1_000);

  _radial.copy(viewerPosition).sub(_earth);
  if (_radial.lengthSq() < 1e-12) _radial.set(0, 1, 0);
  else _radial.normalize();

  let closing = 0;
  if (velocity) closing = -velocity.dot(_radial);

  const aboveInterface = Math.max(0, altitudeKm - EARTH_ATMO_INTERFACE_ALT_KM);
  const closingKmS = closing * 1_000;
  const tti =
    closingKmS > 0.02 ? aboveInterface / closingKmS : Infinity;

  const scheduleCap = earthAtmosphereTargetDescent(altitudeKm);
  const overshoot = closing > scheduleCap * 1.02 && closing > 0;
  const imminent =
    Number.isFinite(tti) && tti <= EARTH_ATMO_IMMINENT_TTI_SEC && closing > 0;

  let entryCommitted = earthFlightRegimeState.entryCommitted;
  let entryAgeSec = earthFlightRegimeState.entryAgeSec;
  if (altitudeKm <= EARTH_ATMO_INTERFACE_ALT_KM) {
    if (!entryCommitted) entryAgeSec = 0;
    entryCommitted = true;
  }
  if (altitudeKm > EARTH_ATMO_EXIT_ALT_KM * 1.6) {
    entryCommitted = false;
    entryAgeSec = 0;
  }

  const braking = overshoot || imminent || entryCommitted;

  let surfaceLocked = earthFlightRegimeState.surfaceLocked;
  const regime = resolveEarthFlightRegime(
    altitudeKm,
    distanceRatio,
    entryCommitted,
    surfaceLocked,
  );
  surfaceLocked = regime === "surface";

  let entryVeil = earthFlightRegimeState.entryVeil;
  let atmoBlend = earthFlightRegimeState.atmoBlend;
  let surfaceBlend = earthFlightRegimeState.surfaceBlend;

  if (dt > 0) {
    if (entryCommitted) entryAgeSec += dt;

    const veilTarget = targetEntryVeil(
      altitudeKm,
      tti,
      entryCommitted,
      entryAgeSec,
      closing,
    );
    const veilRate = veilTarget > entryVeil ? 3.2 : 1.1;
    entryVeil = THREE.MathUtils.lerp(
      entryVeil,
      veilTarget,
      1 - Math.exp(-veilRate * dt),
    );

    const atmoTarget = targetAtmoBlend(regime, altitudeKm, entryVeil);
    const surfaceTarget = targetSurfaceBlend(altitudeKm, entryVeil, regime);
    atmoBlend = THREE.MathUtils.lerp(
      atmoBlend,
      atmoTarget,
      1 - Math.exp(-1.2 * dt),
    );
    surfaceBlend = THREE.MathUtils.lerp(
      surfaceBlend,
      surfaceTarget,
      1 - Math.exp(-0.85 * dt),
    );
  }

  earthFlightRegimeState.regime = regime;
  earthFlightRegimeState.altitudeKm = altitudeKm;
  earthFlightRegimeState.distanceRatio = distanceRatio;
  earthFlightRegimeState.radial.copy(_radial);
  earthFlightRegimeState.earthCenter = _earth;
  earthFlightRegimeState.entryCommitted = entryCommitted;
  earthFlightRegimeState.ttiAtmosphere = tti;
  earthFlightRegimeState.braking = braking;
  earthFlightRegimeState.surfaceLocked = surfaceLocked;
  earthFlightRegimeState.entryVeil = entryVeil;
  earthFlightRegimeState.atmoBlend = atmoBlend;
  earthFlightRegimeState.surfaceBlend = surfaceBlend;
  earthFlightRegimeState.entryAgeSec = entryAgeSec;

  return earthFlightRegimeState;
}

export function earthRegimeBlocksWarp(regime: EarthFlightRegime): boolean {
  return (
    regime === "atmosphere" ||
    regime === "surface" ||
    earthFlightRegimeState.braking
  );
}

export function earthInJetFlight(regime: EarthFlightRegime): boolean {
  return regime === "atmosphere" || regime === "surface";
}

export function earthJetSpeedMultiplier(shiftHeld: boolean, fHeld: boolean): number {
  if (fHeld) return EARTH_JET_F_MULT;
  if (shiftHeld) return EARTH_JET_SHIFT_MULT;
  return 1;
}

export function earthJetMaxSpeed(shiftHeld: boolean, fHeld: boolean): number {
  return EARTH_JET_CRUISE_SPEED * earthJetSpeedMultiplier(shiftHeld, fHeld);
}

export function settleEarthJetSpeed(
  velocity: THREE.Vector3,
  dt: number,
  maxSpeed: number,
): void {
  const speed = velocity.length();
  if (speed <= maxSpeed * 1.02 || speed < 1e-12) return;
  const overshoot = speed / Math.max(maxSpeed, 1e-9);
  const rate = EARTH_JET_SPEED_SETTLE_RATE * THREE.MathUtils.clamp(overshoot, 1, 12);
  const next = THREE.MathUtils.lerp(
    speed,
    maxSpeed,
    1 - Math.exp(-rate * dt),
  );
  velocity.multiplyScalar(next / speed);
}

/**
 * Speed-agnostic corridor: cap radial closing to the schedule every frame.
 */
export function applyEarthAtmosphereEntry(
  velocity: THREE.Vector3,
  dt: number,
): boolean {
  const state = tickEarthFlightRegime(velocity, dt);
  if (!state.earthCenter) return false;

  const jetting = earthInJetFlight(state.regime) || state.entryCommitted;
  if (!state.braking && !jetting) return false;

  if (state.braking && state.regime !== "surface") {
    const radial = state.radial;
    const inward = -velocity.dot(radial);
    const target = earthAtmosphereTargetDescent(state.altitudeKm);

    if (inward > target) {
      const overshoot = inward / Math.max(target, 1e-6);
      const rate =
        EARTH_ATMO_BRAKE_RATE *
        THREE.MathUtils.clamp(0.85 + overshoot * 0.65, 1, 18);
      const next = THREE.MathUtils.lerp(
        inward,
        target,
        1 - Math.exp(-rate * dt),
      );
      velocity.addScaledVector(radial, inward - next);

      // Hard safety: if TTI would still punch through in <0.35s, snap harder.
      const remainKm = Math.max(
        0,
        state.altitudeKm -
          (state.entryCommitted
            ? EARTH_SURFACE_LOCK_ALT_KM
            : EARTH_ATMO_INTERFACE_ALT_KM),
      );
      const nextInward = -velocity.dot(radial);
      const ttiNext =
        nextInward > 1e-6 ? remainKm / (nextInward * 1_000) : Infinity;
      if (ttiNext < 0.35 && remainKm > 1) {
        const emergency = earthScheduleClosingCap(remainKm, 1.2);
        if (nextInward > emergency) {
          velocity.addScaledVector(radial, nextInward - emergency);
        }
      }
    } else if (state.entryCommitted && inward < EARTH_ATMO_MIN_DESCENT) {
      const next = THREE.MathUtils.lerp(
        inward,
        EARTH_ATMO_MIN_DESCENT,
        1 - Math.exp(-1.2 * dt),
      );
      velocity.addScaledVector(radial, inward - next);
    }

    _tangent.copy(velocity).addScaledVector(radial, -velocity.dot(radial));
    if (_tangent.lengthSq() > 1e-8) {
      const damp = Math.exp(-EARTH_ATMO_TANGENTIAL_DAMP * dt);
      const kept = 1 - (1 - damp) * (state.entryCommitted ? 1 : 0.5);
      velocity.addScaledVector(_tangent, kept - 1);
    }
  }

  if (jetting || state.braking) {
    const fMax = EARTH_JET_CRUISE_SPEED * EARTH_JET_F_MULT;
    const speed = velocity.length();
    if (speed > fMax * 1.05) {
      settleEarthJetSpeed(
        velocity,
        dt,
        speed > fMax * 8 ? EARTH_JET_CRUISE_SPEED : fMax,
      );
    }
  }

  return true;
}

export function earthSurfaceHorizonAxes(
  radial: THREE.Vector3,
  lookForward: THREE.Vector3,
  outForward: THREE.Vector3,
  outRight: THREE.Vector3,
  outUp: THREE.Vector3,
): void {
  outUp.copy(radial).normalize();
  outForward
    .copy(lookForward)
    .addScaledVector(outUp, -lookForward.dot(outUp));
  if (outForward.lengthSq() < 1e-8) {
    _tmp.set(0, 1, 0);
    if (Math.abs(outUp.dot(_tmp)) > 0.9) _tmp.set(1, 0, 0);
    outForward.crossVectors(_tmp, outUp);
  }
  outForward.normalize();
  outRight.crossVectors(outForward, outUp).normalize();
}

export function blendOrientationToSurfaceHorizon(
  orientation: THREE.Quaternion,
  radial: THREE.Vector3,
  lookForward: THREE.Vector3,
  dt: number,
  rate = 2.4,
): void {
  earthSurfaceHorizonAxes(radial, lookForward, _horizonF, _horizonR, _up);
  _tmp.copy(_horizonF).negate();
  _basis.makeBasis(_horizonR, _up, _tmp);
  _levelQ.setFromRotationMatrix(_basis);
  _from.copy(orientation);
  orientation
    .slerpQuaternions(_from, _levelQ, 1 - Math.exp(-rate * dt))
    .normalize();
}

export function enforceEarthSurfaceFloor(
  earthCenter: THREE.Vector3,
  radial: THREE.Vector3,
  velocity: THREE.Vector3,
): void {
  const radius = earthRadiusUnits();
  const minDist = radius + EARTH_SURFACE_FLOOR_UNITS;
  const dist = viewerPosition.distanceTo(earthCenter);
  if (dist >= minDist) {
    const inward = -velocity.dot(radial);
    if (dist < radius + EARTH_SURFACE_CRUISE_ALT_KM / 1_000 && inward > 0) {
      const altKm = (dist - radius) * 1_000;
      if (altKm < 2) velocity.addScaledVector(radial, inward);
    }
    return;
  }
  viewerPosition.copy(earthCenter).addScaledVector(radial, minDist);
  const inward = -velocity.dot(radial);
  if (inward > 0) velocity.addScaledVector(radial, inward);
}

/** @deprecated use applyEarthAtmosphereEntry */
export function applyEarthRegimeSpeedLimit(
  velocity: THREE.Vector3,
  dt: number,
): void {
  applyEarthAtmosphereEntry(velocity, dt);
}

export function earthRegimeLabel(regime: EarthFlightRegime): string {
  switch (regime) {
    case "atmosphere":
      return "atmosphere";
    case "surface":
      return "surface flight";
    default:
      return earthFlightRegimeState.braking ? "entry corridor" : "space";
  }
}
