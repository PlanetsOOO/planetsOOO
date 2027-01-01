"use client";

import { useSyncExternalStore } from "react";
import {
  isExtensionPackaged,
  isMultiplayerMode,
  isOnlineMode,
  isScreensaverMode,
} from "@/lib/screensaverConfig";

function subscribeSearch(onStoreChange: () => void) {
  window.addEventListener("popstate", onStoreChange);
  return () => window.removeEventListener("popstate", onStoreChange);
}

/** SSR-safe URL / environment flags (server snapshot always false). */
export function useExtensionPackaged(): boolean {
  return useSyncExternalStore(
    subscribeSearch,
    isExtensionPackaged,
    () => false,
  );
}

export function useMultiplayerMode(): boolean {
  return useSyncExternalStore(subscribeSearch, isMultiplayerMode, () => false);
}

export function useOnlineMode(): boolean {
  return useSyncExternalStore(subscribeSearch, isOnlineMode, () => false);
}

export function useScreensaverModeFlag(): boolean {
  return useSyncExternalStore(subscribeSearch, isScreensaverMode, () => false);
}
