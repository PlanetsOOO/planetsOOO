/**
 * Orbit Online map divisions — six longitude wedges around the Sun.
 *
 * Mental model (locked):
 * - The planetary **orbit rings are the pie**: Sun at center, outermost
 *   planetary orbit (Neptune) is the pie’s outer crust.
 * - Each **slice** is a district (longitude wedge on the ecliptic).
 * - Each slice extends **up and out** like a beach-ball panel (membership
 *   volume); O-toggle viz shows **boundary glows only**, not filled colors.
 *
 * Objects on (near-)ecliptic orbits travel along the pie and therefore
 * enter/leave districts as they orbit.
 */

import * as THREE from "three";
import { ASTRONOMY, AU_KM } from "@/data/astronomy";
import { AU_UNITS } from "@/lib/astronomy/constants";
import {
  initializeFloatingOriginAt,
  updateCoordinateScaleMode,
} from "@/lib/coordinates/frame";
import { cameraAnglesFromPosition } from "@/lib/navigation";
import {
  ORBIT_FACTIONS,
  type OrbitFactionId,
  isOrbitFactionId,
} from "@/lib/online/factions";
import { getSimulationDate } from "@/lib/simulationTime";
import { viewerPosition } from "@/lib/viewerState";

const TWO_PI = Math.PI * 2;
export const ONLINE_DIVISION_COUNT = 6;
const SECTOR = TWO_PI / ONLINE_DIVISION_COUNT;

/** Heliocentric spawn radius — outside the gas giants, “surrounding” the system. */
export const ONLINE_DIVISION_SPAWN_AU = 18;

/** Place-names for the six wedges (not faction / team names). */
const DIVISION_PLACE_NAMES = [
  "Solward Arc",
  "Kuiper Rim",
  "Helios Crown",
  "Void Expanse",
  "Terra Meridian",
  "Ring Corridor",
] as const;

export interface OrbitDivision {
  id: string;
  name: string;
  index: number;
  /** Faction that starts in this division. */
  homeFactionId: OrbitFactionId;
  /** Center bearing in the ecliptic XZ plane (radians, atan2(z, x)). */
  centerAngle: number;
  /** Accent for HUD (matches home faction). */
  color: string;
}

export const ORBIT_DIVISIONS: readonly OrbitDivision[] = ORBIT_FACTIONS.map(
  (faction, index) => ({
    id: `division-${faction.id}`,
    name: DIVISION_PLACE_NAMES[index]!,
    index,
    homeFactionId: faction.id,
    centerAngle: -Math.PI + SECTOR * (index + 0.5),
    color: faction.color,
  }),
);

/** Ecliptic bearing range for a division wedge (`atan2(z, x)` space). */
export function getDivisionAngleBounds(index: number): {
  start: number;
  end: number;
  center: number;
} {
  const i = ((index % ONLINE_DIVISION_COUNT) + ONLINE_DIVISION_COUNT) % ONLINE_DIVISION_COUNT;
  return {
    start: -Math.PI + SECTOR * i,
    end: -Math.PI + SECTOR * (i + 1),
    center: -Math.PI + SECTOR * (i + 0.5),
  };
}

/**
 * Pie / beach-ball radius = Neptune’s mean orbital distance — the outermost
 * planetary orbit ring is the outer edge of the pie and the equator of the
 * district beach ball.
 */
export const ONLINE_DIVISION_OUTER_AU =
  ASTRONOMY.neptune.semiMajorAxisKm / AU_KM;

/** Keep a clear hole around the Sun so boundary rays don’t eat the corona. */
export const ONLINE_DIVISION_INNER_AU = 0.25;

/**
 * District name labels sit outside the busy inner system (past ~Jupiter/Saturn
 * traffic) so they don’t fight planet / trackable labels. Near the outer crust.
 */
export const ONLINE_DIVISION_LABEL_AU =
  ASTRONOMY.neptune.semiMajorAxisKm / AU_KM * 0.82;

export function getDivisionById(id: string | null | undefined): OrbitDivision | null {
  if (!id) return null;
  return ORBIT_DIVISIONS.find((d) => d.id === id) ?? null;
}

export function getHomeDivisionForFaction(
  factionId: string | null | undefined,
): OrbitDivision | null {
  if (!factionId || !isOrbitFactionId(factionId)) return null;
  return (
    ORBIT_DIVISIONS.find((d) => d.homeFactionId === factionId) ?? null
  );
}

function normalizeAngle(radians: number): number {
  let a = radians % TWO_PI;
  if (a < 0) a += TWO_PI;
  return a;
}

/**
 * Division under a heliocentric position (ecliptic XZ bearing from the Sun).
 * Near the Sun (tiny radius) defaults to Solward Arc.
 */
export function getDivisionAtPosition(
  position: THREE.Vector3,
): OrbitDivision {
  const radial = Math.hypot(position.x, position.z);
  if (radial < AU_UNITS * 0.05) {
    return ORBIT_DIVISIONS[0]!;
  }
  const raw = Math.atan2(position.z, position.x);
  const fromMinusPi = normalizeAngle(raw + Math.PI);
  const index = Math.min(
    ONLINE_DIVISION_COUNT - 1,
    Math.floor(fromMinusPi / SECTOR),
  );
  return ORBIT_DIVISIONS[index]!;
}

export function computeDivisionSpawn(
  factionId: string,
  target = new THREE.Vector3(),
): { position: THREE.Vector3; yaw: number; pitch: number } {
  const division = getHomeDivisionForFaction(factionId) ?? ORBIT_DIVISIONS[0]!;
  const radius = ONLINE_DIVISION_SPAWN_AU * AU_UNITS;
  target.set(
    Math.cos(division.centerAngle) * radius,
    AU_UNITS * 0.04,
    Math.sin(division.centerAngle) * radius,
  );
  const sun = new THREE.Vector3(0, 0, 0);
  const { yaw, pitch } = cameraAnglesFromPosition(target, sun);
  return { position: target.clone(), yaw, pitch };
}

export const onlineDivisionSpawnLook = {
  yaw: 0,
  pitch: 0,
  pending: false,
};

export function applyOnlineDivisionSpawn(factionId: string) {
  const spawn = computeDivisionSpawn(factionId);
  viewerPosition.copy(spawn.position);
  initializeFloatingOriginAt(spawn.position);
  updateCoordinateScaleMode(getSimulationDate());
  onlineDivisionSpawnLook.yaw = spawn.yaw;
  onlineDivisionSpawnLook.pitch = spawn.pitch;
  onlineDivisionSpawnLook.pending = true;
  return spawn;
}
