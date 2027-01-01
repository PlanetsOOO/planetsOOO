/**
 * Orbit Online body proximity + collision (planets, Moon, ISS).
 * Hazard lamp arms only when a crash is imminent (closing speed × clearance).
 */

import * as THREE from "three";
import { ISS } from "@/data/iss";
import { MOON } from "@/data/moon";
import type { NavTargetId } from "@/data/navigationTargets";
import { PLANETS } from "@/data/planets";
import { distanceToBodyCenter } from "@/lib/bodyOrbit";
import { resolveNavTargetHeliocentric } from "@/lib/navTargetBody";
import { getSimulationDate } from "@/lib/simulationTime";
import { viewerPosition } from "@/lib/viewerState";

/** Soft shell above the physical radius for hard collision. */
const COLLISION_PAD_MULT = 1.02;

/**
 * Crash lamp arms when predicted time-to-surface (along closing velocity)
 * drops below this many seconds.
 */
const IMMINENT_TTI_SEC = 4.5;
/** Ignore crawl approaches — must be closing at least this fast (scene units/s). */
const MIN_CLOSING_SPEED = 0.35;

const COLLIDABLE: Array<{ id: NavTargetId; name: string; radius: number }> = [
  ...PLANETS.map((p) => ({
    id: p.id as NavTargetId,
    name: p.name,
    radius: p.radius,
  })),
  { id: "moon", name: MOON.name, radius: MOON.radius },
  { id: "iss", name: ISS.name, radius: Math.max(ISS.boundingRadius, 0.05) },
];

export type OnlineHazardLevel = "none" | "imminent" | "impact";

export interface OnlineCollisionTelemetry {
  level: OnlineHazardLevel;
  /** True when impact is predicted soon from speed + distance. */
  imminent: boolean;
  bodyName: string | null;
  clearance: number;
  /** Predicted seconds to surface along closing vector; Infinity if not closing. */
  timeToImpact: number;
  /** 0–1 lamp intensity (higher = sooner impact). */
  severity: number;
  /** Signed closing speed toward nearest body (scene units/s); negative = receding. */
  closingSpeed: number;
}

export const onlineCollisionState: OnlineCollisionTelemetry = {
  level: "none",
  imminent: false,
  bodyName: null,
  clearance: Infinity,
  timeToImpact: Infinity,
  severity: 0,
  closingSpeed: 0,
};

export function resetOnlineCollisionState() {
  onlineCollisionState.level = "none";
  onlineCollisionState.imminent = false;
  onlineCollisionState.bodyName = null;
  onlineCollisionState.clearance = Infinity;
  onlineCollisionState.timeToImpact = Infinity;
  onlineCollisionState.severity = 0;
  onlineCollisionState.closingSpeed = 0;
}

const _body = new THREE.Vector3();
const _normal = new THREE.Vector3();

interface NearestHit {
  name: string;
  radius: number;
  distance: number;
  clearance: number;
  nx: number;
  ny: number;
  nz: number;
}

function findNearestBody(date = getSimulationDate()): NearestHit | null {
  let best: NearestHit | null = null;

  for (const body of COLLIDABLE) {
    const pos = resolveNavTargetHeliocentric(body.id, _body, date);
    if (!pos) continue;
    const distance = distanceToBodyCenter(viewerPosition, pos);
    const clearance = distance - body.radius;
    if (!best || clearance < best.clearance) {
      _normal.copy(viewerPosition).sub(pos);
      const len = _normal.length() || 1;
      best = {
        name: body.name,
        radius: body.radius,
        distance,
        clearance,
        nx: _normal.x / len,
        ny: _normal.y / len,
        nz: _normal.z / len,
      };
    }
  }

  return best;
}

/**
 * Update imminent-crash telemetry and resolve hard collisions.
 * Mutates `viewerPosition` / `velocity` on impact. Call after integrating motion.
 */
export function resolveOnlineBodyCollision(
  velocity: THREE.Vector3,
  accel: THREE.Vector3,
): OnlineCollisionTelemetry {
  const nearest = findNearestBody();
  if (!nearest) {
    resetOnlineCollisionState();
    return onlineCollisionState;
  }

  // Positive when moving toward the body (inward along surface normal).
  const closing =
    -(
      velocity.x * nearest.nx +
      velocity.y * nearest.ny +
      velocity.z * nearest.nz
    );
  const clearance = Math.max(nearest.clearance, 0);
  const timeToImpact =
    closing > MIN_CLOSING_SPEED ? clearance / closing : Infinity;

  const imminent =
    Number.isFinite(timeToImpact) && timeToImpact <= IMMINENT_TTI_SEC;

  let level: OnlineHazardLevel = "none";
  let severity = 0;

  if (nearest.clearance <= 0) {
    level = "impact";
    severity = 1;
  } else if (imminent) {
    level = "imminent";
    severity = THREE.MathUtils.clamp(
      1 - timeToImpact / IMMINENT_TTI_SEC,
      0.35,
      1,
    );
  }

  onlineCollisionState.level = level;
  onlineCollisionState.imminent = imminent || level === "impact";
  onlineCollisionState.bodyName = nearest.name;
  onlineCollisionState.clearance = nearest.clearance;
  onlineCollisionState.timeToImpact = timeToImpact;
  onlineCollisionState.severity = severity;
  onlineCollisionState.closingSpeed = closing;

  const shell = nearest.radius * COLLISION_PAD_MULT;
  if (nearest.distance < shell) {
    const push = shell - nearest.distance;
    viewerPosition.x += nearest.nx * push;
    viewerPosition.y += nearest.ny * push;
    viewerPosition.z += nearest.nz * push;

    const inward =
      velocity.x * nearest.nx +
      velocity.y * nearest.ny +
      velocity.z * nearest.nz;
    if (inward < 0) {
      velocity.x -= nearest.nx * inward;
      velocity.y -= nearest.ny * inward;
      velocity.z -= nearest.nz * inward;
    }
    velocity.multiplyScalar(0.25);
    accel.set(0, 0, 0);

    onlineCollisionState.level = "impact";
    onlineCollisionState.imminent = true;
    onlineCollisionState.severity = 1;
    onlineCollisionState.clearance = 0;
    onlineCollisionState.timeToImpact = 0;
  }

  return onlineCollisionState;
}
