"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useOnline } from "@/context/OnlineContext";
import { useMultiplayer } from "@/context/MultiplayerContext";
import { useExplorer } from "@/context/ExplorerContext";
import {
  getDivisionAtPosition,
  type OrbitDivision,
} from "@/lib/online/divisions";
import { formatUtcDate, formatUtcTime } from "@/lib/formatUtc";
import { onlineCargoState } from "@/lib/online/cargo";
import { onlineColonyStockState } from "@/lib/online/colonyStock";
import { countNodesInDivision } from "@/lib/online/districtNodes";
import { isOrbitFactionId } from "@/lib/online/factions";
import { onlineHudChrome } from "@/lib/online/hudChrome";
import { hasTutorialSeen } from "@/lib/online/onboarding";
import { getOnlineOrbitDate } from "@/lib/online/orbitTime";
import { ONLINE_SECTOR_STATUS } from "@/lib/online/sectorStatus";
import { getSimulationDate } from "@/lib/simulationTime";
import { viewerPosition } from "@/lib/viewerState";
import { OnlineCollisionLamp } from "./OnlineCollisionLamp";
import { OnlineExtraction } from "./OnlineExtraction";
import { OnlineOnboarding } from "./OnlineOnboarding";
import { OnlineScanReadout } from "./OnlineScanReadout";

/**
 * Orbit Online spacecraft HUD — cockpit chrome distinct from Basic explorer.
 */
