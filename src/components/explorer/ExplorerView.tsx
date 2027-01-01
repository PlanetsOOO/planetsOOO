"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ExplorerProvider, useExplorer } from "@/context/ExplorerContext";
import { useMobileLandscape } from "@/hooks/useMobileLandscape";
import { useScreensaverMode } from "@/hooks/useScreensaverMode";
import {
  useExtensionPackaged,
  useMultiplayerMode,
  useOnlineMode,
} from "@/hooks/useExplorerModeFlags";
import {
  isExtensionPackaged,
  isOnlineMode,
} from "@/lib/screensaverConfig";
import { MultiplayerProvider } from "@/context/MultiplayerContext";
import { OnlineProvider } from "@/context/OnlineContext";
import { AuthProvider } from "@/context/AuthContext";
import { MultiplayerHud } from "./MultiplayerHud";
import { OnlineHud } from "@/components/online/OnlineHud";
import { OnlineFlightBootstrap } from "@/components/online/OnlineFlightBootstrap";
import SolarSystemCanvas from "@/components/explorer/SolarSystemCanvas";
import { MobileFlightControls } from "./MobileFlightControls";
import { OptionsMenu } from "./OptionsMenu";
import { AccountSidebar } from "@/components/account/AccountSidebar";
import { PlanetPanel } from "./PlanetPanel";
import { SpeedHud } from "./SpeedHud";
import { FlightReticle } from "./FlightReticle";
import { ScenicChromeController } from "./ScenicChromeController";
import { ScreensaverBootstrap } from "./ScreensaverBootstrap";
import { ScreensaverBootOverlay } from "./ScreensaverBootOverlay";
import { ScreensaverBootGate } from "./ScreensaverErrorBoundary";
import { ExplorerLegalFooter, NavigationHint } from "./ExplorerBottomChrome";
import { GuideLog } from "./GuideLog";
import { UtcClock } from "./UtcClock";
import { EarthEntryVeil } from "./EarthEntryVeil";
import { XEmbedMobileControls } from "./XEmbedMobileControls";
import { XEmbedFullscreen } from "./XEmbedFullscreen";
import { XEmbedHint } from "./XEmbedHint";
import {
  isXCardCaptureMode,
  isXEmbedMode,
  isXEmbedSceneReady,
  subscribeXEmbedSceneReady,
  unfreezeXCardOpeningView,
} from "@/lib/xEmbed";
import { accountsEnabled } from "@/lib/featureFlags";

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

function GlobalShortcuts() {
  const {
    dismissInfo,
    setMenuOpen,
    exitAutopilot,
    navigationActive,
    showLabels,
    setShowLabels,
    showOrbits,
    setShowOrbits,
  } = useExplorer();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const websiteFlight =
        !isExtensionPackaged() && !isOnlineMode() && navigationActive;
      const canToggleOverlays = !isEditableTarget(e.target);

      if (
        e.key.toLowerCase() === "l" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        canToggleOverlays
      ) {
        e.preventDefault();
        setShowLabels(!showLabels);
        return;
      }

      if (
        e.key.toLowerCase() === "o" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        canToggleOverlays
      ) {
        if (websiteFlight) return;
        e.preventDefault();
        setShowOrbits(!showOrbits);
        return;
      }

      if (e.key === "Tab") {
        const menuPanel = document.querySelector("[data-explorer-menu]");
        if (menuPanel?.contains(document.activeElement)) return;
        e.preventDefault();
        exitAutopilot();
        return;
      }

      if (e.key !== "Escape") return;
      dismissInfo();
      setMenuOpen(false);
      exitAutopilot();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    dismissInfo,
    setMenuOpen,
    exitAutopilot,
    navigationActive,
    showLabels,
    setShowLabels,
    showOrbits,
    setShowOrbits,
  ]);

  return null;
}

function subscribeNoop() {
  return () => {};
}

