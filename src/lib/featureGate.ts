import { NextResponse } from "next/server";
import { notFound } from "next/navigation";
import {
  accountsEnabled,
  multiplayerEnabled,
  onlineEnabled,
} from "@/lib/featureFlags";

function notFoundJson(): NextResponse {
  return NextResponse.json({ error: "Not found" }, { status: 404 });
}

export function hideUnlessAccountsEnabled(): void {
  if (!accountsEnabled()) notFound();
}

export function hideUnlessMultiplayerEnabled(): void {
  if (!multiplayerEnabled()) notFound();
}

export function hideUnlessOnlineEnabled(): void {
  if (!onlineEnabled()) notFound();
}

export function accountsApiGuard(): NextResponse | null {
  return accountsEnabled() ? null : notFoundJson();
}

export function multiplayerApiGuard(): NextResponse | null {
  return multiplayerEnabled() ? null : notFoundJson();
}

export function onlineApiGuard(): NextResponse | null {
  return onlineEnabled() ? null : notFoundJson();
}
