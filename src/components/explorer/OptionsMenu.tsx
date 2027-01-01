"use client";

import { useEffect, useRef, type SyntheticEvent } from "react";
import { useExplorer } from "@/context/ExplorerContext";
import { useOptionalAuth } from "@/context/AuthContext";
import { discoveryAutopilotState } from "@/lib/discoveryAutopilot";
import {
  hasGamingAccess,
  hasLearningAccess,
  resolveProductTier,
} from "@/lib/entitlements/tiers";
import { useOnlineMode } from "@/hooks/useExplorerModeFlags";
import { accountsEnabled, onlineEnabled } from "@/lib/featureFlags";
import { onlineHudChrome } from "@/lib/online/hudChrome";
import { isExtensionPackaged } from "@/lib/screensaverConfig";
import { useMobileLandscape } from "@/hooks/useMobileLandscape";
import { PlanetSearch } from "./PlanetSearch";
import { RoutePathPlanner } from "./RoutePathPlanner";

export function OptionsMenu() {
  const auth = useOptionalAuth();
  const onlineMode = useOnlineMode();
  const {
    menuOpen,
    setMenuOpen,
    navigationActive,
    showOrbits,
    setShowOrbits,
    showLabels,
    setShowLabels,
    showConstellations,
    setShowConstellations,
    paused,
    setPaused,
    speed,
    setSpeed,
    travelSpeed,
    setTravelSpeed,
    speedUnit,
    setSpeedUnit,
    discoveryAutopilotActive,
    setDiscoveryAutopilotActive,
    scenicChromeVisible,
    routeActive,
    aiEnhanced,
    setAiEnhanced,
    cancelRoute,
  } = useExplorer();
  const panelRef = useRef<HTMLDivElement>(null);
  const website = !isExtensionPackaged();
  const accountsOn = accountsEnabled();
  const onlineOn = onlineEnabled();
  const mobileLandscape = useMobileLandscape();
  const mobileOnline = website && mobileLandscape;
  // Website desktop: menu only in browse mode (and Online lobby). Mobile + extension: always.
  const menuAvailable = !website || !navigationActive || mobileOnline;

  // Wait for auth before unlocking Learning+ on web (SSR + first paint = Free).
  const subscription =
    website && accountsOn && auth?.ready ? (auth.subscription ?? null) : null;
  // Extension keeps planner/Guide. Website: Learning+ when accounts are on;
  // public planner/Guide while accounts stay off.
  const learningUnlocked =
    !website || !accountsOn || hasLearningAccess(subscription);
  const gamingUnlocked = !website || hasGamingAccess(subscription);
  const productTier = website
    ? resolveProductTier(subscription)
    : "learning";

  useEffect(() => {
    if (!menuAvailable && menuOpen) setMenuOpen(false);
  }, [menuAvailable, menuOpen, setMenuOpen]);

  useEffect(() => {
    if (learningUnlocked) return;
    if (aiEnhanced) setAiEnhanced(false);
    if (routeActive) cancelRoute();
  }, [
    learningUnlocked,
    aiEnhanced,
    routeActive,
    setAiEnhanced,
    cancelRoute,
  ]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        panelRef.current &&
        !panelRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [menuOpen, setMenuOpen]);

  const scenicTourActive =
    discoveryAutopilotActive || discoveryAutopilotState.active;
  const hideChrome = scenicTourActive && !scenicChromeVisible;

  if (!menuAvailable) return null;

  const stopMenuEvent = (event: SyntheticEvent) => {
    event.stopPropagation();
  };

  return (
    <div
      ref={panelRef}
      data-explorer-menu
      className={`${
        onlineMode ? onlineHudChrome.menuRight : "fixed top-5 right-5 z-50"
      } transition-opacity duration-700 ${
        hideChrome ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => setMenuOpen(!menuOpen)}
        className="pointer-events-auto flex flex-col gap-1.5 p-2 rounded-md transition-opacity hover:opacity-70 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
        style={{ opacity: menuOpen ? 0.55 : 0.28 }}
        aria-label="Options"
        aria-expanded={menuOpen}
      >
        <span className="block h-px w-5 bg-zinc-300" />
        <span className="block h-px w-5 bg-zinc-300" />
        <span className="block h-px w-5 bg-zinc-300" />
      </button>

      {menuOpen && (
        <div
          data-explorer-menu
          onPointerDown={stopMenuEvent}
          onMouseDown={stopMenuEvent}
          onClick={stopMenuEvent}
          onWheel={stopMenuEvent}
          onKeyDown={stopMenuEvent}
          onKeyUp={stopMenuEvent}
          className="absolute right-0 top-full mt-2 w-56 rounded-lg border border-white/8 bg-black/70 backdrop-blur-md p-3 shadow-xl max-h-[85vh] overflow-y-auto"
        >
          {onlineMode ? (
            <>
              <p className="mb-2 font-mono text-[9px] uppercase tracking-[0.22em] text-cyan-200/50">
                Orbit Online
              </p>
              <PlanetSearch />
              <Toggle
                label="Orbits & districts"
                shortcut="O"
                checked={showOrbits}
                onChange={setShowOrbits}
              />
              <Toggle
                label="Labels"
                shortcut="L"
                checked={showLabels}
                onChange={setShowLabels}
              />
            </>
          ) : (
            <>
              {website && accountsOn ? (
                <p className="mb-2 font-mono text-[9px] uppercase tracking-[0.22em] text-zinc-600">
                  {productTier === "free"
                    ? "Free"
                    : productTier === "learning"
                      ? "Learning"
                      : productTier === "enterprise"
                        ? "Enterprise"
                        : "Gaming"}
                </p>
              ) : null}
              <PlanetSearch />
              {learningUnlocked ? (
                <>
                  <RoutePathPlanner />
                  <Toggle
                    label="Scenic tour"
                    checked={discoveryAutopilotActive}
                    onChange={setDiscoveryAutopilotActive}
                    disabled={routeActive}
                  />
                  <Toggle
                    label="Guide"
                    checked={aiEnhanced}
                    onChange={setAiEnhanced}
                  />
                </>
              ) : (
                <>
                  <Toggle
                    label="Scenic tour"
                    checked={discoveryAutopilotActive}
                    onChange={setDiscoveryAutopilotActive}
                    disabled={routeActive}
                  />
                  <p className="mt-2 rounded-md border border-white/6 bg-white/[0.02] px-2.5 py-2 text-[10px] leading-4 text-zinc-500">
                    Tour planner and Guide unlock with Learning.
                    {auth?.authenticated ? (
                      <>
                        {" "}
                        <a
                          href="/account"
                          className="text-zinc-400 underline-offset-2 hover:text-zinc-300 hover:underline"
                        >
                          Account
                        </a>
                      </>
                    ) : (
                      <>
                        {" "}
                        <a
                          href="/login"
                          className="text-zinc-400 underline-offset-2 hover:text-zinc-300 hover:underline"
                        >
                          Log in
                        </a>
                      </>
                    )}
                  </p>
                </>
              )}
              <Toggle
                label="Orbit paths"
                shortcut="O"
                checked={showOrbits}
                onChange={setShowOrbits}
              />
              <Toggle
                label="Labels"
                shortcut="L"
                checked={showLabels}
                onChange={setShowLabels}
              />
              <Toggle
                label="Constellations"
                checked={showConstellations}
                onChange={setShowConstellations}
              />
              <Toggle
                label="Pause motion"
                checked={paused}
                onChange={setPaused}
              />
              {website && onlineOn && accountsOn && gamingUnlocked ? (
                <a
                  href="/online"
                  className="mt-3 block rounded-md border border-cyan-300/15 bg-cyan-500/5 px-3 py-2 text-center text-[11px] text-cyan-100/80 transition-colors hover:border-cyan-300/25 hover:bg-cyan-500/10"
                >
                  Orbit Online
                </a>
              ) : null}
              {!website && (
                <>
                  <label className="mt-3 flex flex-col gap-1.5 text-[10px] text-zinc-500 uppercase tracking-wider">
                    Travel speed
                    <input
                      type="range"
                      min={1}
                      max={5000}
                      step={1}
                      value={travelSpeed}
                      onChange={(e) =>
                        setTravelSpeed(parseInt(e.target.value, 10))
                      }
                      className="h-0.5 w-full accent-sky-500"
                    />
                    <span className="font-mono normal-case text-zinc-400">
                      {travelSpeed}× cruise
                    </span>
                  </label>
                  <div className="mt-1 flex gap-1">
                    <button
                      type="button"
                      onClick={() => setSpeedUnit("kph")}
                      className={`flex-1 rounded py-1 text-[10px] uppercase tracking-wider transition-colors ${
                        speedUnit === "kph"
                          ? "bg-white/10 text-zinc-200"
                          : "text-zinc-600 hover:text-zinc-400"
                      }`}
                    >
                      km/h
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpeedUnit("mph")}
                      className={`flex-1 rounded py-1 text-[10px] uppercase tracking-wider transition-colors ${
                        speedUnit === "mph"
                          ? "bg-white/10 text-zinc-200"
                          : "text-zinc-600 hover:text-zinc-400"
                      }`}
                    >
                      mph
                    </button>
                  </div>
                  <label className="mt-3 flex flex-col gap-1.5 text-[10px] text-zinc-500 uppercase tracking-wider">
                    Orbit time scale
                    <input
                      type="range"
                      min={0.1}
                      max={4}
                      step={0.1}
                      value={speed}
                      onChange={(e) => setSpeed(parseFloat(e.target.value))}
                      className="h-0.5 w-full accent-zinc-400"
                    />
                    <span className="font-mono normal-case text-zinc-400">
                      {speed.toFixed(1)}×
                    </span>
                  </label>
                </>
              )}
              {website && accountsOn && !auth?.authenticated && (
                <a
                  href="/login"
                  className="mt-4 block rounded-md border border-white/8 bg-white/[0.03] px-3 py-2 text-center text-xs text-zinc-300 transition-colors hover:border-white/15 hover:bg-white/[0.06] hover:text-zinc-100"
                >
                  Log in
                </a>
              )}
              <p className="mt-4 border-t border-white/5 pt-3 text-center text-[10px] leading-5 text-zinc-600">
                © {new Date().getFullYear()} planets.ooo. All rights reserved.
                <span className="mx-1.5 text-zinc-700">·</span>
                <a
                  href="/privacy"
                  className="text-zinc-600 transition-colors hover:text-zinc-500"
                >
                  Privacy
                </a>
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function KeyHint({ shortcut }: { shortcut: string }) {
  return (
    <kbd className="inline-flex h-4 min-w-4 items-center justify-center rounded border border-zinc-600/50 px-1 font-mono text-[9px] font-normal normal-case tracking-normal text-zinc-500/80">
      {shortcut}
    </kbd>
  );
}

function Toggle({
  label,
  shortcut,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  shortcut?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label
      className={`flex items-center justify-between gap-2 py-1.5 text-xs cursor-pointer ${
        disabled
          ? "cursor-not-allowed text-zinc-600"
          : "text-zinc-400 hover:text-zinc-300"
      }`}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate">{label}</span>
        {shortcut ? <KeyHint shortcut={shortcut} /> : null}
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="accent-zinc-400 disabled:opacity-40"
      />
    </label>
  );
}
