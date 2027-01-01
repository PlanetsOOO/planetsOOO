/**
 * Orbit Online colony stock — crude per-faction counter credited by cargo
 * deposits at a faction's depot (Pass C4). Local/session-only for now;
 * multiplayer sync and a real economy are future work.
 *
 * Wartime hook: this per-faction total is the same pool a future resource
 * contest fights over — no ownership/contest logic exists yet, and any
 * faction's depot can be deposited at during peacetime.
 */
import { ORBIT_FACTIONS, type OrbitFactionId } from "@/lib/online/factions";

export const onlineColonyStockState: Record<OrbitFactionId, number> =
  Object.fromEntries(ORBIT_FACTIONS.map((f) => [f.id, 0])) as Record<
    OrbitFactionId,
    number
  >;

export function resetOnlineColonyStockState(): void {
  for (const faction of ORBIT_FACTIONS) {
    onlineColonyStockState[faction.id] = 0;
  }
}

export function creditColonyStock(
  factionId: OrbitFactionId,
  amount: number,
): void {
  if (amount <= 0) return;
  onlineColonyStockState[factionId] += amount;
}
