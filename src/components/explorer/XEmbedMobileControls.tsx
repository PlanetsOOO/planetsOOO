"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useExplorer } from "@/context/ExplorerContext";
import { useCoarsePointer } from "@/hooks/useCoarsePointer";
import { markIdleOrbitUserActivity } from "@/lib/idleOrbitState";
import {
  mobileTouchState,
  resetMobileTouchState,
  type MobileSpeedTier,
} from "@/lib/mobileTouchState";
import { xEmbedTilt } from "@/lib/xEmbed";
import { flightReticleState } from "@/lib/flightReticleState";
import { pickBodyLabelAt } from "@/lib/bodyLabelPick";

type ControlMode = "joystick" | "tilt";

type OrientationPermission = {
  requestPermission?: () => Promise<"granted" | "denied">;
};

const STICK_RADIUS = 40;
const STICK_DEAD = 0.2;
const TILT_DEAD_DEG = 4;
const TILT_FULL_DEG = 28;
const DEG = 180 / Math.PI;

const CHIP =
  "pointer-events-auto rounded-full border border-white/15 bg-black/45 px-2.5 py-1 text-[10px] text-zinc-300";

function tiltAxis(degrees: number): number {
  const mag = Math.abs(degrees);
  if (mag <= TILT_DEAD_DEG) return 0;
  const t = Math.min(1, (mag - TILT_DEAD_DEG) / (TILT_FULL_DEG - TILT_DEAD_DEG));
  return Math.sign(degrees) * t * t;
}

/** Phone roll and pitch in screen space, in degrees. */
function screenTilt(beta: number, gamma: number): { roll: number; pitch: number } {
  const b = beta / DEG;
  const g = gamma / DEG;
  const ux = -Math.cos(b) * Math.sin(g);
  const uy = Math.sin(b);
  const uz = Math.cos(b) * Math.cos(g);
  const angle = (window.screen.orientation?.angle ?? 0) / DEG;
  const sx = ux * Math.cos(angle) - uy * Math.sin(angle);
  const sy = ux * Math.sin(angle) + uy * Math.cos(angle);
  return {
    roll: Math.asin(Math.max(-1, Math.min(1, -sx))) * DEG,
    pitch: Math.atan2(uz, sy) * DEG,
  };
}

function capture(e: React.PointerEvent<HTMLElement>) {
  try {
    e.currentTarget.setPointerCapture(e.pointerId);
  } catch {
    // The pointer may already be gone.
  }
}

function clearTilt() {
  xEmbedTilt.x = 0;
  xEmbedTilt.y = 0;
}

function clearThrust() {
  mobileTouchState.thrustX = 0;
  mobileTouchState.thrustY = 0;
}

