/**
 * Orbit Online sector wartime state — hardcoded peacetime until conflict
 * systems ship. Route peacetime-gated actions (extraction) through
 * `isPeacetime()` so there is a single flip point when wartime lands.
 */
export const ONLINE_SECTOR_STATUS = "Peacetime" as const;

export function isPeacetime(): boolean {
  return true;
}
