/**
 * Orbit Online game-layer trackables — authored fictional resource nodes,
 * NOT real catalog objects. This is the "game" half of the dual catalog
 * (see `data/minorBodies.ts` for the "truth" half): real Kepler mechanics
 * (Kepler's third law for period, the same solver as the truth catalog) but
 * invented elements and clearly fictional names — never presented as SBDB
 * or Horizons data.
 *
 * Each node's argument of periapsis is set so it starts near its namesake
 * faction's home wedge at the catalog epoch, then drifts across districts
 * as it orbits — that drift, sampled through the accelerated
 * `lib/online/orbitTime.ts` clock, is what makes district scarcity/motion
 * visible within a play session instead of over real years.
 */

import type { MinorBody, MinorBodyClass } from "@/data/minorBodies";

/** Same epoch as the truth catalog's most recent entries — 2026-07-27 TDB. */
export const GAME_EPOCH_JD = 2461248.5;

/** Kepler's third law (solar mass central body, AU/day): T = 365.256898 * a^1.5. */
export function periodDaysFromSemiMajorAxis(auSemiMajor: number): number {
  return 365.256898 * Math.pow(auSemiMajor, 1.5);
}

function gameNode(
  id: string,
  name: string,
  a: number,
  e: number,
  i: number,
  argPeriDeg: number,
  kind: MinorBody["kind"] = "asteroid",
  bodyClass?: MinorBodyClass,
): MinorBody {
  return {
    id,
    name,
    kind,
    origin: "game",
    bodyClass,
    elements: {
      a,
      e,
      i,
      node: 0,
      argPeri: argPeriDeg,
      meanAnomalyDeg: 0,
      epochJd: GAME_EPOCH_JD,
      periodDays: periodDaysFromSemiMajorAxis(a),
    },
  };
}

export const GAME_NODES: MinorBody[] = [
  // Solari Compact home wedge (~210° at epoch)
  gameNode("game-solari-convoy", "Solward Convoy", 1.6, 0.08, 2, 210),
  // Kuiper Veil home wedge (~270°) — slowest crossing (~4.7yr period)
  gameNode("game-kuiper-drift", "Kuiper Drift Node", 2.8, 0.12, 3, 270),
  // Helios Guard home wedge (~330°) — fastest crossing (~1.5yr period)
  gameNode("game-helios-relay", "Helios Relay", 1.3, 0.06, 1, 330),
  // Voidborn Clades home wedge (~30°)
  gameNode("game-voidborn-cache", "Voidborn Cache", 2.2, 0.15, 5, 30),
  // Terra Remnant home wedge (~90°)
  gameNode("game-terra-waystation", "Terra Remnant Waystation", 1.9, 0.1, 2, 90),
  // Ring Syndicate home wedge (~150°)
  gameNode("game-ring-drift", "Ring Syndicate Drift", 2.5, 0.1, 4, 150),
  // Misc artifacts — a distinct flavor from the convoy/cache nodes above,
  // offset from their nearest home wedge so a district can hold more than
  // one kind of contact.
  gameNode("game-artifact-relay", "Derelict Signal Relay", 1.75, 0.2, 6, 50, "artifact"),
  gameNode("game-artifact-anomaly", "Uncharted Anomaly", 2.35, 0.18, 7, 110, "artifact"),

  // Fog-of-war hazard rocks (Pass G2) — large (40-90 km, see
  // `hazardCollision.ts` for radii), invisible at range, real collision
  // shell, resource abundance revealed only via `encounterAbundance.ts`.
  gameNode("game-hazard-solari", "Solari Rockfall", 1.55, 0.09, 3, 185, "asteroid", "hazardRock"),
  gameNode("game-hazard-kuiper", "Kuiper Monolith", 2.45, 0.11, 4, 295, "asteroid", "hazardRock"),
  gameNode("game-hazard-helios", "Helios Bulwark", 1.4, 0.07, 2, 305, "asteroid", "hazardRock"),
  gameNode("game-hazard-voidborn", "Voidborn Husk", 2.1, 0.16, 6, 55, "asteroid", "hazardRock"),
  gameNode("game-hazard-terra", "Terra Sentinel", 1.85, 0.1, 3, 65, "asteroid", "hazardRock"),
  gameNode("game-hazard-ring", "Ring Breaker", 2.3, 0.09, 4, 175, "asteroid", "hazardRock"),

  // Fog-of-war field pockets (Pass G2) — one harvestable node per field;
  // the decorative member-cloud (`asteroidFields.ts`) only renders within
  // proximity of these same positions, replacing the old always-on clouds.
  gameNode("field-kuiper-debris", "Kuiper Debris Field", 2.6, 0.1, 3, 255, "asteroid", "fieldPocket"),
  gameNode("field-voidborn-scatter", "Voidborn Scatter Field", 2.0, 0.14, 6, 15, "asteroid", "fieldPocket"),
  gameNode("field-ring-belt", "Ring Syndicate Belt", 2.4, 0.08, 2, 165, "asteroid", "fieldPocket"),
];
