/**
 * Orbit Online asteroid-field decorative clouds — Pass G2 fog-of-war
 * rewrite. Fields are no longer always-on: each field is now ONE
 * interactive `fieldPocket` trackable (see the `field-*` ids in
 * `gameNodes.ts`) that flows through the normal proximity/scan/extract
 * pipeline like any other encounter. This module only supplies the extra
 * decorative member-cloud that fades in when the player is close to that
 * same trackable — it is never rendered at range, which is the whole fix.
 *
 * Perf cap: 3 fields × ≤25 members = ≤75 ambient points total.
 */

import * as THREE from "three";
import { mulberry32, randRange } from "@/lib/online/seededRandom";

export interface FieldVisual {
  /** Must match a "fieldPocket"-class id in `gameNodes.ts`. */
  trackableId: string;
  memberCount: number;
  /** Member scatter radius from the trackable's position, AU (flattened toward the ecliptic). */
  spreadAu: number;
  seed: number;
}

export const FIELD_VISUALS: FieldVisual[] = [
  { trackableId: "field-kuiper-debris", memberCount: 25, spreadAu: 0.35, seed: 20260727 },
  { trackableId: "field-voidborn-scatter", memberCount: 22, spreadAu: 0.3, seed: 20260728 },
  { trackableId: "field-ring-belt", memberCount: 25, spreadAu: 0.35, seed: 20260729 },
];

/** Deterministic per-field member offsets (AU, local to the trackable's live position). */
export function generateFieldMemberOffsets(field: FieldVisual): THREE.Vector3[] {
  const rng = mulberry32(field.seed);
  const offsets: THREE.Vector3[] = [];
  for (let m = 0; m < field.memberCount; m += 1) {
    const angle = randRange(rng, 0, Math.PI * 2);
    const radius = randRange(rng, 0, field.spreadAu);
    const lift = randRange(rng, -field.spreadAu * 0.15, field.spreadAu * 0.15);
    offsets.push(
      new THREE.Vector3(Math.cos(angle) * radius, lift, Math.sin(angle) * radius),
    );
  }
  return offsets;
}
