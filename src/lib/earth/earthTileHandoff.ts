/**
 * Earth approach visual phases aligned with flight regimes:
 *
 *   space        → opaque globe LOD
 *   atmosphere   → veil + sparse clouds (tiles hold under veil)
 *   surface      → depth-scaled Mercator landscape
 *
 * Blend weights for clouds/tiles prefer `earthFlightRegimeState` when flying.
 */

import { EARTH_APPROACH_LAYERS } from "@/data/earthApproachStack";
import {
  EARTH_TILE_MAX_ZOOM,
  EARTH_TILE_MIN_ZOOM,
} from "@/lib/earth/earthTileUrl";
import * as THREE from "three";

export type EarthVisualPhase = "space" | "atmosphere" | "surface";

export const EARTH_ATMO_OUTER_RATIO = 8;
export const EARTH_ATMO_PEAK_ALT_KM = 120;
export const EARTH_ATMO_OUTER_ALT_KM = 45_000;

/** Distant landscape may start emerging (AGL). */
export const EARTH_TILE_START_ALT_KM = 5_000;
/** Surface tiles fully visible (AGL). */
export const EARTH_TILE_FULL_ALT_KM = 280;

/** Base half-width of the tile ring (expanded at high zoom in the patch). */
export const EARTH_TILE_RING = 1;
export const EARTH_TILE_RING_MAX = 2;

/** Seconds of dwell to climb one zoom level while closing. */
export const EARTH_TILE_ZOOM_DWELL_SEC = 3.5;

export const EARTH_TILE_HANDOFF_OUTER_RATIO =
  EARTH_APPROACH_LAYERS[4]?.outerRatio ?? 2.8;

export interface EarthTileHandoffState {
  active: boolean;
  phase: EarthVisualPhase;
  /** 0 = no surface tiles, 1 = full overlay. */
  blend: number;
  /** 0–1 atmosphere limb strength. */
  atmosphere: number;
  lat: number;
  lon: number;
  altitudeKm: number;
  zoom: number;
  credit: string;
}

export const earthTileHandoffState: EarthTileHandoffState = {
  active: false,
  phase: "space",
  blend: 0,
  atmosphere: 0,
  lat: 0,
  lon: 0,
  altitudeKm: 0,
  zoom: EARTH_TILE_MIN_ZOOM,
  credit: "",
};

export function resetEarthTileHandoff(): void {
  earthTileHandoffState.active = false;
  earthTileHandoffState.phase = "space";
  earthTileHandoffState.blend = 0;
  earthTileHandoffState.atmosphere = 0;
  earthTileHandoffState.altitudeKm = 0;
  earthTileHandoffState.zoom = EARTH_TILE_MIN_ZOOM;
  earthTileHandoffState.credit = "";
}

/** Visual surface band (matches flight lock, slightly softer). */
const EARTH_SURFACE_LOCK_VIS_KM = 50;

export function resolveEarthVisualPhase(
  altitudeKm: number,
  distanceRatio: number,
): EarthVisualPhase {
  if (altitudeKm <= EARTH_SURFACE_LOCK_VIS_KM && distanceRatio <= 1.05) {
    return "surface";
  }
  if (
    distanceRatio <= EARTH_ATMO_OUTER_RATIO &&
    altitudeKm <= EARTH_ATMO_OUTER_ALT_KM
  ) {
    return "atmosphere";
  }
  return "space";
}

export function earthAtmosphereStrength(altitudeKm: number): number {
  const a = Math.max(0, altitudeKm);
  if (a >= EARTH_ATMO_OUTER_ALT_KM) return 0;
  if (a <= EARTH_ATMO_PEAK_ALT_KM) {
    return THREE.MathUtils.clamp(
      0.1 + 0.14 * (1 - a / Math.max(EARTH_ATMO_PEAK_ALT_KM, 1)),
      0.06,
      0.22,
    );
  }
  const t =
    (EARTH_ATMO_OUTER_ALT_KM - a) /
    (EARTH_ATMO_OUTER_ALT_KM - EARTH_ATMO_PEAK_ALT_KM);
  return THREE.MathUtils.smoothstep(t, 0, 1) * 0.18;
}

export function earthSurfaceTileBlend(altitudeKm: number): number {
  if (altitudeKm >= EARTH_TILE_START_ALT_KM) return 0;
  if (altitudeKm <= EARTH_TILE_FULL_ALT_KM) return 1;
  return (
    1 -
    THREE.MathUtils.smoothstep(
      altitudeKm,
      EARTH_TILE_FULL_ALT_KM,
      EARTH_TILE_START_ALT_KM,
    )
  );
}

/** @deprecated use earthSurfaceTileBlend */
export function earthTileHandoffBlend(distanceRatio: number): number {
  if (distanceRatio >= EARTH_TILE_HANDOFF_OUTER_RATIO) return 0;
  if (distanceRatio <= 1.15) return 1;
  return (
    1 -
    THREE.MathUtils.smoothstep(distanceRatio, 1.15, EARTH_TILE_HANDOFF_OUTER_RATIO)
  );
}

/**
 * Continuous depth → zoom (GE-style). Higher altitude → coarser tiles;
 * near-surface → z12 imagery.
 */
export function altitudeKmToZoom(altitudeKm: number): number {
  const a = Math.max(8, altitudeKm);
  // z ≈ 12 at ~25 km, z ≈ 5 at ~4,500 km
  const z = 12 - Math.log2(Math.max(a / 25, 1));
  return THREE.MathUtils.clamp(z, 5, EARTH_TILE_MAX_ZOOM);
}

export function clampEarthTileZoom(z: number): number {
  return THREE.MathUtils.clamp(
    Math.round(z),
    EARTH_TILE_MIN_ZOOM,
    EARTH_TILE_MAX_ZOOM,
  );
}

/** Wider footprint at higher zoom so detail fills the FOV. */
export function earthTileRingForZoom(zoom: number): number {
  if (zoom >= 10) return EARTH_TILE_RING_MAX;
  if (zoom >= 8) return Math.min(EARTH_TILE_RING_MAX, 2);
  return EARTH_TILE_RING;
}

export function earthTileClosingCap(
  altitudeKm: number,
  earthRadiusUnits: number,
): number {
  if (altitudeKm > EARTH_TILE_START_ALT_KM) {
    return earthRadiusUnits * 0.08;
  }
  const zoom = altitudeKmToZoom(altitudeKm);
  const bandKm =
    zoom <= 6 ? 500 : zoom <= 8 ? 220 : zoom <= 10 ? 90 : 35;
  const bandUnits = bandKm / 1_000;
  return Math.max(
    earthRadiusUnits * 0.0015,
    bandUnits / EARTH_TILE_ZOOM_DWELL_SEC,
  );
}