function ExplorerShell() {
  const { navigationActive } = useExplorer();
  const mobileLandscape = useMobileLandscape();
  const screensaver = useScreensaverMode();
  const extensionPremium = useExtensionPackaged();
  const multiplayerEnabled = useMultiplayerMode();
  const onlineEnabled = useOnlineMode();
  const xEmbed = useSyncExternalStore(subscribeNoop, isXEmbedMode, () => false);
  const capture = useSyncExternalStore(subscribeNoop, isXCardCaptureMode, () => false);
  const [embedChromeReady, setEmbedChromeReady] = useState(false);
  const fullChrome = (!screensaver || extensionPremium) && !xEmbed && !capture;

  useEffect(() => {
    if (!xEmbed || capture) return;
    const reveal = () => {
      window.setTimeout(() => {
        unfreezeXCardOpeningView();
        setEmbedChromeReady(true);
      }, 500);
    };
    if (isXEmbedSceneReady()) {
      reveal();
      return;
    }
    return subscribeXEmbedSceneReady(reveal);
  }, [capture, xEmbed]);
  const showFlightHud = fullChrome && (!screensaver || navigationActive);
  const showFullHud = showFlightHud && !extensionPremium && !onlineEnabled;
  const showSideMenus =
    (showFullHud || onlineEnabled) && (!navigationActive || mobileLandscape);
  const showWebsiteExplorer = !screensaver && !extensionPremium && !onlineEnabled;
  const showExtensionFlightHud = extensionPremium && navigationActive;
  const showSpeedHud = onlineEnabled
    ? navigationActive
    : extensionPremium
      ? showExtensionFlightHud
      : showFlightHud || (xEmbed && navigationActive);
  const hideCursor =
    !xEmbed &&
    !mobileLandscape &&
    (screensaver || (navigationActive && !onlineEnabled) || (onlineEnabled && navigationActive));

  return (
    <main
      className={`relative h-screen w-full overflow-hidden bg-[#030508] ${
        hideCursor ? "cursor-none" : "cursor-default"
      }`}
    >
      <SolarSystemCanvas />
      <EarthEntryVeil />
      {xEmbed && embedChromeReady && !capture && <XEmbedMobileControls />}
      {xEmbed && embedChromeReady && !capture && <XEmbedHint />}
      {xEmbed && embedChromeReady && !capture && <XEmbedFullscreen />}
      {xEmbed && embedChromeReady && !capture && (
        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className="absolute bottom-3 right-3 z-50 rounded-full border border-white/15 bg-black/40 px-2.5 py-1 text-[10px] text-zinc-300"
        >
          Open full explorer
        </a>
      )}
      {(showFullHud || onlineEnabled) && <MobileFlightControls />}
      {(showFullHud || showExtensionFlightHud || onlineEnabled) && <FlightReticle />}
      {showFullHud && <UtcClock />}
      {showSpeedHud && !capture && !(xEmbed && !embedChromeReady) && <SpeedHud />}
      {showSideMenus && <OptionsMenu />}
      {showSideMenus && accountsEnabled() ? <AccountSidebar /> : null}
      {showFullHud && <PlanetPanel />}
      {!screensaver && !onlineEnabled && <GuideLog />}
      {showWebsiteExplorer && showFullHud && <NavigationHint />}
      {showWebsiteExplorer && showFullHud && <ExplorerLegalFooter />}
      {onlineEnabled ? <OnlineHud /> : null}
      {multiplayerEnabled && !onlineEnabled ? <MultiplayerHud /> : null}
    </main>
  );
}

function ExplorerChrome() {
  const screensaver = useScreensaverMode();
  const extensionPremium = useExtensionPackaged();
  const onlineEnabled = useOnlineMode();
  const fullChrome = !screensaver || extensionPremium;
  const { navigationActive } = useExplorer();
  const showFlightHud = fullChrome && (!screensaver || navigationActive);
  const showFullHud = showFlightHud && !extensionPremium && !onlineEnabled;

  return (
    <>
      <ScreensaverBootstrap />
      {onlineEnabled ? <OnlineFlightBootstrap /> : null}
      {(showFullHud || onlineEnabled) && <GlobalShortcuts />}
      {fullChrome && !onlineEnabled && <ScenicChromeController />}
      <ExplorerShell />
      <ScreensaverBootOverlay />
    </>
  );
}

export function ExplorerView() {
  const multiplayerEnabled = useMultiplayerMode();
  const onlineEnabled = useOnlineMode();
  const syncEnabled = multiplayerEnabled || onlineEnabled;

  return (
    <ScreensaverBootGate>
      <AuthProvider>
        <ExplorerProvider>
          <OnlineProvider enabled={onlineEnabled}>
            <MultiplayerProvider enabled={syncEnabled}>
              <ExplorerChrome />
            </MultiplayerProvider>
          </OnlineProvider>
        </ExplorerProvider>
      </AuthProvider>
    </ScreensaverBootGate>
  );
}
