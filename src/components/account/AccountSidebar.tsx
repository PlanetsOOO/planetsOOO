"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import {
  subscriptionTierLabel,
  useOptionalAuth,
} from "@/context/AuthContext";
import { useExplorer } from "@/context/ExplorerContext";
import { discoveryAutopilotState } from "@/lib/discoveryAutopilot";
import { useOnlineMode } from "@/hooks/useExplorerModeFlags";
import { onlineHudChrome } from "@/lib/online/hudChrome";
import { isExtensionPackaged } from "@/lib/screensaverConfig";
import { accountsEnabled, multiplayerEnabled, onlineEnabled } from "@/lib/featureFlags";
import { useMobileLandscape } from "@/hooks/useMobileLandscape";

/**
 * Left account rail — shown on the website explorer after a verified login.
 * Account settings, tier tracking, and quick links.
 */
export function AccountSidebar() {
  const auth = useOptionalAuth();
  const {
    menuOpen,
    setMenuOpen,
    navigationActive,
    discoveryAutopilotActive,
    scenicChromeVisible,
  } = useExplorer();
  const website = !isExtensionPackaged();
  const onlineMode = useOnlineMode();
  const mobileLandscape = useMobileLandscape();
  const mobileOnline = website && mobileLandscape;
  const menuAvailable = !website || !navigationActive || mobileOnline;
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const scenicTourActive =
    discoveryAutopilotActive || discoveryAutopilotState.active;
  const hideChrome = scenicTourActive && !scenicChromeVisible;

  useEffect(() => {
    if (!menuAvailable && open) setOpen(false);
  }, [menuAvailable, open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!accountsEnabled()) return null;
  if (!website || !auth?.ready || !auth.authenticated || !auth.user) {
    return null;
  }
  if (!menuAvailable) return null;

  const tier = subscriptionTierLabel(auth.subscription);
  const subscribed = auth.subscription?.active ?? false;
  const initial = auth.user.email.trim().charAt(0).toUpperCase() || "A";

  const stopMenuEvent = (event: SyntheticEvent) => {
    event.stopPropagation();
  };

  async function onLogout() {
    await auth!.logout();
    setOpen(false);
    window.location.href = "/";
  }

  return (
    <div
      ref={panelRef}
      data-account-sidebar
      className={`${
        onlineMode ? onlineHudChrome.menuLeft : "fixed top-24 left-5 z-50"
      } transition-opacity duration-700 ${
        hideChrome ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => {
          setOpen((v) => !v);
          if (menuOpen) setMenuOpen(false);
        }}
        className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-md border border-white/10 bg-black/50 text-xs font-medium text-zinc-200 backdrop-blur-md transition hover:border-white/20 hover:bg-black/70 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
        style={{ opacity: open ? 0.95 : 0.72 }}
        aria-label="Account menu"
        aria-expanded={open}
      >
        {initial}
      </button>

      {open ? (
        <div
          data-account-sidebar
          onPointerDown={stopMenuEvent}
          onMouseDown={stopMenuEvent}
          onClick={stopMenuEvent}
          onWheel={stopMenuEvent}
          className="absolute left-0 top-full mt-2 w-64 rounded-lg border border-white/8 bg-black/75 p-3 shadow-xl backdrop-blur-md max-h-[85vh] overflow-y-auto"
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-zinc-500">
            Account
          </p>
          <p className="mt-2 truncate text-sm text-zinc-200">{auth.user.email}</p>

          <div className="mt-3 rounded-md border border-white/8 bg-white/[0.03] px-3 py-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-500">
              Access tier
            </p>
            <p className="mt-1 text-sm text-zinc-100">{tier}</p>
            <p className="mt-1 text-[11px] leading-5 text-zinc-500">
              {subscribed
                ? auth.subscription?.source === "admin"
                  ? "Complimentary Gaming-level Online / multiplayer access."
                  : "Gaming subscription active."
                : "Free floor. Online demo available; Learning / Gaming / Enterprise unlocks come later."}
            </p>
          </div>

          <nav className="mt-3 space-y-1 border-t border-white/5 pt-3">
            <SidebarLink href="/account">Account settings</SidebarLink>
            {onlineEnabled() ? (
              <SidebarLink href="/online">Orbit Online</SidebarLink>
            ) : null}
            {subscribed && multiplayerEnabled() ? (
              <SidebarLink href="/?multiplayer=1">Multiplayer explorer</SidebarLink>
            ) : null}
            <SidebarLink href="/extension">Chrome extension</SidebarLink>
            <SidebarLink href="/privacy">Privacy</SidebarLink>
          </nav>

          <button
            type="button"
            onClick={() => void onLogout()}
            className="mt-3 w-full rounded-md border border-white/8 px-3 py-2 text-xs text-zinc-400 transition hover:border-white/15 hover:text-zinc-200"
          >
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}

function SidebarLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="block rounded-md px-2 py-1.5 text-xs text-zinc-400 transition hover:bg-white/[0.04] hover:text-zinc-200"
    >
      {children}
    </Link>
  );
}
