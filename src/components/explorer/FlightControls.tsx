"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { unitsPerSecToKmPerSec } from "@/data/astronomy";
import { useExplorer } from "@/context/ExplorerContext";
import {
  EMBED_EDGE_HOLD_MS,
  EMBED_EDGE_LOOK_PX,
  embedEdgeStrengths,
  isXEmbedMode,
  X_EMBED_TILT_RATE,
  xEmbedTilt,
} from "@/lib/xEmbed";
import {
  applyCoastDrag,
  applyFullBrake,
  BASE_MAX_SPEED,
  BASE_MAX_THRUST,
  COAST_RESPONSE,
  STOP_THRESHOLD,
  THRUST_RESPONSE,
} from "@/lib/flightPhysics";
import type { FlightState } from "@/hooks/useFlightState";
import { clearInputKeys, inputKeys } from "@/lib/inputState";
import {
  isMobileFlightActive,
  mobileTouchState,
  MOBILE_LOOK_SENSITIVITY,
} from "@/lib/mobileTouchState";
import {
  BASE_FOV,
  LIGHTSPEED_ACCEL,
  LIGHTSPEED_MAX,
  LUDICROUS_ACCEL,
  LUDICROUS_SPEED_MAX,
  lightspeedIntensity,
  lightspeedMultiple,
  ludicrousIntensity,
  warpTargetFov,
} from "@/lib/lightspeed";
import {
  applyLocalLookDelta,
  applyLocalRollDelta,
  applyOrientationToCamera,
  eulerFromOrientation,
  horizonBankFromOrientation,
  localFlightAxes,
  orientationFromEuler,
} from "@/lib/flightOrientation";
import {
  applyEarthAtmosphereEntry,
  blendOrientationToSurfaceHorizon,
  earthFlightRegimeState,
  earthInJetFlight,
  earthJetMaxSpeed,
  earthRegimeBlocksWarp,
  earthSurfaceHorizonAxes,
  enforceEarthSurfaceFloor,
  settleEarthJetSpeed,
  tickEarthFlightRegime,
} from "@/lib/earth/earthFlightRegime";
import {
  applyCameraAngles,
  applyPovLookDelta,
  CAMERA_ROLL_SPEED,
} from "@/lib/navigation";
import { markIdleOrbitUserActivity, idleOrbitState } from "@/lib/idleOrbitState";
import { discoveryAutopilotState, markDiscoveryPovActivity } from "@/lib/discoveryAutopilot";
import { flightReticleState } from "@/lib/flightReticleState";
import { isExtensionPackaged, isExtensionScreensaverFlight, isOnlineMode } from "@/lib/screensaverConfig";
import { ONLINE_FLIGHT_FEEL } from "@/lib/online/flightFeel";
import {
  resetOnlineCollisionState,
  resolveOnlineBodyCollision,
} from "@/lib/online/collision";
import {
  resetOnlineHazardCollisionState,
  resolveOnlineHazardCollision,
} from "@/lib/online/hazardCollision";
import {
  tickOnlineWarpFuel,
} from "@/lib/online/warpFuel";
import { onlineFlightTelemetry } from "@/lib/online/telemetry";
import {
  applyApproachSpeedGovernor,
  approachGovernorState,
  tickApproachGovernor,
} from "@/lib/approachGovernor";
import { RENDER_FRAME_PRIORITY } from "@/lib/renderFramePriority";
import { viewerPosition } from "@/lib/viewerState";
import { lightspeedState, resetLightspeedState } from "@/lib/warpState";
import { approachGovernorEnabled } from "@/lib/featureFlags";

const MOUSE_SENSITIVITY = 0.0022;
const WHEEL_LOOK_SENSITIVITY = 0.00018;
const PITCH_LIMIT = Math.PI / 2 - 0.12;

function onlineCraftActive(): boolean {
  return isOnlineMode();
}

function lookSensitivity(): number {
  return onlineCraftActive()
    ? ONLINE_FLIGHT_FEEL.lookSensitivity
    : MOUSE_SENSITIVITY;
}

function rollSpeed(): number {
  return onlineCraftActive()
    ? CAMERA_ROLL_SPEED * ONLINE_FLIGHT_FEEL.rollSpeed
    : CAMERA_ROLL_SPEED;
}

function clampPitch(pitch: number): number {
  return THREE.MathUtils.clamp(pitch, -PITCH_LIMIT, PITCH_LIMIT);
}

function syncEulerFromOrientation(
  orientation: THREE.Quaternion,
  yawRef: React.MutableRefObject<number>,
  pitchRef: React.MutableRefObject<number>,
  rollRef: React.MutableRefObject<number>,
): void {
  const next = eulerFromOrientation(orientation);
  yawRef.current = next.yaw;
  pitchRef.current = next.pitch;
  rollRef.current = next.roll;
}

function applySixDofLookDelta(
  deltaX: number,
  deltaY: number,
  sensitivity: number,
  orientation: THREE.Quaternion,
  yawRef: React.MutableRefObject<number>,
  pitchRef: React.MutableRefObject<number>,
  rollRef: React.MutableRefObject<number>,
): void {
  applyLocalLookDelta(orientation, deltaX, deltaY, sensitivity);
  syncEulerFromOrientation(orientation, yawRef, pitchRef, rollRef);
}

function applyScenicLookDelta(
  deltaX: number,
  deltaY: number,
  sensitivity: number,
  yawRef: React.MutableRefObject<number>,
  pitchRef: React.MutableRefObject<number>,
  roll: number,
): void {
  const next = applyPovLookDelta(
    deltaX,
    deltaY,
    yawRef.current,
    pitchRef.current,
    roll,
    sensitivity,
  );
  yawRef.current = next.yaw;
  pitchRef.current = clampPitch(next.pitch);
}

