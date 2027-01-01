/**
 * Orbit Online colony depots — one stub station per faction home division,
 * sitting at that faction's session-spawn point (`computeDivisionSpawn`).
 * Peacetime deposit target for Pass C4 — a marker + proximity label, not a
 * city sim.
 *
 * Wartime hook: `factionId` is the same contest key `resources.ts`'s
 * `factionControl` stub anticipates — nothing enforces ownership yet, so any
 * depot can be deposited at during peacetime.
 */
import * as THREE from "three";
import { AU_UNITS } from "@/lib/astronomy/constants";
import { KM_PER_UNIT } from "@/data/astronomy";
import {
  ONLINE_DIVISION_SPAWN_AU,
  ORBIT_DIVISIONS,
} from "@/lib/online/divisions";
import type { OrbitFactionId } from "@/lib/online/factions";
import { viewerPosition } from "@/lib/viewerState";

export interface OnlineDepot {
  id: string;
  name: string;
  factionId: OrbitFactionId;
  color: string;
  /** Absolute heliocentric position (legacy units) — stationary, no propagation. */
  position: THREE.Vector3;
}

const radiusUnits = ONLINE_DIVISION_SPAWN_AU * AU_UNITS;

export const ONLINE_DEPOTS: OnlineDepot[] = ORBIT_DIVISIONS.map((division) => ({
  id: `depot-${division.homeFactionId}`,
  name: `${division.name} Depot`,
  factionId: division.homeFactionId,
  color: division.color,
  position: new THREE.Vector3(
    Math.cos(division.centerAngle) * radiusUnits,
    AU_UNITS * 0.04,
    Math.sin(division.centerAngle) * radiusUnits,
  ),
}));

export interface NearestDepot {
  id: string;
  name: string;
  factionId: OrbitFactionId;
  distanceKm: number;
}

export function findNearestDepot(): NearestDepot | null {
  let best: NearestDepot | null = null;
  for (const depot of ONLINE_DEPOTS) {
    const distanceKm = viewerPosition.distanceTo(depot.position) * KM_PER_UNIT;
    if (!best || distanceKm < best.distanceKm) {
      best = {
        id: depot.id,
        name: depot.name,
        factionId: depot.factionId,
        distanceKm,
      };
    }
  }
  return best;
}
