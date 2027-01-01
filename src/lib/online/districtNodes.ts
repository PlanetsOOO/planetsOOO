/**
 * Orbit Online district ↔ resource-node membership. `getDivisionAtPosition`
 * (divisions.ts) is the actual membership function — this module just
 * applies it to the trackable catalog for a lightweight SA hint and a
 * wealth stub.
 *
 * Scarcity hook (NOT implemented this pass): a division's "wealth" is
 * roughly its current node count plus its home faction's banked colony
 * stock. When wealth drops under some threshold for some duration, that's
 * the future trigger for request/trade/steal/wartime — no trigger, no
 * threshold, no timer exists yet. This module only exposes the numbers a
 * future check would read.
 */
import * as THREE from "three";
import { getDivisionAtPosition } from "@/lib/online/divisions";
import { onlineColonyStockState } from "@/lib/online/colonyStock";
import type { OrbitFactionId } from "@/lib/online/factions";
import { ONLINE_TRACKABLES } from "@/lib/online/trackables";

const _scratch = new THREE.Vector3();

/** How many tracked resource nodes (truth + game) currently sit in a division. */
export function countNodesInDivision(divisionId: string, date: Date): number {
  let count = 0;
  for (const trackable of ONLINE_TRACKABLES) {
    trackable.resolvePosition(date, _scratch);
    if (getDivisionAtPosition(_scratch).id === divisionId) count += 1;
  }
  return count;
}

export interface DistrictWealthStub {
  nodeCount: number;
  colonyStock: number;
}

export function getDistrictWealthStub(
  divisionId: string,
  homeFactionId: OrbitFactionId,
  date: Date,
): DistrictWealthStub {
  return {
    nodeCount: countNodesInDivision(divisionId, date),
    colonyStock: onlineColonyStockState[homeFactionId] ?? 0,
  };
}
