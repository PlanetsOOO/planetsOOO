/**
 * Orbit Online hazard-rock collision — same closing-speed/clearance/TTI math
 * as `collision.ts` (real planets/Moon/ISS), but a deliberately separate,
 * parallel module: hazard rocks are game-layer trackables propagated via the
 * accelerated Online orbit clock (`orbitTime.ts`), not the real simulation
 * clock `collision.ts` uses. Keeping them separate means zero risk to the
 * already-shipped real-body collision + calm SA line.
 */

import * as THREE from "three";
import { kmToUnits } from "@/data/astronomy";
import { getOnlineOrbitDate } from "@/lib/online/orbitTime";
import { ONLINE_TRACKABLES } from "@/lib/online/trackables";
import { viewerPosition } from "@/lib/viewerState";

/** Soft shell above the physical radius for hard collision. */
const COLLISION_PAD_MULT = 1.05;
/** Crash lamp arms when predicted time-to-surface drops below this many seconds. */
const IMMINENT_TTI_SEC = 4.5;
/** Ignore crawl approaches (scene units/s). */
const MIN_CLOSING_SPEED = 0.05;

/** Physical radii (km) — large enough that a fast approach is a real hazard. */
const HAZARD_ROCK_RADIUS_KM: Record<string, number> = {
  "game-hazard-solari": 55,
  "game-hazard-kuiper": 90,
  "game-hazard-helios": 40,
  "game-hazard-voidborn": 70,
  "game-hazard-terra": 60,
  "game-hazard-ring": 80,
};

const HAZARD_ROCKS = ONLINE_TRACKABLES.filter(
  (t) => t.bodyClass === "hazardRock" && t.id in HAZARD_ROCK_RADIUS_KM,
).map((t) => ({
  ...t,
  radius: kmToUnits(HAZARD_ROCK_RADIUS_KM[t.id]!),
}));

export type HazardCollisionLevel = "none" | "imminent" | "impact";

export interface HazardCollisionTelemetry {
  level: HazardCollisionLevel;
  imminent: boolean;
  bodyName: string | null;
  clearance: number;
  timeToImpact: number;
  severity: number;
  closingSpeed: number;
}

export const onlineHazardCollisionState: HazardCollisionTelemetry = {
  level: "none",
  imminent: false,
  bodyName: null,
  clearance: Infinity,
  timeToImpact: Infinity,
  severity: 0,
  closingSpeed: 0,
};

export function resetOnlineHazardCollisionState(): void {
  onlineHazardCollisionState.level = "none";
  onlineHazardCollisionState.imminent = false;
  onlineHazardCollisionState.bodyName = null;
  onlineHazardCollisionState.clearance = Infinity;
  onlineHazardCollisionState.timeToImpact = Infinity;
  onlineHazardCollisionState.severity = 0;
  onlineHazardCollisionState.closingSpeed = 0;
}

const _pos = new THREE.Vector3();
const _normal = new THREE.Vector3();

interface NearestHazardHit {
  name: string;
  radius: number;
  distance: number;
  clearance: number;
  nx: number;
  ny: number;
  nz: number;
}

function findNearestHazardRock(): NearestHazardHit | null {
  const date = getOnlineOrbitDate();
  let best: NearestHazardHit | null = null;

  for (const rock of HAZARD_ROCKS) {
    rock.resolvePosition(date, _pos);
    const distance = viewerPosition.distanceTo(_pos);
    const clearance = distance - rock.radius;
    if (!best || clearance < best.clearance) {
      _normal.copy(viewerPosition).sub(_pos);
      const len = _normal.length() || 1;
      best = {
        name: rock.name,
        radius: rock.radius,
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
 * Update hazard-rock crash telemetry and resolve hard collisions. Mutates
 * `viewerPosition`/`velocity` on impact, same contract as
 * `resolveOnlineBodyCollision`. Call after integrating motion.
 */
export function resolveOnlineHazardCollision(
  velocity: THREE.Vector3,
  accel: THREE.Vector3,
): HazardCollisionTelemetry {
  const nearest = findNearestHazardRock();
  if (!nearest) {
    resetOnlineHazardCollisionState();
    return onlineHazardCollisionState;
  }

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

  let level: HazardCollisionLevel = "none";
  let severity = 0;
  if (nearest.clearance <= 0) {
    level = "impact";
    severity = 1;
  } else if (imminent) {
    level = "imminent";
    severity = THREE.MathUtils.clamp(1 - timeToImpact / IMMINENT_TTI_SEC, 0.35, 1);
  }

  onlineHazardCollisionState.level = level;
  onlineHazardCollisionState.imminent = imminent || level === "impact";
  onlineHazardCollisionState.bodyName = nearest.name;
  onlineHazardCollisionState.clearance = nearest.clearance;
  onlineHazardCollisionState.timeToImpact = timeToImpact;
  onlineHazardCollisionState.severity = severity;
  onlineHazardCollisionState.closingSpeed = closing;

  const shell = nearest.radius * COLLISION_PAD_MULT;
  if (nearest.distance < shell) {
    const push = shell - nearest.distance;
    viewerPosition.x += nearest.nx * push;
    viewerPosition.y += nearest.ny * push;
    viewerPosition.z += nearest.nz * push;

    const inward =
      velocity.x * nearest.nx + velocity.y * nearest.ny + velocity.z * nearest.nz;
    if (inward < 0) {
      velocity.x -= nearest.nx * inward;
      velocity.y -= nearest.ny * inward;
      velocity.z -= nearest.nz * inward;
    }
    velocity.multiplyScalar(0.25);
    accel.set(0, 0, 0);

    onlineHazardCollisionState.level = "impact";
    onlineHazardCollisionState.imminent = true;
    onlineHazardCollisionState.severity = 1;
    onlineHazardCollisionState.clearance = 0;
    onlineHazardCollisionState.timeToImpact = 0;
  }

  return onlineHazardCollisionState;
}
