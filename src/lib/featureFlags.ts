/**
 * Launch flags. Leave unset (or anything other than 1 / true) to keep a
 * feature off. Turn a feature back on later by setting the matching env var.
 *
 * NEXT_PUBLIC_ENABLE_ACCOUNTS
 * NEXT_PUBLIC_ENABLE_MULTIPLAYER
 * NEXT_PUBLIC_ENABLE_ONLINE
 * NEXT_PUBLIC_ENABLE_APPROACH_GOVERNOR
 */

function flagOn(value: string | undefined): boolean {
  const normalized = value?.trim().toLowerCase();
  return normalized === "1" || normalized === "true";
}

/** Website login, signup, and account pages. */
export function accountsEnabled(): boolean {
  return flagOn(process.env.NEXT_PUBLIC_ENABLE_ACCOUNTS);
}

/** Shared rooms and ?multiplayer=1. */
export function multiplayerEnabled(): boolean {
  return flagOn(process.env.NEXT_PUBLIC_ENABLE_MULTIPLAYER);
}

/** Orbit Online and ?online=1. */
export function onlineEnabled(): boolean {
  return flagOn(process.env.NEXT_PUBLIC_ENABLE_ONLINE);
}

/**
 * Automatic proximity slow-down near planets / Earth entry.
 * Off unless NEXT_PUBLIC_ENABLE_APPROACH_GOVERNOR is 1 or true.
 */
export function approachGovernorEnabled(): boolean {
  return flagOn(process.env.NEXT_PUBLIC_ENABLE_APPROACH_GOVERNOR);
}