export function OnlineHud() {
  const { enabled, access } = useOnline();
  const { room, createRoom, leaveRoom } = useMultiplayer();
  const { navigationActive } = useExplorer();
  const [pointerLocked, setPointerLocked] = useState(false);
  const [systemsOpen, setSystemsOpen] = useState(false);
  const [division, setDivision] = useState<OrbitDivision | null>(null);
  const [clockStamp, setClockStamp] = useState(() => {
    const now = getSimulationDate();
    return {
      date: formatUtcDate(now),
      time: formatUtcTime(now),
    };
  });
  const [cargo, setCargo] = useState({
    used: onlineCargoState.used,
    capacity: onlineCargoState.capacity,
  });
  const [colonyStock, setColonyStock] = useState(0);
  const [districtNodeCount, setDistrictNodeCount] = useState(0);
  const [onboardingDone, setOnboardingDone] = useState(false);

  useEffect(() => {
    const sync = () => {
      setPointerLocked(Boolean(document.pointerLockElement));
    };
    sync();
    document.addEventListener("pointerlockchange", sync);
    return () => document.removeEventListener("pointerlockchange", sync);
  }, []);

  useEffect(() => {
    if (!enabled || !access?.online || access.needsFaction) {
      setDivision(null);
      return;
    }
    const tick = () => {
      const now = getSimulationDate();
      setClockStamp({
        date: formatUtcDate(now),
        time: formatUtcTime(now),
      });
      const currentDivision = getDivisionAtPosition(viewerPosition);
      setDivision(currentDivision);
      setDistrictNodeCount(
        countNodesInDivision(currentDivision.id, getOnlineOrbitDate()),
      );
      setCargo({
        used: onlineCargoState.used,
        capacity: onlineCargoState.capacity,
      });
      setColonyStock(
        access.factionId && isOrbitFactionId(access.factionId)
          ? onlineColonyStockState[access.factionId]
          : 0,
      );
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [access?.factionId, access?.needsFaction, access?.online, enabled]);

  if (!enabled) return null;

  if (!access?.online) {
    return (
      <div className="fixed bottom-5 left-5 z-40 max-w-sm rounded-xl border border-amber-300/20 bg-black/75 p-4 backdrop-blur-md">
        <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-amber-200/80">
          Orbit Online
        </p>
        <p className="mt-2 text-xs leading-5 text-zinc-400">
          {access?.reason ?? "Sign in to enter the Online demo."}
        </p>
        <Link
          href="/login?next=/online"
          className="mt-3 inline-block text-xs text-sky-200 hover:text-sky-100"
        >
          Sign in
        </Link>
      </div>
    );
  }

  const needsOnboarding =
    !onboardingDone &&
    (access.needsFaction || !hasTutorialSeen(access.userId));

  if (needsOnboarding) {
    return (
      <OnlineOnboarding
        startStage={access.needsFaction ? "intro" : "tutorial"}
        onComplete={() => setOnboardingDone(true)}
      />
    );
  }

  // Sector wartime state — peacetime until conflict systems ship.
  const sectorStatusLabel = ONLINE_SECTOR_STATUS;
  const inFlight = pointerLocked || navigationActive;
  const divisionLabel = division?.name ?? "—";

  return (
    <div className="pointer-events-none fixed inset-0 z-40">
      {/* Cockpit vignette + corner braces */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 42%, rgba(0,8,16,0.55) 100%)",
        }}
        aria-hidden
      />
      <div className={onlineHudChrome.frame} aria-hidden />
      <div
        className={`${onlineHudChrome.braceTL} ${onlineHudChrome.braceSize}`}
        aria-hidden
      />
      <div
        className={`${onlineHudChrome.braceTR} ${onlineHudChrome.braceSize}`}
        aria-hidden
      />
      <div
        className={`${onlineHudChrome.braceBL} ${onlineHudChrome.braceSize}`}
        aria-hidden
      />
      <div
        className={`${onlineHudChrome.braceBR} ${onlineHudChrome.braceSize}`}
        aria-hidden
      />

      <OnlineCollisionLamp active={inFlight} />
      <OnlineScanReadout active={inFlight} />
      <OnlineExtraction active={inFlight} />

      {/* Top-left status — squared to frame inset, UtcClock mono style */}
      <div
        className={`${onlineHudChrome.status} z-40 select-none font-mono text-[10px] leading-relaxed text-zinc-600/70 tabular-nums`}
        aria-live="polite"
      >
        <p>
          {clockStamp.date} · {clockStamp.time}
        </p>
        <p>{divisionLabel}</p>
        <p>{sectorStatusLabel}</p>
        <p className="text-zinc-700/70">{districtNodeCount} nodes</p>
      </div>

      {!inFlight ? (
        <div className="pointer-events-none absolute left-1/2 top-[42%] -translate-x-1/2 rounded-full border border-cyan-300/25 bg-black/60 px-5 py-2 text-center backdrop-blur-md">
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-cyan-100/90">
            Click view to board craft
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            WASD · mouse look (6DOF) · Q/C roll · Space brake · Tab exits flight
          </p>
        </div>
      ) : null}

      {/* Left craft systems — collapsed by default; faint edge rail when hidden */}
      {systemsOpen ? (
        <div
          className={`pointer-events-auto ${onlineHudChrome.systemsPanel} max-w-xs rounded-sm border border-cyan-300/15 bg-black/75 p-4 backdrop-blur-md`}
        >
          <div className="flex items-start justify-between gap-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-500">
              Craft systems
            </p>
            <button
              type="button"
              onClick={() => setSystemsOpen(false)}
              className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 transition hover:text-zinc-300"
              aria-label="Hide craft systems"
            >
              Hide
            </button>
          </div>
          <dl className="mt-3 space-y-2 text-xs text-zinc-400">
            <div className="flex justify-between gap-4">
              <dt>Flight assist</dt>
              <dd className="text-zinc-200">
                {inFlight ? "Engaged" : "Standby — click to fly"}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>Response</dt>
              <dd className="text-zinc-200">Spacecraft (tight)</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>Cargo</dt>
              <dd className="text-zinc-200">
                {cargo.used.toFixed(0)} / {cargo.capacity}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>Colony stock</dt>
              <dd className="text-zinc-200">{colonyStock.toFixed(0)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>Empire feed</dt>
              <dd className="text-zinc-500">Standby</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>Quests</dt>
              <dd className="text-zinc-500">Peace-time — soon</dd>
            </div>
          </dl>

          <div className="mt-4 border-t border-white/10 pt-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-zinc-500">
              Session
            </p>
            {room ? (
              <>
                <p className="mt-2 text-sm text-zinc-200">{room.name}</p>
                <p className="mt-1 text-xs text-zinc-500">
                  {Object.keys(room.players).length} craft
                  {room.inviteCode ? ` · ${room.inviteCode}` : ""}
                </p>
                <button
                  type="button"
                  onClick={() => void leaveRoom()}
                  className="mt-3 text-xs uppercase tracking-wider text-zinc-400 hover:text-zinc-200"
                >
                  Leave session
                </button>
              </>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void createRoom("Online lobby", "public")}
                  className="rounded-md bg-cyan-500/20 px-3 py-1.5 text-xs text-cyan-100 ring-1 ring-cyan-300/30"
                >
                  Launch public session
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setSystemsOpen(true)}
          className={`pointer-events-auto ${onlineHudChrome.systemsRail} z-50 flex h-28 w-3 -translate-x-1/2 items-stretch justify-center border-0 bg-transparent p-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-cyan-300/40`}
          aria-label="Show craft systems"
          title="Craft systems"
        >
          <span
            className="my-auto h-16 w-px bg-cyan-200/25 transition group-hover:bg-cyan-200/45 hover:bg-cyan-200/45"
            aria-hidden
          />
        </button>
      )}
    </div>
  );
}
