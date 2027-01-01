/**
 * Approach speed ↔ detail buffer.
 *
 * True-scale bodies stay tiny until you are close; warp crosses that window
 * in a blink, so 4k/8k maps never land. This governor:
 *  - Prefetches the next texture tier from *time-to-shell*, not distance
 *  - Caps only the *closing* speed (tangential fly-bys stay free)
 *  - Scales the cap with body radius so giants still feel big, small worlds crawl
 *  - Drops warp automatically so the disc can resolve
 *
 * Earth atmosphere entry is *not* governed here — see `earthFlightRegime.ts`
 * (`applyEarthAtmosphereEntry`). Early total/closing clamps near Earth caused
 * orbit capture (radial bled off, tangential left).
 *
 * Scenic tours already ease into the orbit shell — this is for manual flight.
 */

import * as THREE from "three";
import { MOON } from "@/data/moon";
import type { NavTargetId } from "@/data/navigationTargets";
import { isMoonTarget } from "@/data/navigationTargets";
import { PLANETS, type PlanetId } from "@/data/planets";
import {
  getPlanetApproachTierUrlByIndex,
} from "@/data/planetApproachTextures";
import {
  APPROACH_LAYER_EDGES,
  APPROACH_LAYER_TIER,
  APPROACH_OUTER_RADIUS_RATIO,
  resolveApproachLayer,
  type ApproachTierIndex,
} from "@/lib/approachLayers";
import { isApproachTextureSettled } from "@/lib/approachTextureLoader";
import {
  earthFlightRegimeState,
  earthRegimeBlocksWarp,
  tickEarthFlightRegime,
} from "@/lib/earth/earthFlightRegime";
import { distanceToBodyCenter } from "@/lib/bodyOrbit";
import { resolveNavTargetHeliocentric } from "@/lib/navTargetBody";
import { getSimulationDate } from "@/lib/simulationTime";
import { viewerPosition } from "@/lib/viewerState";
import { approachGovernorEnabled } from "@/lib/featureFlags";

/** Seconds a closing craft should spend in each approach band (texture ready). */
const MIN_LAYER_DWELL_SEC = 1.15;
/** Extra dwell while the next map is still decoding / uploading. */
const LOADING_LAYER_DWELL_SEC = 2.4;
/** Start 4k when time-to-orbit-shell drops below this. */
const PREFETCH_4K_TTI_SEC = 6;
/** Start 8k when time-to-orbit-shell drops below this. */
const PREFETCH_8K_TTI_SEC = 3.2;
/** Drop warp this many seconds before the 20×R shell. */
const WARP_DROP_TTI_SEC = 2.2;
/** Closing component below this is treated as a fly-by, not an approach. */
const MIN_CLOSING = 0.08;
/** How fast excess inward speed bleeds off when leaving warp (1/s). */
const WARP_DROP_RATE = 5.5;

const GOVERNED: Array<{ id: NavTargetId; radius: number }> = [
  ...PLANETS.map((p) => ({
    id: p.id as NavTargetId,
    radius: p.radius,
  })),
  { id: "moon", radius: MOON.radius },
];

export interface ApproachGovernorState {
  bodyId: NavTargetId | null;
  distance: number;
  radius: number;
  closingSpeed: number;
  /** Seconds to the 20×R shell; 0 inside it; Infinity if not closing. */
  ttiShell: number;
  inShell: boolean;
  /** Highest texture tier this body should be buffering (0=2k, 1=4k, 2=8k). */
  prefetchTier: ApproachTierIndex;
  /** Max inward speed (scene units/s). Infinity = no cap. */
  maxClosingSpeed: number;
  /** True when warp would skip the detail window. */
  dropWarp: boolean;
  nx: number;
  ny: number;
  nz: number;
}

export const approachGovernorState: ApproachGovernorState = {
  bodyId: null,
  distance: 0,
  radius: 1,
  closingSpeed: 0,
  ttiShell: Infinity,
  inShell: false,
  prefetchTier: 0,
  maxClosingSpeed: Infinity,
  dropWarp: false,
  nx: 0,
  ny: 1,
  nz: 0,
};

const _body = new THREE.Vector3();
const _n = new THREE.Vector3();

export function resetApproachGovernor(): void {
  resetGovernor();
}

function resetGovernor(): void {
  approachGovernorState.bodyId = null;
  approachGovernorState.distance = 0;
  approachGovernorState.radius = 1;
  approachGovernorState.closingSpeed = 0;
  approachGovernorState.ttiShell = Infinity;
  approachGovernorState.inShell = false;
  approachGovernorState.prefetchTier = 0;
  approachGovernorState.maxClosingSpeed = Infinity;
  approachGovernorState.dropWarp = false;
  approachGovernorState.nx = 0;
  approachGovernorState.ny = 1;
  approachGovernorState.nz = 0;
}

function prefetchTierFromTti(
  ttiShell: number,
  inShell: boolean,
): ApproachTierIndex {
  if (inShell || ttiShell <= PREFETCH_8K_TTI_SEC) return 2;
  if (ttiShell <= PREFETCH_4K_TTI_SEC) return 1;
  return 0;
}

function dwellForLayer(bodyId: NavTargetId, layer: number): number {
  const tier = APPROACH_LAYER_TIER[layer] ?? 0;
  if (tier <= 0 || isMoonTarget(bodyId) || bodyId === "sun") {
    return MIN_LAYER_DWELL_SEC;
  }
  const url = getPlanetApproachTierUrlByIndex(bodyId as PlanetId, tier);
  if (!url || isApproachTextureSettled(url)) return MIN_LAYER_DWELL_SEC;
  return LOADING_LAYER_DWELL_SEC;
}

