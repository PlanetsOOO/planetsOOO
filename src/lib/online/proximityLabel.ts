/**
 * Orbit Online proximity labels — for trackables that should stay hidden
 * until the craft is realistically close, unlike the permanent planet/Moon/
 * ISS labels. Pure distance → visibility/opacity, no scene state.
 */

export type ProximityBodyClass =
  | "rock"
  | "moon"
  | "depot"
  | "hazardRock"
  | "fieldPocket";

interface ProximityRangeKm {
  /** Label starts fading in at this range. */
  fadeInKm: number;
  /** Fully opaque at/inside this range. */
  fullKm: number;
  /**
   * Long-range sensor sweep (R scan) radius — well beyond the auto-label
   * range, so scanning is a genuine wide-area tool, not a redundant re-read
   * of what's already labeled. Depot doesn't need one: the player already
   * knows where their own spawn point is.
   */
  scanKm: number;
}

/**
 * Thresholds are physical-intuition + readability, not simulation data:
 * - rock: small NEA-scale bodies only read as "close" within tens of
 *   thousands of km, comparable to a close NEA flyby distance. Scan range
 *   is ~7.5× that — a real sensor sweep, not just an early label peek.
 * - moon: larger moons stay legible farther out, but still well inside a
 *   planet's sphere-of-influence feel — never AU-wide.
 * - depot: a built station, larger and easier to make out than a bare rock,
 *   but the player already knows where it is (their own spawn point), so it
 *   doesn't need to read from interplanetary range either.
 * - hazardRock: fog-of-war encounter — a large (40–90 km) asteroid, invisible
 *   at long range like a rock, but a bit more legible up close since it's
 *   physically bigger. Scan range wide, same "sensor sweep" idea.
 * - fieldPocket: an asteroid-field encounter collapsed to one harvestable
 *   node; its decorative member-cloud fades in over the same tight range
 *   the label does, so the "field" look only ever appears close up.
 */
const PROXIMITY_RANGE_KM: Record<ProximityBodyClass, ProximityRangeKm> = {
  rock: { fadeInKm: 40_000, fullKm: 12_000, scanKm: 300_000 },
  moon: { fadeInKm: 150_000, fullKm: 50_000, scanKm: 600_000 },
  depot: { fadeInKm: 200_000, fullKm: 80_000, scanKm: 200_000 },
  hazardRock: { fadeInKm: 60_000, fullKm: 20_000, scanKm: 350_000 },
  fieldPocket: { fadeInKm: 50_000, fullKm: 18_000, scanKm: 320_000 },
};

export interface ProximityLabelState {
  visible: boolean;
  /** 0–1 fade, for a smooth in/out rather than a hard pop. */
  opacity: number;
}

export function computeProximityLabel(
  distanceKm: number,
  bodyClass: ProximityBodyClass,
): ProximityLabelState {
  const { fadeInKm, fullKm } = PROXIMITY_RANGE_KM[bodyClass];
  if (distanceKm >= fadeInKm) return { visible: false, opacity: 0 };
  if (distanceKm <= fullKm) return { visible: true, opacity: 1 };
  const t = (fadeInKm - distanceKm) / (fadeInKm - fullKm);
  return { visible: true, opacity: Math.min(1, Math.max(0, t)) };
}

/** True once close enough that the label is at full legibility — also gates extraction. */
export function isWithinFullRange(
  distanceKm: number,
  bodyClass: ProximityBodyClass,
): boolean {
  return distanceKm <= PROXIMITY_RANGE_KM[bodyClass].fullKm;
}

/** True within the wide long-range scan sweep — independent of the label range. */
export function isWithinScanRange(
  distanceKm: number,
  bodyClass: ProximityBodyClass,
): boolean {
  return distanceKm <= PROXIMITY_RANGE_KM[bodyClass].scanKm;
}
