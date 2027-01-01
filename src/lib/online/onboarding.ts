/**
 * Orbit Online onboarding — client-only "seen the tutorial" flag. Deliberately
 * not server-persisted this pass (G1 ships the onboarding shell, not a
 * profile-field system): a fresh browser/device will show the tutorial once
 * more even for a returning player, which is an accepted tradeoff, not a bug.
 */
const TUTORIAL_SEEN_PREFIX = "orbit-online-tutorial-seen:";

export function hasTutorialSeen(userId: string | null | undefined): boolean {
  if (typeof window === "undefined" || !userId) return false;
  try {
    return window.localStorage.getItem(TUTORIAL_SEEN_PREFIX + userId) === "1";
  } catch {
    return false;
  }
}

export function markTutorialSeen(userId: string | null | undefined): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(TUTORIAL_SEEN_PREFIX + userId, "1");
  } catch {
    // Storage unavailable (private mode, quota) — non-fatal, just re-shows next time.
  }
}