function maxClosingInShell(
  bodyId: NavTargetId,
  radius: number,
  distanceRatio: number,
): number {
  const layer = resolveApproachLayer(distanceRatio);
  const outer = APPROACH_LAYER_EDGES[layer] ?? APPROACH_OUTER_RADIUS_RATIO;
  const inner = APPROACH_LAYER_EDGES[layer + 1] ?? 1;
  const span = Math.max(0.35, (outer - inner) * radius);
  return span / dwellForLayer(bodyId, layer);
}

interface NearestHit {
  id: NavTargetId;
  radius: number;
  distance: number;
  nx: number;
  ny: number;
  nz: number;
  closing: number;
}

function findNearestClosing(
  velocity: THREE.Vector3,
  date = getSimulationDate(),
): NearestHit | null {
  let best: NearestHit | null = null;
  let bestClearance = Infinity;

  for (const body of GOVERNED) {
    const pos = resolveNavTargetHeliocentric(body.id, _body, date);
    if (!pos) continue;
    const distance = distanceToBodyCenter(viewerPosition, pos);
    const clearance = distance - body.radius;
    _n.copy(viewerPosition).sub(pos);
    const len = _n.length() || 1;
    const nx = _n.x / len;
    const ny = _n.y / len;
    const nz = _n.z / len;
    const closing = -(velocity.x * nx + velocity.y * ny + velocity.z * nz);
    if (closing < MIN_CLOSING) continue;
    if (clearance < bestClearance) {
      bestClearance = clearance;
      best = {
        id: body.id,
        radius: body.radius,
        distance,
        nx,
        ny,
        nz,
        closing,
      };
    }
  }
  return best;
}

/**
 * Call once per flight tick before deciding warp.
 */
export function tickApproachGovernor(velocity: THREE.Vector3): ApproachGovernorState {
  const hit = findNearestClosing(velocity);
  if (!hit) {
    resetGovernor();
    return approachGovernorState;
  }

  const shellDist = hit.radius * APPROACH_OUTER_RADIUS_RATIO;
  const inShell = hit.distance <= shellDist;
  const toShell = Math.max(0, hit.distance - shellDist);
  const ttiShell = inShell ? 0 : toShell / hit.closing;
  const distanceRatio = hit.distance / Math.max(hit.radius, 1e-6);

  let maxClosing = Infinity;

  if (hit.id === "earth") {
    // Refresh regime with velocity so TTI-to-atmosphere is accurate.
    tickEarthFlightRegime(velocity);
    // Earth radial brake lives in applyEarthAtmosphereEntry only.
    // Keep a brief warp drop before the 20×R texture shell so 4k/8k can land.
    if (
      !earthFlightRegimeState.braking &&
      earthFlightRegimeState.regime === "space" &&
      !inShell &&
      ttiShell <= WARP_DROP_TTI_SEC
    ) {
      maxClosing = Math.max(toShell / WARP_DROP_TTI_SEC, shellDist / 8);
    }
  } else if (inShell) {
    maxClosing = maxClosingInShell(hit.id, hit.radius, distanceRatio);
  } else if (ttiShell <= WARP_DROP_TTI_SEC) {
    maxClosing = Math.max(toShell / WARP_DROP_TTI_SEC, shellDist / 8);
  }

  approachGovernorState.bodyId = hit.id;
  approachGovernorState.distance = hit.distance;
  approachGovernorState.radius = hit.radius;
  approachGovernorState.closingSpeed = hit.closing;
  approachGovernorState.ttiShell = ttiShell;
  approachGovernorState.inShell = inShell;
  approachGovernorState.prefetchTier = prefetchTierFromTti(ttiShell, inShell);
  approachGovernorState.maxClosingSpeed = maxClosing;
  const regimeDrop =
    hit.id === "earth" &&
    earthRegimeBlocksWarp(earthFlightRegimeState.regime);
  approachGovernorState.dropWarp =
    regimeDrop ||
    (Number.isFinite(maxClosing) && hit.closing > maxClosing * 1.15);
  approachGovernorState.nx = hit.nx;
  approachGovernorState.ny = hit.ny;
  approachGovernorState.nz = hit.nz;

  return approachGovernorState;
}

/**
 * Bleed off excess inward speed. Tangential / receding motion is untouched.
 * Returns true when warp should stay disengaged this frame.
 */
export function applyApproachSpeedGovernor(
  velocity: THREE.Vector3,
  dt: number,
): boolean {
  const state = tickApproachGovernor(velocity);
  if (!approachGovernorEnabled()) return false;
  if (!state.bodyId || !Number.isFinite(state.maxClosingSpeed)) {
    return false;
  }

  const inward = state.closingSpeed;
  const cap = state.maxClosingSpeed;
  if (inward <= cap) return state.dropWarp;

  const nextInward = Math.max(cap, inward * Math.exp(-WARP_DROP_RATE * dt));
  const excess = inward - nextInward;
  velocity.x += state.nx * excess;
  velocity.y += state.ny * excess;
  velocity.z += state.nz * excess;

  state.closingSpeed = nextInward;
  return true;
}

export function shouldPrefetchApproachTier(
  bodyId: NavTargetId,
  tierIndex: number,
): boolean {
  if (approachGovernorState.bodyId !== bodyId) return false;
  return approachGovernorState.prefetchTier >= tierIndex;
}