function requestPointerLockIfSupported(el: HTMLElement): void {
  el.requestPointerLock?.();
}

function isScenicAutopilotZoomKey(
  key: string,
  discoveryActive: boolean,
): boolean {
  return (
    discoveryActive &&
    discoveryAutopilotState.phase === "orbit" &&
    (key === "ArrowUp" || key === "ArrowDown")
  );
}

function isEditableOrMenuTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest("[data-explorer-menu]")) return true;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT" ||
    target.tagName === "BUTTON"
  );
}

interface FlightControlsProps {
  flightRef: React.MutableRefObject<FlightState>;
  yawRef: React.MutableRefObject<number>;
  pitchRef: React.MutableRefObject<number>;
  rollRef: React.MutableRefObject<number>;
}

function syncKey(set: Set<string>, key: string, down: boolean) {
  if (down) set.add(key);
  else set.delete(key);
}

export function FlightControls({
  flightRef,
  yawRef,
  pitchRef,
  rollRef,
}: FlightControlsProps) {
  const { gl } = useThree();
  const {
    autoNavigating,
    routeActive,
    discoveryAutopilotActive,
    navigationActive,
    travelSpeed,
    setNavigationActive,
    setDisplaySpeedKmPerSec,
    setDisplayLightspeedMultiple,
    setLightspeedIntensity,
    setLightspeedActive,
    selectReticleTarget,
    interruptRouteNavigation,
    interruptExtensionFlightTransit,
    exitAutopilot,
    markScenicChromeActivity,
    markFlightReticleActivity,
    showOrbits,
    setShowOrbits,
  } = useExplorer();
  const travelSpeedRef = useRef(travelSpeed);
  const routeActiveRef = useRef(routeActive);
  const autoNavigatingRef = useRef(autoNavigating);
  const discoveryActiveRef = useRef(discoveryAutopilotActive);
  const navigationActiveRef = useRef(navigationActive);
  const showOrbitsRef = useRef(showOrbits);
  const velocity = useRef(new THREE.Vector3());
  const acceleration = useRef(new THREE.Vector3());
  const targetAccel = useRef(new THREE.Vector3());
  const inputDir = useRef(new THREE.Vector3());
  const forward = useRef(new THREE.Vector3());
  const right = useRef(new THREE.Vector3());
  const up = useRef(new THREE.Vector3(0, 1, 0));
  const orientation = useRef(new THREE.Quaternion());
  const sixDofRef = useRef(false);
  const keys = useRef(new Set<string>());
  const throttleSmoothed = useRef(0);
  const lightspeedSpool = useRef(0);
  const speedReport = useRef(0);
  const lightspeedReport = useRef(0);
  const routeDragLook = useRef(false);
  const discoveryOrbitDragLook = useRef(false);
  const embedPointerInside = useRef(false);
  const embedPointer = useRef({ x: 0, y: 0 });
  const embedEdgeHold = useRef({ x: 0, y: 0, until: 0 });
  const warpHoldOff = useRef(false);

  useEffect(() => {
    travelSpeedRef.current = travelSpeed;
  }, [travelSpeed]);

  useEffect(() => {
    routeActiveRef.current = routeActive;
    autoNavigatingRef.current = autoNavigating;
    discoveryActiveRef.current = discoveryAutopilotActive;
    navigationActiveRef.current = navigationActive;
  }, [routeActive, autoNavigating, discoveryAutopilotActive, navigationActive]);

  useEffect(() => {
    showOrbitsRef.current = showOrbits;
  }, [showOrbits]);

  useEffect(() => {
    const el = gl.domElement;

    const applyLook = (
      deltaX: number,
      deltaY: number,
      sensitivity: number,
    ) => {
      if (sixDofRef.current) {
        applySixDofLookDelta(
          deltaX,
          deltaY,
          sensitivity,
          orientation.current,
          yawRef,
          pitchRef,
          rollRef,
        );
        return;
      }
      applyScenicLookDelta(
        deltaX,
        deltaY,
        sensitivity,
        yawRef,
        pitchRef,
        rollRef.current,
      );
    };

    const trackKey = (key: string, down: boolean) => {
      syncKey(keys.current, key, down);
      syncKey(inputKeys, key, down);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableOrMenuTarget(e.target)) return;

      const key = e.key.toLowerCase();
      const routeTrip = routeActiveRef.current && autoNavigatingRef.current;
      const modified = e.metaKey || e.ctrlKey || e.altKey;

      if (
        !isExtensionPackaged() &&
        navigationActiveRef.current &&
        !modified &&
        key === "o"
      ) {
        e.preventDefault();
        const next = !showOrbitsRef.current;
        showOrbitsRef.current = next;
        setShowOrbits(next);
        markFlightReticleActivity();
        return;
      }

      if (["w", "a", "s", "d", " ", "shift"].includes(key)) {
        if (!discoveryActiveRef.current) {
          markIdleOrbitUserActivity();
        }
      }

      if (routeTrip && ["w", "a", "s", "d"].includes(key)) {
        interruptRouteNavigation();
        velocity.current.set(0, 0, 0);
        acceleration.current.set(0, 0, 0);
        flightRef.current.velocity.set(0, 0, 0);
        flightRef.current.acceleration.set(0, 0, 0);
        flightRef.current.speed = 0;
        flightRef.current.speedKmPerSec = 0;
        autoNavigatingRef.current = false;
        routeActiveRef.current = false;
      }

      const extensionFlightTransit =
        isExtensionScreensaverFlight(navigationActiveRef.current) &&
        autoNavigatingRef.current &&
        !routeActiveRef.current;

      if (extensionFlightTransit && ["w", "a", "s", "d"].includes(key)) {
        e.preventDefault();
        interruptExtensionFlightTransit();
        velocity.current.set(0, 0, 0);
        acceleration.current.set(0, 0, 0);
        flightRef.current.velocity.set(0, 0, 0);
        flightRef.current.acceleration.set(0, 0, 0);
        flightRef.current.speed = 0;
        flightRef.current.speedKmPerSec = 0;
        autoNavigatingRef.current = false;
        discoveryActiveRef.current = false;
        trackKey(key, true);
        return;
      }

      if (
        discoveryAutopilotState.searchFocusLocked &&
        ["w", "a", "s", "d"].includes(key)
      ) {
        e.preventDefault();
        exitAutopilot();
        discoveryActiveRef.current = false;
        autoNavigatingRef.current = false;
        if (isXEmbedMode()) {
          navigationActiveRef.current = true;
          setNavigationActive(true);
        } else {
          void el.requestPointerLock();
        }
        trackKey(key, true);
        return;
      }

      const rollKey =
        key === "arrowleft" ||
        key === "arrowright" ||
        key === "q" ||
        key === "c";
      const pointerLocked = document.pointerLockElement === el;
      const canRoll =
        discoveryActiveRef.current ||
        (pointerLocked && navigationActiveRef.current) ||
        isXEmbedMode();
      if (rollKey && canRoll) {
        if (isXEmbedMode() && !navigationActiveRef.current) {
          navigationActiveRef.current = true;
          setNavigationActive(true);
        }
        if (discoveryActiveRef.current) {
          // Roll banks the view only — do not mark POV override or focus drifts off-target.
          markScenicChromeActivity();
        } else {
          markFlightReticleActivity();
        }
        trackKey(key, true);
        e.preventDefault();
        return;
      }

      if (mobileTouchState.enabled) {
        trackKey(key, true);
        return;
      }

      const embedFlight = isXEmbedMode();
      if (embedFlight && ["w", "a", "s", "d", " ", "shift", "f"].includes(key)) {
        if (!navigationActiveRef.current) {
          navigationActiveRef.current = true;
          setNavigationActive(true);
        }
        markIdleOrbitUserActivity();
        trackKey(key, true);
        if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
          trackKey("shift", true);
        }
        e.preventDefault();
        return;
      }

      if (!pointerLocked && !routeTrip) return;

      if (
        document.pointerLockElement === el &&
        !isScenicAutopilotZoomKey(e.key, discoveryActiveRef.current)
      ) {
        markFlightReticleActivity();
      }

      trackKey(key, true);
      if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
        trackKey("shift", true);
      }
      if (["w", "a", "s", "d", " "].includes(key)) {
        e.preventDefault();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (isEditableOrMenuTarget(e.target)) return;

      const key = e.key.toLowerCase();
      trackKey(key, false);
      if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
        trackKey("shift", false);
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      const routeTrip = routeActiveRef.current && autoNavigatingRef.current;
      const discoveryOrbit =
        discoveryActiveRef.current &&
        discoveryAutopilotState.phase === "orbit";
      if (
        (routeTrip || discoveryOrbit) &&
        document.pointerLockElement !== el &&
        e.button === 0
      ) {
        if (routeTrip) routeDragLook.current = true;
        if (discoveryOrbit) discoveryOrbitDragLook.current = true;
        return;
      }
      if (isXEmbedMode() && e.button === 0) {
        navigationActiveRef.current = true;
        setNavigationActive(true);
        markIdleOrbitUserActivity();
        el.tabIndex = 0;
        el.focus();
        return;
      }
      if (document.pointerLockElement !== el) return;
      if (e.button !== 0) return;
      markFlightReticleActivity();
      if (flightReticleState.targetId) {
        selectReticleTarget(flightReticleState.targetId);
      }
    };

    const onMouseUp = () => {
      routeDragLook.current = false;
      discoveryOrbitDragLook.current = false;
    };

    const onClick = () => {
      if (mobileTouchState.enabled) return;
      if (isXEmbedMode()) {
        navigationActiveRef.current = true;
        setNavigationActive(true);
        el.tabIndex = 0;
        el.focus();
        return;
      }
      const routeTrip = routeActiveRef.current && autoNavigatingRef.current;
      const extensionFlight = isExtensionScreensaverFlight(
        navigationActiveRef.current,
      );
      if (autoNavigatingRef.current && !routeTrip && !extensionFlight) return;
      if (document.pointerLockElement === el) return;
      if (!extensionFlight) {
        setNavigationActive(true);
      }
      requestPointerLockIfSupported(el);
    };

    const onPointerLockChange = () => {
      if (mobileTouchState.enabled) return;
      const locked = document.pointerLockElement === el;
      const extensionFlight = isExtensionScreensaverFlight(
        navigationActiveRef.current,
      );
      if (!extensionFlight) {
        setNavigationActive(locked);
      }
      if (!locked) {
        sixDofRef.current = false;
        keys.current.clear();
        clearInputKeys();
        resetLightspeedState();
        lightspeedSpool.current = 0;
        warpHoldOff.current = false;
        setLightspeedActive(false);
        setLightspeedIntensity(0);
      } else {
        orientationFromEuler(
          orientation.current,
          yawRef.current,
          pitchRef.current,
          rollRef.current,
        );
        sixDofRef.current = true;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (isXEmbedMode()) {
        embedPointer.current.x = e.clientX;
        embedPointer.current.y = e.clientY;
      }
      const routeTrip = routeActiveRef.current && autoNavigatingRef.current;
      const discoveryOrbit =
        discoveryActiveRef.current &&
        discoveryAutopilotState.phase === "orbit";
      const pointerLocked = document.pointerLockElement === el;
      const extensionFlight = isExtensionScreensaverFlight(
        navigationActiveRef.current,
      );
      const embedHoverLook =
        isXEmbedMode() &&
        navigationActiveRef.current &&
        embedPointerInside.current &&
        !mobileTouchState.enabled;
      const canLook =
        pointerLocked ||
        (routeTrip && routeDragLook.current) ||
        (discoveryOrbit && discoveryOrbitDragLook.current) ||
        embedHoverLook;

      if (autoNavigatingRef.current && !routeTrip && !extensionFlight) return;
      if (!canLook) return;

      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 0) {
        if (pointerLocked || isXEmbedMode()) {
          markFlightReticleActivity();
        }
        if (discoveryOrbit) {
          markDiscoveryPovActivity();
          markScenicChromeActivity();
        } else if (!discoveryActiveRef.current) {
          markIdleOrbitUserActivity();
        }
      }
      applyLook(
        e.movementX,
        e.movementY,
        lookSensitivity(),
      );
    };

    const onEmbedPointerEnter = (e: MouseEvent) => {
      embedPointerInside.current = true;
      embedPointer.current.x = e.clientX;
      embedPointer.current.y = e.clientY;
      embedEdgeHold.current.until = 0;
    };

    const onEmbedPointerLeave = (e: MouseEvent) => {
      embedPointer.current.x = e.clientX;
      embedPointer.current.y = e.clientY;
      const rect = el.getBoundingClientRect();
      const edge = embedEdgeStrengths(
        e.clientX - rect.left,
        e.clientY - rect.top,
        rect.width,
        rect.height,
      );
      embedPointerInside.current = false;
      if (edge.x !== 0 || edge.y !== 0) {
        embedEdgeHold.current = {
          x: edge.x,
          y: edge.y,
          until: performance.now() + EMBED_EDGE_HOLD_MS,
        };
        return;
      }
      embedEdgeHold.current.until = 0;
    };

    const onWheel = (e: WheelEvent) => {
      if (isEditableOrMenuTarget(e.target)) return;

      const routeTrip = routeActiveRef.current && autoNavigatingRef.current;
      const discoveryOrbit =
        discoveryActiveRef.current &&
        discoveryAutopilotState.phase === "orbit";
      const pointerLocked = document.pointerLockElement === el;
      const extensionFlight = isExtensionScreensaverFlight(
        navigationActiveRef.current,
      );
      const canLook =
        pointerLocked ||
        (routeTrip && routeDragLook.current) ||
        (discoveryOrbit && discoveryOrbitDragLook.current) ||
        isXEmbedMode();

      if (autoNavigatingRef.current && !routeTrip && !extensionFlight) return;
      if (!canLook) return;

      const movement =
        Math.abs(e.deltaX) + Math.abs(e.deltaY) + Math.abs(e.deltaZ);
      if (movement < 0.5) return;

      e.preventDefault();

      if (pointerLocked) {
        markFlightReticleActivity();
      }
      if (discoveryOrbit) {
        markDiscoveryPovActivity();
        markScenicChromeActivity();
      } else if (!discoveryActiveRef.current) {
        markIdleOrbitUserActivity();
      }

      applyLook(
        e.deltaX,
        e.deltaY,
        WHEEL_LOOK_SENSITIVITY,
      );
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    el.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mouseup", onMouseUp);
    el.addEventListener("click", onClick);
    el.addEventListener("wheel", onWheel, { passive: false });
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("pointerlockchange", onPointerLockChange);
    el.addEventListener("mouseenter", onEmbedPointerEnter);
    el.addEventListener("mouseleave", onEmbedPointerLeave);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      el.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mouseup", onMouseUp);
      el.removeEventListener("click", onClick);
      el.removeEventListener("wheel", onWheel);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      el.removeEventListener("mouseenter", onEmbedPointerEnter);
      el.removeEventListener("mouseleave", onEmbedPointerLeave);
    };
  }, [
    gl,
    autoNavigating,
    routeActive,
    discoveryAutopilotActive,
    setNavigationActive,
    setLightspeedActive,
    setLightspeedIntensity,
    selectReticleTarget,
    interruptRouteNavigation,
    interruptExtensionFlightTransit,
    exitAutopilot,
    markScenicChromeActivity,
    markFlightReticleActivity,
    setShowOrbits,
    yawRef,
    pitchRef,
    rollRef,
    flightRef,
  ]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const el = gl.domElement;
    const pointerLocked = document.pointerLockElement === el;
    const embedFlight = isXEmbedMode() && navigationActiveRef.current;
    const routeTrip = routeActive && autoNavigating;
    const discoveryPhase = discoveryAutopilotState.phase;
    const discoveryHandoff =
      discoveryAutopilotActive &&
      (discoveryPhase === "orbit" || discoveryPhase === "depart");
    const mobileFlight = isMobileFlightActive();
    const inFlightMode =
      (pointerLocked && navigationActiveRef.current) ||
      mobileFlight ||
      embedFlight;
    const wantSixDof =
      inFlightMode &&
      !discoveryHandoff &&
      !(idleOrbitState.active && !onlineCraftActive()) &&
      !(autoNavigating && !routeTrip) &&
      !routeTrip;

    if (wantSixDof && !sixDofRef.current) {
      orientationFromEuler(
        orientation.current,
        yawRef.current,
        pitchRef.current,
        rollRef.current,
      );
      sixDofRef.current = true;
    } else if (!wantSixDof) {
      sixDofRef.current = false;
    }

    const canRoll =
      discoveryAutopilotActive ||
      (pointerLocked && navigationActiveRef.current) ||
      mobileFlight ||
      embedFlight;

    if (canRoll) {
      const roll = rollSpeed();
      let rollDelta = 0;
      if (keys.current.has("arrowleft") || keys.current.has("q")) {
        rollDelta += roll * dt;
      }
      if (keys.current.has("arrowright") || keys.current.has("c")) {
        rollDelta -= roll * dt;
      }
      if (rollDelta !== 0) {
        if (sixDofRef.current) {
          applyLocalRollDelta(orientation.current, rollDelta);
          syncEulerFromOrientation(
            orientation.current,
            yawRef,
            pitchRef,
            rollRef,
          );
        } else {
          rollRef.current += rollDelta;
        }
      }
    }

    if (
      mobileFlight &&
      (discoveryAutopilotState.searchFocusLocked ||
        discoveryActiveRef.current) &&
      (mobileTouchState.thrustX !== 0 ||
        mobileTouchState.thrustY !== 0 ||
        mobileTouchState.braking ||
        mobileTouchState.speedTier > 0)
    ) {
      interruptExtensionFlightTransit();
      discoveryActiveRef.current = false;
      autoNavigatingRef.current = false;
    }

    if (discoveryHandoff && discoveryActiveRef.current) {
      velocity.current.set(0, 0, 0);
      acceleration.current.set(0, 0, 0);
      flightRef.current.velocity.set(0, 0, 0);
      flightRef.current.speed = 0;
      flightRef.current.speedKmPerSec = 0;
      applyCameraAngles(
        state.camera,
        yawRef.current,
        pitchRef.current,
        rollRef.current,
      );
      return;
    }

    if (autoNavigating && autoNavigatingRef.current && !routeTrip) {
      velocity.current.copy(flightRef.current.velocity);
      acceleration.current.copy(flightRef.current.acceleration);
      return;
    }

    if (routeTrip) {
      velocity.current.copy(flightRef.current.velocity);
      acceleration.current.copy(flightRef.current.acceleration);
      applyCameraAngles(
        state.camera,
        yawRef.current,
        pitchRef.current,
        rollRef.current,
      );
      return;
    }

    if (
      mobileFlight &&
      (mobileTouchState.thrustX !== 0 ||
        mobileTouchState.thrustY !== 0 ||
        mobileTouchState.braking ||
        mobileTouchState.speedTier > 0)
    ) {
      markIdleOrbitUserActivity();
    }

    if (idleOrbitState.active && !onlineCraftActive()) {
      velocity.current.set(0, 0, 0);
      acceleration.current.set(0, 0, 0);
      flightRef.current.velocity.set(0, 0, 0);
      flightRef.current.speed = 0;
      flightRef.current.speedKmPerSec = 0;
      return;
    }

    const camera = state.camera;

    if (mobileFlight) {
      const ldx = mobileTouchState.lookDx;
      const ldy = mobileTouchState.lookDy;
      if (ldx !== 0 || ldy !== 0) {
        if (sixDofRef.current) {
          applySixDofLookDelta(
            ldx,
            ldy,
            MOBILE_LOOK_SENSITIVITY,
            orientation.current,
            yawRef,
            pitchRef,
            rollRef,
          );
        } else {
          applyScenicLookDelta(
            ldx,
            ldy,
            MOBILE_LOOK_SENSITIVITY,
            yawRef,
            pitchRef,
            rollRef.current,
          );
        }
        mobileTouchState.lookDx = 0;
        mobileTouchState.lookDy = 0;
        markFlightReticleActivity();
      }
    }

    if (embedFlight && (xEmbedTilt.x !== 0 || xEmbedTilt.y !== 0)) {
      const tiltStep = X_EMBED_TILT_RATE * dt;
      if (sixDofRef.current) {
        applySixDofLookDelta(
          xEmbedTilt.x,
          xEmbedTilt.y,
          tiltStep,
          orientation.current,
          yawRef,
          pitchRef,
          rollRef,
        );
      } else {
        applyScenicLookDelta(
          xEmbedTilt.x,
          xEmbedTilt.y,
          tiltStep,
          yawRef,
          pitchRef,
          rollRef.current,
        );
      }
    }

    if (
      isXEmbedMode() &&
      navigationActiveRef.current &&
      !mobileTouchState.enabled
    ) {
      let edgeX = 0;
      let edgeY = 0;
      if (embedPointerInside.current) {
        const rect = el.getBoundingClientRect();
        const edge = embedEdgeStrengths(
          embedPointer.current.x - rect.left,
          embedPointer.current.y - rect.top,
          rect.width,
          rect.height,
        );
        edgeX = edge.x;
        edgeY = edge.y;
      } else if (performance.now() < embedEdgeHold.current.until) {
        edgeX = embedEdgeHold.current.x;
        edgeY = embedEdgeHold.current.y;
      }
      if (edgeX !== 0 || edgeY !== 0) {
        const dx = edgeX * EMBED_EDGE_LOOK_PX * dt * 60;
        const dy = edgeY * EMBED_EDGE_LOOK_PX * dt * 60;
        if (sixDofRef.current) {
          applySixDofLookDelta(
            dx,
            dy,
            lookSensitivity(),
            orientation.current,
            yawRef,
            pitchRef,
            rollRef,
          );
        } else {
          applyScenicLookDelta(
            dx,
            dy,
            lookSensitivity(),
            yawRef,
            pitchRef,
            rollRef.current,
          );
        }
      }
    }

    if (sixDofRef.current) {
      localFlightAxes(
        orientation.current,
        forward.current,
        right.current,
        up.current,
      );
    } else {
      orientationFromEuler(
        orientation.current,
        yawRef.current,
        pitchRef.current,
        rollRef.current,
      );
      localFlightAxes(
        orientation.current,
        forward.current,
        right.current,
        up.current,
      );
    }

    // Manual flight keeps full boost / lightspeed / ludicrous near bodies
    // unless the approach governor flag is turned back on.
    const approachLimits = approachGovernorEnabled();

    // Earth regimes: space → atmosphere entry corridor → surface.
    const earthRegime = inFlightMode
      ? tickEarthFlightRegime(velocity.current, dt)
      : earthFlightRegimeState;
    const surfaceFlight =
      approachLimits &&
      inFlightMode &&
      earthRegime.regime === "surface" &&
      earthRegime.earthCenter !== null;
    const jetFlight =
      approachLimits && inFlightMode && earthInJetFlight(earthRegime.regime);

    if (surfaceFlight && sixDofRef.current) {
      blendOrientationToSurfaceHorizon(
        orientation.current,
        earthRegime.radial,
        forward.current,
        dt,
        2.8,
      );
      syncEulerFromOrientation(
        orientation.current,
        yawRef,
        pitchRef,
        rollRef,
      );
      localFlightAxes(
        orientation.current,
        forward.current,
        right.current,
        up.current,
      );
      earthSurfaceHorizonAxes(
        earthRegime.radial,
        forward.current,
        forward.current,
        right.current,
        up.current,
      );
    }

    // Touch input is merged into a copy so released controls don't stick.
    const k = mobileFlight && embedFlight
      ? new Set(keys.current)
      : pointerLocked || embedFlight
        ? keys.current
        : new Set<string>();
    if (mobileFlight) {
      if (mobileTouchState.braking) {
        k.add(" ");
      } else if (mobileTouchState.speedTier >= 2) {
        k.add("shift");
        k.add("w");
        k.add("f");
      } else if (mobileTouchState.speedTier >= 1) {
        k.add("shift");
        k.add("w");
      } else {
        if (mobileTouchState.thrustY > 0) k.add("w");
        if (mobileTouchState.thrustY < 0) k.add("s");
        if (mobileTouchState.thrustX > 0) k.add("d");
        if (mobileTouchState.thrustX < 0) k.add("a");
      }
    }

    const braking = k.has(" ");
    const lightspeedForward =
      inFlightMode &&
      !jetFlight &&
      !braking &&
      k.has("shift") &&
      k.has("w") &&
      !k.has("s");
    /** Ludicrous overdrive — Shift+W plus F (100× c on top of lightspeed). Space only. */
    const ludicrousBoost =
      lightspeedForward && k.has("f");
    const lightspeedBackward =
      inFlightMode &&
      !jetFlight &&
      !braking &&
      k.has("shift") &&
      k.has("s") &&
      !k.has("w") &&
      !k.has("f");
    const warpAttempted = lightspeedForward || lightspeedBackward;
    const approaching = tickApproachGovernor(velocity.current);
    tickEarthFlightRegime(velocity.current);
    const governorHot =
      approachLimits &&
      (approaching.dropWarp ||
        (Number.isFinite(approaching.maxClosingSpeed) &&
          approaching.closingSpeed > approaching.maxClosingSpeed));
    const earthBlocksWarp =
      approachLimits && earthRegimeBlocksWarp(earthFlightRegimeState.regime);
    const noseClosingOnBody =
      Boolean(approaching.bodyId) &&
      -(
        forward.current.x * approaching.nx +
        forward.current.y * approaching.ny +
        forward.current.z * approaching.nz
      ) > 0.08;
    if (!warpAttempted) {
      warpHoldOff.current = false;
    } else if (governorHot || earthBlocksWarp) {
      warpHoldOff.current = true;
    } else if (
      warpHoldOff.current &&
      !noseClosingOnBody &&
      !approaching.dropWarp &&
      !earthBlocksWarp
    ) {
      warpHoldOff.current = false;
    }
    const warpEngaged =
      warpAttempted && !warpHoldOff.current && !earthBlocksWarp;
    const onlineCraft = onlineCraftActive();

    // Orbit Online: F gated by warp fuel; 1× Shift+W never drains.
    // Autopilot / label travel ticks fuel in NavigationController — do not reset here.
    let onlineLudicrousMultiple = 1;
    if (onlineCraft) {
      if (inFlightMode) {
        onlineLudicrousMultiple = tickOnlineWarpFuel(
          dt,
          ludicrousBoost && !approaching.dropWarp,
        );
      } else {
        tickOnlineWarpFuel(dt, false);
      }
    }

    const vel = velocity.current;
    const accel = acceleration.current;
    const target = targetAccel.current;
    inputDir.current.set(0, 0, 0);

    let newSpeed = vel.length();
    let kmPerSec = unitsPerSecToKmPerSec(newSpeed);
    let intensity = 0;

    if (braking) {
      applyFullBrake(vel, accel, dt, travelSpeedRef.current);
      newSpeed = vel.length();
      kmPerSec = unitsPerSecToKmPerSec(newSpeed);
      intensity = THREE.MathUtils.lerp(
        lightspeedSpool.current,
        0,
        1 - Math.exp(-8 * dt),
      );
      lightspeedSpool.current = intensity;
      resetLightspeedState();
      flightRef.current.lightspeedActive = false;
      flightRef.current.lightspeedIntensity = 0;
    } else if (warpEngaged) {
      const axis = forward.current.clone();
      if (lightspeedBackward) axis.negate();

      const targetSpeed = ludicrousBoost
        ? onlineCraft
          ? LIGHTSPEED_MAX * onlineLudicrousMultiple
          : LUDICROUS_SPEED_MAX
        : LIGHTSPEED_MAX;
      const spoolRate =
        ludicrousBoost && (!onlineCraft || onlineLudicrousMultiple > 1.5)
          ? LUDICROUS_ACCEL
          : LIGHTSPEED_ACCEL;

      // Keep cruise speed while looking around; warp already steers along the nose.
      const speedAbs = vel.length();
      const nextSpeed = THREE.MathUtils.lerp(
        speedAbs,
        targetSpeed,
        1 - Math.exp(-spoolRate * dt),
      );
      vel.copy(axis).multiplyScalar(nextSpeed);
      accel.copy(axis).multiplyScalar(spoolRate * 0.02);

      newSpeed = nextSpeed;
      kmPerSec = unitsPerSecToKmPerSec(newSpeed);
      const onlineOverdrive =
        onlineCraft && ludicrousBoost && onlineLudicrousMultiple > 1.5;
      const classicOverdrive = !onlineCraft && ludicrousBoost;
      intensity =
        onlineOverdrive || classicOverdrive
          ? ludicrousIntensity(newSpeed)
          : lightspeedIntensity(newSpeed);
      lightspeedSpool.current = intensity;

      lightspeedState.active = true;
      lightspeedState.intensity = intensity;
      lightspeedState.ludicrous = onlineCraft
        ? onlineOverdrive &&
          onlineLudicrousMultiple >= 95 &&
          newSpeed >= LIGHTSPEED_MAX * 0.95
        : classicOverdrive && newSpeed >= LIGHTSPEED_MAX * 0.95;
      flightRef.current.lightspeedActive = true;
      flightRef.current.lightspeedIntensity = intensity;
    } else if (
      warpAttempted &&
      (warpHoldOff.current || earthBlocksWarp)
    ) {
      newSpeed = vel.length();
      kmPerSec = unitsPerSecToKmPerSec(newSpeed);
      intensity = THREE.MathUtils.lerp(
        lightspeedSpool.current,
        0,
        1 - Math.exp(-6 * dt),
      );
      lightspeedSpool.current = intensity;
      resetLightspeedState();
      flightRef.current.lightspeedActive = false;
      flightRef.current.lightspeedIntensity = intensity;
    } else {
      const craft = onlineCraft ? ONLINE_FLIGHT_FEEL : null;
      let responseRate = craft?.coastResponse ?? COAST_RESPONSE;
      const boost = travelSpeedRef.current;
      const shiftHeld = k.has("shift");
      const fHeld = k.has("f");
      const jetMax = jetFlight
        ? earthJetMaxSpeed(shiftHeld, fHeld)
        : 0;
      const surfaceScale = surfaceFlight && !jetFlight ? 0.22 : 1;
      const maxSpeed = jetFlight
        ? jetMax
        : BASE_MAX_SPEED * boost * (craft?.maxSpeed ?? 1) * surfaceScale;
      const maxThrust = jetFlight
        ? jetMax * 2.8
        : BASE_MAX_THRUST *
          Math.sqrt(boost) *
          (craft?.maxThrust ?? 1) *
          (surfaceFlight ? 0.55 : 1);

      if (k.has("w")) inputDir.current.add(forward.current);
      if (k.has("s")) inputDir.current.sub(forward.current);
      if (k.has("d")) inputDir.current.add(right.current);
      if (k.has("a")) inputDir.current.sub(right.current);
      // Surface climb: look up + W. Shift/F are jet speed multipliers in atmo.

      const hasInput = inputDir.current.lengthSq() > 0;

      if (hasInput) {
        inputDir.current.normalize().multiplyScalar(maxThrust);
        target.copy(inputDir.current);
        responseRate = craft?.thrustResponse ?? THRUST_RESPONSE;
      } else if (vel.lengthSq() > STOP_THRESHOLD * STOP_THRESHOLD) {
        applyCoastDrag(vel, accel, dt);
        if (jetFlight) {
          settleEarthJetSpeed(vel, dt, jetMax);
        }
        newSpeed = vel.length();
        kmPerSec = unitsPerSecToKmPerSec(newSpeed);
        intensity = THREE.MathUtils.lerp(
          lightspeedSpool.current,
          0,
          1 - Math.exp(-6 * dt),
        );
        lightspeedSpool.current = intensity;
        resetLightspeedState();
        flightRef.current.lightspeedActive = false;
        flightRef.current.lightspeedIntensity = 0;
        responseRate = 0;
      } else {
        target.set(0, 0, 0);
        vel.set(0, 0, 0);
      }

      if (responseRate > 0) {
        const blend = 1 - Math.exp(-responseRate * dt);
        accel.lerp(target, blend);
        vel.addScaledVector(accel, dt);

        newSpeed = vel.length();
        if (newSpeed > maxSpeed) {
          vel.multiplyScalar(maxSpeed / newSpeed);
          newSpeed = maxSpeed;
        }
        if (!hasInput && newSpeed < STOP_THRESHOLD) {
          vel.set(0, 0, 0);
          accel.set(0, 0, 0);
          newSpeed = 0;
        }

        kmPerSec = unitsPerSecToKmPerSec(newSpeed);
        intensity = THREE.MathUtils.lerp(
          lightspeedSpool.current,
          0,
          1 - Math.exp(-6 * dt),
        );
        lightspeedSpool.current = intensity;

        resetLightspeedState();
        flightRef.current.lightspeedActive = false;
        flightRef.current.lightspeedIntensity = 0;
      }
    }

    const governed = approachLimits && applyApproachSpeedGovernor(vel, dt);
    if (governed) {
      newSpeed = vel.length();
      kmPerSec = unitsPerSecToKmPerSec(newSpeed);
      if (warpAttempted) {
        intensity = THREE.MathUtils.lerp(
          lightspeedSpool.current,
          0,
          1 - Math.exp(-6 * dt),
        );
        lightspeedSpool.current = intensity;
        resetLightspeedState();
        flightRef.current.lightspeedActive = false;
        flightRef.current.lightspeedIntensity = intensity;
      }
    }

    if (approachLimits) {
      applyEarthAtmosphereEntry(vel, dt);
    } else {
      tickEarthFlightRegime(vel, dt);
    }
    newSpeed = vel.length();
    kmPerSec = unitsPerSecToKmPerSec(newSpeed);

    if (
      approachLimits &&
      warpAttempted &&
      (approachGovernorState.dropWarp ||
        earthFlightRegimeState.braking ||
        earthRegimeBlocksWarp(earthFlightRegimeState.regime))
    ) {
      warpHoldOff.current = true;
    }

    viewerPosition.addScaledVector(vel, dt);

    if (earthFlightRegimeState.earthCenter) {
      enforceEarthSurfaceFloor(
        earthFlightRegimeState.earthCenter,
        earthFlightRegimeState.radial,
        vel,
      );
      newSpeed = vel.length();
      kmPerSec = unitsPerSecToKmPerSec(newSpeed);
    }

    if (onlineCraft && inFlightMode) {
      const impact = resolveOnlineBodyCollision(vel, accel);
      const hazardImpact = resolveOnlineHazardCollision(vel, accel);
      if (impact.level === "impact" || hazardImpact.level === "impact") {
        newSpeed = vel.length();
        kmPerSec = unitsPerSecToKmPerSec(newSpeed);
        resetLightspeedState();
        lightspeedSpool.current = 0;
        intensity = 0;
        flightRef.current.lightspeedActive = false;
        flightRef.current.lightspeedIntensity = 0;
      }
    } else if (onlineCraft) {
      resetOnlineCollisionState();
      resetOnlineHazardCollisionState();
    }

    if (sixDofRef.current) {
      applyOrientationToCamera(camera, orientation.current);
    } else {
      applyCameraAngles(
        camera,
        yawRef.current,
        pitchRef.current,
        rollRef.current,
      );
    }

    const thrusting =
      (warpEngaged ||
        (braking && vel.lengthSq() > STOP_THRESHOLD * STOP_THRESHOLD) ||
        inputDir.current.lengthSq() > 0) &&
      (pointerLocked || mobileFlight || embedFlight);
    const targetThrottle = warpEngaged
      ? 0.5 + intensity * 0.5
      : thrusting
        ? Math.min(
            1,
            accel.length() /
              (BASE_MAX_THRUST * Math.sqrt(travelSpeedRef.current)),
          )
        : 0;
    throttleSmoothed.current = THREE.MathUtils.lerp(
      throttleSmoothed.current,
      targetThrottle,
      1 - Math.exp(-4 * dt),
    );

    flightRef.current.velocity.copy(vel);
    flightRef.current.acceleration.copy(accel);
    flightRef.current.thrusting = thrusting;
    flightRef.current.throttle = throttleSmoothed.current;
    flightRef.current.speed = newSpeed;
    flightRef.current.speedKmPerSec = kmPerSec;

    if (onlineCraft) {
      onlineFlightTelemetry.throttle = throttleSmoothed.current;
      onlineFlightTelemetry.roll = sixDofRef.current
        ? horizonBankFromOrientation(orientation.current)
        : rollRef.current;
      onlineFlightTelemetry.active = inFlightMode;
    }

    speedReport.current += dt;
    if (speedReport.current > 0.08) {
      setDisplaySpeedKmPerSec(kmPerSec);
      if (warpEngaged && newSpeed >= LIGHTSPEED_MAX * 0.95) {
        setDisplayLightspeedMultiple(lightspeedMultiple(newSpeed));
      } else {
        setDisplayLightspeedMultiple(0);
      }
      speedReport.current = 0;
    }

    lightspeedReport.current += dt;
    if (lightspeedReport.current > 0.05) {
      setLightspeedIntensity(intensity);
      setLightspeedActive(
        !warpHoldOff.current && (warpEngaged || intensity > 0.02),
      );
      lightspeedReport.current = 0;
    }

    const cam = camera as THREE.PerspectiveCamera;
    if ("fov" in cam) {
      const targetFov =
        warpEngaged || intensity > 0.02
          ? warpTargetFov(
              newSpeed,
              Boolean(
                ludicrousBoost &&
                  (!onlineCraft || onlineLudicrousMultiple > 1.5),
              ),
            )
          : onlineCraft
            ? ONLINE_FLIGHT_FEEL.baseFov
            : BASE_FOV;
      cam.fov = THREE.MathUtils.lerp(cam.fov, targetFov, 1 - Math.exp(-4 * dt));
      cam.updateProjectionMatrix();
    }
  }, RENDER_FRAME_PRIORITY.controls);

  return null;
}
