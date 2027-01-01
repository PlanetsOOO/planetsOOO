"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useOnline } from "@/context/OnlineContext";
import { markTutorialSeen } from "@/lib/online/onboarding";
import { FactionPicker } from "./FactionPicker";

type OnboardingStage = "intro" | "colony" | "tutorial";

const CONTROL_ROWS: Array<{ keys: string; action: string }> = [
  { keys: "WASD", action: "Thrust / strafe" },
  { keys: "Mouse", action: "Look (full 6DOF) · Q/C or arrows roll" },
  { keys: "Space", action: "Brake" },
  { keys: "Shift + W", action: "Lightspeed burst (1× free)" },
  { keys: "F", action: "Ludicrous warp (fuel-limited)" },
  { keys: "R", action: "Scan for contacts" },
  { keys: "E", action: "Hold to extract at a resourced body" },
  { keys: "L", action: "Toggle labels" },
  { keys: "O", action: "Toggle orbits + districts" },
];

function OnboardingChrome({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#030508]/90 px-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-white/10 bg-black/80 p-6 shadow-2xl">
        {children}
      </div>
    </div>
  );
}

function IntroSlate({ onContinue }: { onContinue: () => void }) {
  return (
    <OnboardingChrome>
      <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-sky-300/70">
        Orbit Online
      </p>
      <h1 className="mt-3 text-2xl font-light tracking-tight text-zinc-50">
        The solar system, contested.
      </h1>
      <p className="mt-3 max-w-lg text-sm leading-6 text-zinc-400">
        Six factions hold districts across the real solar system. Resource-rich
        bodies drift on real orbits, crossing district lines as they go — hold
        them, prospect them, and grow your colony before someone else does.
      </p>
      <div
        className="mt-6 flex h-40 items-center justify-center rounded-xl border border-white/10 bg-gradient-to-br from-sky-500/10 via-transparent to-fuchsia-500/10 text-[10px] uppercase tracking-[0.3em] text-zinc-600"
        aria-hidden
      >
        Intro sequence — placeholder
      </div>
      <div className="mt-6 flex items-center justify-between">
        <button
          type="button"
          onClick={onContinue}
          className="text-xs uppercase tracking-wider text-zinc-500 transition hover:text-zinc-300"
        >
          Skip
        </button>
        <button
          type="button"
          onClick={onContinue}
          className="rounded-md bg-sky-500/20 px-4 py-2 text-xs uppercase tracking-wider text-sky-100 ring-1 ring-sky-300/30 transition hover:bg-sky-500/30"
        >
          Continue
        </button>
      </div>
    </OnboardingChrome>
  );
}

function TutorialScreen({ onStart }: { onStart: () => void }) {
  return (
    <OnboardingChrome>
      <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-sky-300/70">
        Orbit Online · Briefing
      </p>
      <h1 className="mt-3 text-2xl font-light tracking-tight text-zinc-50">
        Flight &amp; prospecting
      </h1>
      <p className="mt-2 max-w-lg text-sm leading-6 text-zinc-400">
        Prospect the belt: approach a resource-bearing body, scan it, hold E
        to extract, then fly the cargo home to your colony depot to grow your
        faction&rsquo;s stock.
      </p>
      <dl className="mt-5 grid grid-cols-1 gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
        {CONTROL_ROWS.map((row) => (
          <div
            key={row.keys}
            className="flex items-baseline justify-between gap-3 border-b border-white/5 pb-1"
          >
            <dt className="font-mono text-zinc-300">{row.keys}</dt>
            <dd className="text-right text-zinc-500">{row.action}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-6 flex justify-end">
        <button
          type="button"
          onClick={onStart}
          className="rounded-md bg-sky-500/20 px-4 py-2 text-xs uppercase tracking-wider text-sky-100 ring-1 ring-sky-300/30 transition hover:bg-sky-500/30"
        >
          Enter orbit
        </button>
      </div>
    </OnboardingChrome>
  );
}

/**
 * Orbit Online first-run shell: intro slate → colony pick (existing
 * `FactionPicker`, untouched) → controls/objectives briefing → hands control
 * back to `OnlineHud` for normal play. `startStage` is only ever "intro"
 * (brand-new player) or "tutorial" (has a faction, hasn't seen the briefing
 * on this browser yet) — colony is reached only via the intro step.
 */
export function OnlineOnboarding({
  startStage,
  onComplete,
}: {
  startStage: Extract<OnboardingStage, "intro" | "tutorial">;
  onComplete: () => void;
}) {
  const { access } = useOnline();
  const [stage, setStage] = useState<OnboardingStage>(startStage);

  useEffect(() => {
    if (stage === "colony" && access && !access.needsFaction) {
      setStage("tutorial");
    }
  }, [stage, access]);

  if (stage === "intro") {
    return <IntroSlate onContinue={() => setStage("colony")} />;
  }
  if (stage === "colony") {
    return <FactionPicker />;
  }
  return (
    <TutorialScreen
      onStart={() => {
        markTutorialSeen(access?.userId ?? null);
        onComplete();
      }}
    />
  );
}
