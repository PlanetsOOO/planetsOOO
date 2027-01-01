/**
 * Orbit Online craft cargo — simple capacity stub for the peacetime
 * extract → deposit loop (Pass C4). Local/session-only: no persistence, no
 * per-material breakdown yet (that's future work once an economy exists).
 */
export const ONLINE_CARGO_CAPACITY = 500;

export const onlineCargoState = {
  used: 0,
  capacity: ONLINE_CARGO_CAPACITY,
};

export function resetOnlineCargoState(): void {
  onlineCargoState.used = 0;
}

/** Add cargo, capped at capacity. Returns the amount actually added. */
export function addOnlineCargo(amount: number): number {
  const next = Math.min(onlineCargoState.capacity, onlineCargoState.used + amount);
  const added = next - onlineCargoState.used;
  onlineCargoState.used = next;
  return added;
}

/** Empty the hold (deposit), returning how much was carried. */
export function drainOnlineCargo(): number {
  const amount = onlineCargoState.used;
  onlineCargoState.used = 0;
  return amount;
}
