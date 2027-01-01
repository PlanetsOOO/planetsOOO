/**
 * Orbit Online trackable registry — the dual catalog merged into the shape
 * the proximity marker/label pipeline (Pass C1: `OnlineTrackables.tsx`,
 * `proximityLabel.ts`) consumes:
 *   - truth: `data/minorBodies.ts` (real JPL SBDB elements)
 *   - game: `lib/online/gameNodes.ts` (authored fictional nodes)
 * Both propagate via the same accelerated Online orbit clock
 * (`lib/online/orbitTime.ts`) once wired at the call sites — this registry
 * itself is time-source agnostic. `bodyClass` comes from each entry's own
 * (optional) `MinorBody.bodyClass`, defaulting to "rock" — most entries are
 * small bodies; fog-of-war encounters (`hazardRock`/`fieldPocket`) opt in.
 */

import * as THREE from "three";
import {
  getMinorBodyHeliocentricPosition,
  MINOR_BODIES,
  type MinorBodyOrigin,
} from "@/data/minorBodies";
import { KM_PER_UNIT } from "@/data/astronomy";
import { GAME_NODES } from "@/lib/online/gameNodes";
import type { ProximityBodyClass } from "@/lib/online/proximityLabel";
import { viewerPosition } from "@/lib/viewerState";

export interface OnlineTrackable {
  id: string;
  name: string;
  bodyClass: ProximityBodyClass;
  origin: MinorBodyOrigin;
  /** Writes the trackable's absolute heliocentric position (legacy units) into `target`. */
  resolvePosition: (date: Date, target: THREE.Vector3) => THREE.Vector3;
}

export const ONLINE_TRACKABLES: OnlineTrackable[] = [
  ...MINOR_BODIES,
  ...GAME_NODES,
].map((body) => ({
  id: body.id,
  name: body.name,
  bodyClass: (body.bodyClass ?? "rock") as ProximityBodyClass,
  origin: body.origin,
  resolvePosition: (date: Date, target: THREE.Vector3) =>
    getMinorBodyHeliocentricPosition(body, date, target),
}));

export interface NearestTrackable {
  id: string;
  name: string;
  bodyClass: ProximityBodyClass;
  distanceKm: number;
}

const _scratch = new THREE.Vector3();

/** Shared by the scan readout and extraction tick — avoids two copies drifting apart. */
export function findNearestTrackable(date: Date): NearestTrackable | null {
  let best: NearestTrackable | null = null;
  for (const trackable of ONLINE_TRACKABLES) {
    trackable.resolvePosition(date, _scratch);
    const distanceKm = viewerPosition.distanceTo(_scratch) * KM_PER_UNIT;
    if (!best || distanceKm < best.distanceKm) {
      best = {
        id: trackable.id,
        name: trackable.name,
        bodyClass: trackable.bodyClass,
        distanceKm,
      };
    }
  }
  return best;
}