/** Touch controls for the X player: joystick by default, tilt on request. */
export function XEmbedMobileControls() {
  const coarse = useCoarsePointer();
  const {
    navigationActive,
    setNavigationActive,
    showOrbits,
    setShowOrbits,
    showLabels,
    setShowLabels,
    navigateToTarget,
    autoNavigating,
    discoveryAutopilotActive,
  } = useExplorer();

  const [mode, setMode] = useState<ControlMode>("joystick");
  const [tier, setTier] = useState<MobileSpeedTier>(0);
  const [thumb, setThumb] = useState({ x: 0, y: 0, active: false });
  const [flying, setFlying] = useState(false);
  const [tiltError, setTiltError] = useState<string | null>(null);
  const [tiltHint, setTiltHint] = useState(false);

  const stickRef = useRef<HTMLDivElement>(null);
  const stickPointer = useRef<number | null>(null);
  const flyPointer = useRef<number | null>(null);
  const lookPointer = useRef<{
    id: number;
    x: number;
    y: number;
    startX: number;
    startY: number;
  } | null>(null);
  const brakeTimer = useRef<number | null>(null);

  const stopBrake = useCallback(() => {
    if (brakeTimer.current !== null) window.clearTimeout(brakeTimer.current);
    brakeTimer.current = null;
    mobileTouchState.braking = false;
  }, []);

  useEffect(() => {
    mobileTouchState.enabled = coarse;
    return () => {
      mobileTouchState.enabled = false;
      resetMobileTouchState();
      clearTilt();
      if (brakeTimer.current !== null) window.clearTimeout(brakeTimer.current);
    };
  }, [coarse]);

  const beginFlight = useCallback(() => {
    markIdleOrbitUserActivity();
    mobileTouchState.flightActive = true;
    setNavigationActive(true);
  }, [setNavigationActive]);

  const selectTier = (next: MobileSpeedTier) => {
    beginFlight();
    stopBrake();
    const resolved = next === tier ? 0 : next;
    mobileTouchState.speedTier = resolved;
    setTier(resolved);
    if (resolved === 0) {
      mobileTouchState.braking = true;
      brakeTimer.current = window.setTimeout(stopBrake, 450);
    }
  };

  useEffect(() => {
    if (mode !== "tilt") return;
    let baseline: { roll: number; pitch: number } | null = null;
    const onOrient = (event: DeviceOrientationEvent) => {
      if (event.beta == null || event.gamma == null) return;
      const pose = screenTilt(event.beta, event.gamma);
      if (!baseline) {
        baseline = pose;
        return;
      }
      let pitch = pose.pitch - baseline.pitch;
      if (pitch > 180) pitch -= 360;
      if (pitch < -180) pitch += 360;
      xEmbedTilt.x = tiltAxis(pose.roll - baseline.roll);
      xEmbedTilt.y = tiltAxis(pitch);
    };
    const timeout = window.setTimeout(() => {
      if (baseline) return;
      setMode("joystick");
      setTiltError("Tilt isn't available here.");
    }, 1500);
    window.addEventListener("deviceorientation", onOrient);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("deviceorientation", onOrient);
      clearTilt();
    };
  }, [mode]);

  useEffect(() => {
    if (!tiltHint && !tiltError) return;
    const timer = window.setTimeout(() => {
      setTiltHint(false);
      setTiltError(null);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [tiltHint, tiltError]);

  const selectMode = async (next: ControlMode) => {
    setTiltError(null);
    clearThrust();
    stickPointer.current = null;
    flyPointer.current = null;
    setThumb({ x: 0, y: 0, active: false });
    setFlying(false);
    if (next === "joystick") {
      setMode("joystick");
      return;
    }
    if (typeof DeviceOrientationEvent === "undefined" || !window.isSecureContext) {
      setTiltError("Tilt isn't available here.");
      return;
    }
    const orientation = DeviceOrientationEvent as unknown as OrientationPermission;
    if (typeof orientation.requestPermission === "function") {
      try {
        if ((await orientation.requestPermission()) !== "granted") {
          setTiltError("Allow motion access to use tilt.");
          return;
        }
      } catch {
        setTiltError("Tilt isn't available here.");
        return;
      }
    }
    beginFlight();
    setTiltHint(true);
    setMode("tilt");
  };

  const moveStick = (clientX: number, clientY: number) => {
    const rect = stickRef.current?.getBoundingClientRect();
    if (!rect) return;
    let dx = clientX - (rect.left + rect.width / 2);
    let dy = clientY - (rect.top + rect.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > STICK_RADIUS) {
      dx *= STICK_RADIUS / len;
      dy *= STICK_RADIUS / len;
    }
    setThumb({ x: dx, y: dy, active: true });
    const nx = dx / STICK_RADIUS;
    const ny = -dy / STICK_RADIUS;
    mobileTouchState.thrustX = Math.abs(nx) > STICK_DEAD ? nx : 0;
    mobileTouchState.thrustY = Math.abs(ny) > STICK_DEAD ? ny : 0;
    if (tier > 0 && ny < -0.7) selectTier(tier);
  };

  const onStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    beginFlight();
    stopBrake();
    stickPointer.current = e.pointerId;
    capture(e);
    moveStick(e.clientX, e.clientY);
  };
  const onStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickPointer.current) return;
    moveStick(e.clientX, e.clientY);
  };
  const onStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickPointer.current) return;
    stickPointer.current = null;
    setThumb({ x: 0, y: 0, active: false });
    clearThrust();
  };

  const onFlyDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    beginFlight();
    stopBrake();
    flyPointer.current = e.pointerId;
    capture(e);
    mobileTouchState.thrustY = 1;
    setFlying(true);
  };
  const onFlyUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerId !== flyPointer.current) return;
    flyPointer.current = null;
    clearThrust();
    setFlying(false);
  };

  const onLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    beginFlight();
    lookPointer.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
    };
    capture(e);
  };
  const onLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const look = lookPointer.current;
    if (!look || look.id !== e.pointerId) return;
    mobileTouchState.lookDx += e.clientX - look.x;
    mobileTouchState.lookDy += e.clientY - look.y;
    look.x = e.clientX;
    look.y = e.clientY;
  };
  const onLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const look = lookPointer.current;
    if (look?.id !== e.pointerId) return;
    lookPointer.current = null;
    const moved = Math.hypot(e.clientX - look.startX, e.clientY - look.startY);
    if (moved > 12 || autoNavigating || discoveryAutopilotActive) return;
    const tapped = pickBodyLabelAt(e.clientX, e.clientY);
    if (
      tapped &&
      flightReticleState.viaLabel &&
      flightReticleState.targetId === tapped
    ) {
      navigateToTarget(tapped);
    }
  };

  if (!coarse) return null;

  const hint =
    tiltError ??
    (mode === "tilt"
      ? tiltHint
        ? "Tilt to steer. Hold Fly to move."
        : null
      : navigationActive
        ? null
        : "Use the stick to fly. Drag to look around.");

  return (
    <div className="fixed inset-0 z-[45] touch-none select-none pointer-events-none">
      <div
        data-x-look
        className="pointer-events-auto absolute inset-0"
        onPointerDown={onLookDown}
        onPointerMove={onLookMove}
        onPointerUp={onLookUp}
        onPointerCancel={onLookUp}
      />

      <div className="absolute left-3 top-3 flex flex-col items-start gap-1.5">
        <div
          role="group"
          aria-label="Control mode"
          className="pointer-events-auto flex rounded-full border border-white/15 bg-black/45 p-0.5 text-[10px]"
        >
          {(["joystick", "tilt"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={mode === option}
              onClick={() => void selectMode(option)}
              className={`rounded-full px-2.5 py-1 ${
                mode === option ? "bg-zinc-200 text-zinc-900" : "text-zinc-300"
              }`}
            >
              {option === "joystick" ? "Joystick" : "Tilt"}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            aria-pressed={showOrbits}
            onClick={() => setShowOrbits(!showOrbits)}
            className={`${CHIP} ${showOrbits ? "border-sky-300/50 text-sky-200" : "opacity-60"}`}
          >
            Orbits
          </button>
          <button
            type="button"
            aria-pressed={showLabels}
            onClick={() => setShowLabels(!showLabels)}
            className={`${CHIP} ${showLabels ? "border-sky-300/50 text-sky-200" : "opacity-60"}`}
          >
            Labels
          </button>
        </div>
        {hint && (
          <p className="max-w-[11rem] font-mono text-[10px] leading-4 text-zinc-300">
            {hint}
          </p>
        )}
      </div>

      <div className="absolute bottom-12 right-3 flex flex-col gap-2">
        <SpeedButton
          label="100× c"
          name="Ludicrous speed"
          active={tier === 2}
          activeClass="border-fuchsia-300/70 bg-fuchsia-950/70 text-fuchsia-100"
          onPress={() => selectTier(2)}
        />
        <SpeedButton
          label="1× c"
          name="Lightspeed"
          active={tier === 1}
          activeClass="border-sky-300/70 bg-sky-950/70 text-sky-100"
          onPress={() => selectTier(1)}
        />
      </div>

      {mode === "joystick" ? (
        <div
          ref={stickRef}
          data-x-stick
          className="pointer-events-auto absolute bottom-4 left-4 h-24 w-24 rounded-full border border-white/20 bg-black/35"
          onPointerDown={onStickDown}
          onPointerMove={onStickMove}
          onPointerUp={onStickUp}
          onPointerCancel={onStickUp}
        >
          <div
            className={`absolute left-1/2 top-1/2 h-10 w-10 rounded-full border border-white/40 ${
              thumb.active ? "bg-zinc-500/80" : "bg-zinc-700/70"
            }`}
            style={{
              transform: `translate(calc(-50% + ${thumb.x}px), calc(-50% + ${thumb.y}px))`,
            }}
          />
        </div>
      ) : (
        <button
          type="button"
          onPointerDown={onFlyDown}
          onPointerUp={onFlyUp}
          onPointerCancel={onFlyUp}
          onContextMenu={(e) => e.preventDefault()}
          className={`pointer-events-auto absolute bottom-4 left-4 h-20 w-20 rounded-full border text-xs ${
            flying
              ? "border-sky-300/70 bg-sky-950/70 text-sky-100"
              : "border-white/25 bg-black/45 text-zinc-200"
          }`}
        >
          Fly
        </button>
      )}
    </div>
  );
}

function SpeedButton({
  label,
  name,
  active,
  activeClass,
  onPress,
}: {
  label: string;
  name: string;
  active: boolean;
  activeClass: string;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={active ? `Exit ${name}` : name}
      aria-pressed={active}
      onClick={onPress}
      className={`pointer-events-auto h-9 min-w-[4.25rem] rounded-full border px-2.5 font-mono text-[10px] ${
        active ? activeClass : "border-white/20 bg-black/45 text-zinc-300"
      }`}
    >
      {active ? `${label} ×` : label}
    </button>
  );
}
