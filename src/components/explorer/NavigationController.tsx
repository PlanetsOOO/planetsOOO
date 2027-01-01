"use client";

import { useRef, useEffect } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { unitsPerSecToKmPerSec } from "@/data/astronomy";
import { ISS_ORBIT_SHOWCASE_RADIUS } from "@/data/iss";
import { isIssTarget, isMoonTarget, type NavTargetId } from "@/data/navigationTargets";
import { maintainIssFocusStandoff } from "@/lib/issFocusView";
import { captureTrackableOrbitFrame } from "@/lib/trackableOrbit";
import {
  activateTrackableFocus,
} from "@/lib/trackableFocusState";
import { useExplorer } from "@/context/ExplorerContext";
import { resolveNavTargetHeliocentric, resolveNavTargetPlanetConfig, resolveNavTargetRadius } from "@/lib/navTargetBody";
import {
  applyAutopilotThrust,
  BASE_MAX_SPEED,
  steerToward,
  STOP_THRESHOLD,
} from "@/lib/flightPhysics";
import type { FlightState } from "@/hooks/useFlightState";
import { inputKeys } from "@/lib/inputState";
import {
  BASE_FOV,
  LIGHTSPEED_MAX,
  LUDICROUS_SPEED_MULTIPLIER,
  lightspeedIntensity,
  lightspeedMultiple,
  lightspeedTargetFov,
  ludicrousIntensity,
  ludicrousTargetFov,
} from "@/lib/lightspeed";
import {
  tickOnlineAutopilotWarpFuel,
  tickOnlineWarpFuel,
} from "@/lib/online/warpFuel";
import { isOnlineMode } from "@/lib/screensaverConfig";
import { ONLINE_FLIGHT_FEEL } from "@/lib/online/flightFeel";
import { getHeliocentricPosition } from "@/lib/astronomy/ephemeris";
import { captureOrbitFrame } from "@/lib/bodyOrbit";
import {
  activateIdleOrbit,
  idleOrbitState,
} from "@/lib/idleOrbitState";
import {
  applyCameraAngles,
  AUTO_NAV_WARP_DISTANCE,
  getApproachPositionForTarget,
  getArrivalDistanceForTarget,
} from "@/lib/navigation";
import {
  resolveIssFocusActive,
  syncIssFocusLock,
} from "@/lib/issFocusLock";
import {
  resolveMoonFocusActive,
  syncMoonFocusLock,
} from "@/lib/moonFocusLock";
import { getSimulationDate } from "@/lib/simulationTime";
import { getTargetPosition, setTargetPosition } from "@/lib/targetPositions";
import { lightspeedState, resetLightspeedState } from "@/lib/warpState";
import { viewerPosition } from "@/lib/viewerState";
import {
  beginDiscoveryOrbitPhase,
  beginDiscoveryTransitLock,
  captureDiscoveryPlanetOrbit,
  discoveryAutopilotState,
  getDiscoveryDesiredPosition,
  getDiscoveryStandoffUnits,
  markDiscoveryDeparture,
} from "@/lib/discoveryAutopilot";
import {
  beginRouteObserve,
  beginRouteTransitLock,
  getRouteDesiredPosition,
  markRouteDeparture,
  routeTourState,
} from "@/lib/routeTour";
import {
  SCENIC_APPROACH_MIN_SPEED,
  SCENIC_APPROACH_ZONE_SCALE,
  SCENIC_MAX_LIGHTSPEED_MULTIPLIER,
  scenicLightspeedMultiple,
  scenicTransitApproachEase,
  scenicTransitDepartEase,
  scenicTransitEtaSec,
  scenicTransitSpeed,
  scenicTransitSpeedEnvelope,
} from "@/lib/scenicTransit";
import { RENDER_FRAME_PRIORITY } from "@/lib/renderFramePriority";

const ARRIVAL_SPEED = BASE_MAX_SPEED * 4;

const fallbackPos = new THREE.Vector3();

function resolveTargetPosition(navTargetId: NavTargetId) {
  const live = getTargetPosition(navTargetId);
  if (live) return live;
  const resolved = resolveNavTargetHeliocentric(navTargetId, fallbackPos);
  if (resolved) return resolved;
  return fallbackPos;
}

interface NavigationControllerProps {
  flightRef: React.MutableRefObject<FlightState>;
  yawRef: React.MutableRefObject<number>;
  pitchRef: React.MutableRefObject<number>;
  rollRef: React.MutableRefObject<number>;
}

export function NavigationController({
  flightRef,
  yawRef,
  pitchRef,
  rollRef,
}: NavigationControllerProps) {
  const { camera } = useThree();
  const {
    autoNavigating,
    navTargetId,
    routeActive,
    routeLegIndex,
    routeWaypoints,
    travelSpeed,
    clearAutoNavigation,
    endAutopilotTransit,
    advanceRouteLeg,
    setDisplaySpeedKmPerSec,
    setDisplayLightspeedMultiple,
    setLightspeedIntensity,
    setLightspeedActive,
  } = useExplorer();

  const velocity = useRef(new THREE.Vector3());
  const acceleration = useRef(new THREE.Vector3());
  const desiredPos = useRef(new THREE.Vector3());
  const thrustDir = useRef(new THREE.Vector3());
  const travelSpeedRef = useRef(travelSpeed);
  const legKey = useRef("");

  useEffect(() => {
    travelSpeedRef.current = travelSpeed;
  }, [travelSpeed]);

  useFrame((_, delta) => {
    syncMoonFocusLock(
      resolveMoonFocusActive({ navTargetId, autoNavigating, routeActive }),
      getSimulationDate(),
    );
    syncIssFocusLock(
      resolveIssFocusActive({ navTargetId, autoNavigating, routeActive }),
      getSimulationDate(),
    );

    if (!autoNavigating || !navTargetId) {
      return;
    }

    // Discovery scenic owns orbit/departure — do not fall through to manual warp
    // thrust while React autoNavigating lags one frame after scenic arrival.
    if (
      discoveryAutopilotState.active &&
      (discoveryAutopilotState.phase === "orbit" ||
        discoveryAutopilotState.phase === "depart")
    ) {
      return;
    }

    const legMarker = discoveryAutopilotState.active
      ? `discovery:${discoveryAutopilotState.currentTargetId}`
      : `${routeLegIndex}:${navTargetId}`;
    if (legKey.current !== legMarker) {
      velocity.current.set(0, 0, 0);
      acceleration.current.set(0, 0, 0);
      legKey.current = legMarker;
    }

    const absolutePos = resolveTargetPosition(navTargetId);
    if (!absolutePos) {
      return;
    }

    const planetConfig = resolveNavTargetPlanetConfig(navTargetId);
    const arrivalDist = getArrivalDistanceForTarget(navTargetId, planetConfig);
    const standoffUnits = getDiscoveryStandoffUnits(navTargetId, planetConfig);

    const discoveryTransit =
      discoveryAutopilotState.active &&
      discoveryAutopilotState.phase === "transit";
    const routeTransit =
      routeActive && !routeTourState.observing && autoNavigating;
    const scenicTransit = discoveryTransit || routeTransit;

    if (discoveryTransit && discoveryAutopilotState.alignmentMs <= 0) {
      markDiscoveryDeparture();
    }
    if (routeTransit && routeTourState.alignmentMs <= 0) {
      markRouteDeparture();
    }

    const alignmentMs = discoveryTransit
      ? discoveryAutopilotState.alignmentMs
      : routeTourState.alignmentMs;

    if (discoveryTransit && !discoveryAutopilotState.approachLocked && alignmentMs > 0) {
      beginDiscoveryTransitLock(
        navTargetId,
        absolutePos,
        viewerPosition,
        planetConfig,
      );
    }
    if (routeTransit && !routeTourState.approachLocked && alignmentMs > 0) {
      beginRouteTransitLock(
        navTargetId,
        absolutePos,
        viewerPosition,
        planetConfig,
      );
    }

    desiredPos.current.copy(
      discoveryTransit
        ? getDiscoveryDesiredPosition(
            navTargetId,
            absolutePos,
            viewerPosition,
            planetConfig,
            desiredPos.current,
            {
              yaw: yawRef.current,
              pitch: pitchRef.current,
              roll: rollRef.current,
            },
          )
        : routeTransit
          ? getRouteDesiredPosition(
              navTargetId,
              absolutePos,
              viewerPosition,
              planetConfig,
            )
          : getApproachPositionForTarget(
              navTargetId,
              absolutePos,
              viewerPosition,
              planetConfig,
              desiredPos.current,
              {
                yaw: yawRef.current,
                pitch: pitchRef.current,
                roll: rollRef.current,
              },
            ),
    );

    const dt = Math.min(delta, 0.05);

    thrustDir.current.subVectors(desiredPos.current, viewerPosition);
    const dist = thrustDir.current.length();
    const distToBody = viewerPosition.distanceTo(absolutePos);

    if (!routeActive || scenicTransit) {
      if (!discoveryTransit && !routeTransit) {
        steerToward(
          yawRef,
          pitchRef,
          viewerPosition,
          absolutePos,
          dt,
          2.8,
        );
      }
    }

    if (discoveryTransit || routeTransit) {
      // Orbit Online: true fuel-gated cruise (no scenic ETA ultra-warp).
      if (isOnlineMode()) {
        const elapsedSec =
          alignmentMs > 0 ? (Date.now() - alignmentMs) / 1000 : 0;
        const approach = scenicTransitApproachEase(distToBody, standoffUnits);
        const depart = scenicTransitDepartEase(elapsedSec, 2.8);
        const envelope = Math.max(
          SCENIC_APPROACH_MIN_SPEED,
          depart * approach,
        );
        const wantLudicrous =
          distToBody > AUTO_NAV_WARP_DISTANCE || dist > AUTO_NAV_WARP_DISTANCE;
        // Cruise ludicrous while far; after fuel empties, recharge at 1× then auto-burst again.
        const requestCycle = wantLudicrous && envelope > 0.22;
        const maxMult = tickOnlineAutopilotWarpFuel(dt, requestCycle);
        const cruise = LIGHTSPEED_MAX * Math.max(1, maxMult);
        const speed = cruise * envelope;

        const inApproachZone =
          distToBody <= standoffUnits * SCENIC_APPROACH_ZONE_SCALE;
        const arrivalThreshold = Math.max(standoffUnits * 0.06, 0.12);

        let move = 0;
        if (dist > 1e-6) {
          const dir = thrustDir.current.multiplyScalar(1 / dist);
          move = Math.min(dist, speed * dt);
          viewerPosition.addScaledVector(dir, move);
          velocity.current.copy(dir).multiplyScalar(speed);
        }

        const multiple = lightspeedMultiple(speed);
        const ludicrous =
          multiple >= LUDICROUS_SPEED_MULTIPLIER * 0.95;
        const intensity = ludicrous
          ? ludicrousIntensity(speed)
          : lightspeedIntensity(speed);
        const warpVisual = multiple >= 0.95;

        setDisplayLightspeedMultiple(warpVisual ? multiple : 0);
        lightspeedState.active = warpVisual;
        lightspeedState.intensity = intensity;
        lightspeedState.ludicrous = ludicrous;

        flightRef.current.velocity.copy(velocity.current);
        flightRef.current.acceleration.set(0, 0, 0);
        flightRef.current.thrusting = move > 0;
        flightRef.current.throttle = warpVisual ? 0.5 + intensity * 0.5 : 0.35;
        flightRef.current.speed = speed;
        flightRef.current.speedKmPerSec = unitsPerSecToKmPerSec(speed);
        flightRef.current.lightspeedActive = warpVisual;
        flightRef.current.lightspeedIntensity = intensity;

        setLightspeedIntensity(intensity);
        setLightspeedActive(warpVisual);
        setDisplaySpeedKmPerSec(flightRef.current.speedKmPerSec);

        steerToward(
          yawRef,
          pitchRef,
          viewerPosition,
          absolutePos,
          dt,
          2.2,
        );

        if (isIssTarget(navTargetId)) {
          maintainIssFocusStandoff(
            absolutePos,
            viewerPosition,
            yawRef.current,
            pitchRef.current,
            rollRef.current,
            undefined,
            inApproachZone ? 0.22 : 0,
          );
        }

        applyCameraAngles(
          camera,
          yawRef.current,
          pitchRef.current,
          rollRef.current,
        );

        const cam = camera as THREE.PerspectiveCamera;
        if ("fov" in cam) {
          const targetFov =
            warpVisual && intensity > 0.02
              ? ludicrous
                ? ludicrousTargetFov(intensity)
                : lightspeedTargetFov(intensity)
              : ONLINE_FLIGHT_FEEL.baseFov;
          cam.fov = THREE.MathUtils.lerp(
            cam.fov,
            targetFov,
            1 - Math.exp(-3 * dt),
          );
          cam.updateProjectionMatrix();
        }

        // Arrive only by distance — never force ETA teleport / ultra catch-up.
        if (dist <= arrivalThreshold) {
          viewerPosition.copy(desiredPos.current);
          velocity.current.set(0, 0, 0);
          flightRef.current.velocity.set(0, 0, 0);
          flightRef.current.speed = 0;
          flightRef.current.speedKmPerSec = 0;
          tickOnlineWarpFuel(dt, false);
          resetLightspeedState();
          setLightspeedIntensity(0);
          setLightspeedActive(false);
          setDisplaySpeedKmPerSec(0);
          setDisplayLightspeedMultiple(0);

          if (discoveryAutopilotState.active && !routeActive && navTargetId) {
            beginDiscoveryOrbitPhase();
            endAutopilotTransit();
            return;
          }

          if (routeActive && navTargetId) {
            if (isIssTarget(navTargetId)) {
              captureTrackableOrbitFrame(
                viewerPosition,
                absolutePos,
                ISS_ORBIT_SHOWCASE_RADIUS,
                idleOrbitState.frame,
              );
            } else {
              captureOrbitFrame(
                viewerPosition,
                absolutePos,
                resolveNavTargetRadius(navTargetId),
                idleOrbitState.frame,
              );
            }
            captureDiscoveryPlanetOrbit(idleOrbitState.frame, 0);
            beginRouteObserve(
              navTargetId,
              routeWaypoints[routeLegIndex + 1] ?? null,
            );
            endAutopilotTransit();
            return;
          }
        }

        return;
      }

      const searchFocusTransit =
        discoveryTransit && discoveryAutopilotState.searchFocusLocked;
      const transitEtaSec = scenicTransitEtaSec(searchFocusTransit);
      const elapsedSec =
        alignmentMs > 0 ? (Date.now() - alignmentMs) / 1000 : 0;
      const envelope = scenicTransitSpeedEnvelope(
        distToBody,
        standoffUnits,
        elapsedSec,
        { searchFocus: searchFocusTransit },
      );
      const speed =
        scenicTransitSpeed(dist, alignmentMs, Date.now(), transitEtaSec) *
        envelope;
      const multiple = scenicLightspeedMultiple(speed);
      setDisplayLightspeedMultiple(multiple >= 1 ? multiple : 0);

      const inApproachZone =
        distToBody <= standoffUnits * SCENIC_APPROACH_ZONE_SCALE;
      const arrivalThreshold = Math.max(standoffUnits * 0.06, 0.12);
      const coastingToOrbit =
        inApproachZone && dist <= standoffUnits * 0.68;

      let move = 0;
      if (!coastingToOrbit && dist > 1e-6) {
        const dir = thrustDir.current.multiplyScalar(1 / dist);
        move = Math.min(dist, speed * dt);
        viewerPosition.addScaledVector(dir, move);
        velocity.current.copy(dir).multiplyScalar(move / Math.max(dt, 1e-6));
      }

      if (inApproachZone && dist > 1e-6) {
        const approachSettle = (1 - envelope) * dt * 1.25;
        if (approachSettle > 0.001) {
          viewerPosition.lerp(
            desiredPos.current,
            Math.min(0.09, approachSettle),
          );
        }
        if (coastingToOrbit) {
          const coastSpeed = Math.max(speed * envelope * 0.68, dist * 0.28);
          velocity.current.copy(thrustDir.current.normalize()).multiplyScalar(
            coastSpeed,
          );
        }
      }

      const transitProgress = THREE.MathUtils.clamp(
        elapsedSec / transitEtaSec,
        0,
        1,
      );
      const approachProgress = inApproachZone
        ? 1 -
          THREE.MathUtils.clamp(
            (distToBody - standoffUnits * 0.95) /
              (standoffUnits * (SCENIC_APPROACH_ZONE_SCALE - 0.95)),
            0,
            1,
          )
        : 0;
      steerToward(
        yawRef,
        pitchRef,
        viewerPosition,
        absolutePos,
        dt,
        1.35 + transitProgress * 0.5 - approachProgress * 1.2,
      );

      if (isIssTarget(navTargetId)) {
        maintainIssFocusStandoff(
          absolutePos,
          viewerPosition,
          yawRef.current,
          pitchRef.current,
          rollRef.current,
          undefined,
          inApproachZone ? 0.22 : 0,
        );
      }

      const intensity = Math.min(
        1,
        multiple / SCENIC_MAX_LIGHTSPEED_MULTIPLIER,
      );
      const warpVisual = multiple >= 1;
      lightspeedState.active = warpVisual;
      lightspeedState.intensity = warpVisual ? intensity : 0;
      lightspeedState.ludicrous =
        isOnlineMode() &&
        multiple >= LUDICROUS_SPEED_MULTIPLIER * 0.95;

      flightRef.current.velocity.copy(velocity.current);
      flightRef.current.acceleration.set(0, 0, 0);
      flightRef.current.thrusting = move > 0;
      flightRef.current.throttle = warpVisual ? 0.5 + intensity * 0.5 : 0.35;
      flightRef.current.speed = velocity.current.length();
      flightRef.current.speedKmPerSec = unitsPerSecToKmPerSec(
        flightRef.current.speed,
      );
      flightRef.current.lightspeedActive = warpVisual;
      flightRef.current.lightspeedIntensity = warpVisual ? intensity : 0;

      setLightspeedIntensity(warpVisual ? intensity : 0);
      setLightspeedActive(warpVisual);
      setDisplaySpeedKmPerSec(flightRef.current.speedKmPerSec);

      applyCameraAngles(
        camera,
        yawRef.current,
        pitchRef.current,
        rollRef.current,
      );

      const cam = camera as THREE.PerspectiveCamera;
      if ("fov" in cam) {
        const targetFov =
          warpVisual && intensity > 0.02
            ? lightspeedTargetFov(intensity)
            : BASE_FOV;
        cam.fov = THREE.MathUtils.lerp(
          cam.fov,
          targetFov,
          1 - Math.exp(-3 * dt),
        );
        cam.updateProjectionMatrix();
      }

      const arrived =
        dist <= arrivalThreshold ||
        (coastingToOrbit &&
          envelope <= SCENIC_APPROACH_MIN_SPEED * 1.2) ||
        elapsedSec >= transitEtaSec + (searchFocusTransit ? 2 : 12);

      if (arrived) {
        const settleBlend = 1 - Math.exp(-2.8 * dt);
        viewerPosition.lerp(desiredPos.current, settleBlend);
        velocity.current.multiplyScalar(1 - settleBlend);
        flightRef.current.velocity.copy(velocity.current);
        flightRef.current.speed = velocity.current.length();
        flightRef.current.speedKmPerSec = unitsPerSecToKmPerSec(
          flightRef.current.speed,
        );
        setDisplaySpeedKmPerSec(flightRef.current.speedKmPerSec);
        const settleMultiple = scenicLightspeedMultiple(flightRef.current.speed);
        setDisplayLightspeedMultiple(settleMultiple >= 1 ? settleMultiple : 0);

        if (viewerPosition.distanceTo(desiredPos.current) > arrivalThreshold * 0.5) {
          return;
        }
        viewerPosition.copy(desiredPos.current);
        if (isIssTarget(navTargetId)) {
          maintainIssFocusStandoff(
            absolutePos,
            viewerPosition,
            yawRef.current,
            pitchRef.current,
            rollRef.current,
          );
        }
        velocity.current.set(0, 0, 0);
        flightRef.current.velocity.set(0, 0, 0);
        flightRef.current.speed = 0;
        flightRef.current.speedKmPerSec = 0;
        resetLightspeedState();
        setLightspeedIntensity(0);
        setLightspeedActive(false);
        setDisplaySpeedKmPerSec(0);
        setDisplayLightspeedMultiple(0);

        if (discoveryAutopilotState.active && !routeActive && navTargetId) {
          beginDiscoveryOrbitPhase();
          endAutopilotTransit();
          return;
        }

        if (routeActive && navTargetId) {
          if (isIssTarget(navTargetId)) {
            captureTrackableOrbitFrame(
              viewerPosition,
              absolutePos,
              ISS_ORBIT_SHOWCASE_RADIUS,
              idleOrbitState.frame,
            );
          } else {
            captureOrbitFrame(
              viewerPosition,
              absolutePos,
              resolveNavTargetRadius(navTargetId),
              idleOrbitState.frame,
            );
          }
          captureDiscoveryPlanetOrbit(idleOrbitState.frame, 0);
          beginRouteObserve(
            navTargetId,
            routeWaypoints[routeLegIndex + 1] ?? null,
          );
          endAutopilotTransit();
          return;
        }

        if (isIssTarget(navTargetId)) {
          captureTrackableOrbitFrame(
            viewerPosition,
            absolutePos,
            ISS_ORBIT_SHOWCASE_RADIUS,
            idleOrbitState.frame,
          );
          activateTrackableFocus(navTargetId, idleOrbitState.frame, 0);
          idleOrbitState.active = false;
          endAutopilotTransit();
          return;
        }
      }
      return;
    }

    setDisplayLightspeedMultiple(0);

    const shiftBoost = inputKeys.has("shift");
    const effectiveTravelSpeed = travelSpeedRef.current;
    const useLightspeed = shiftBoost || distToBody > AUTO_NAV_WARP_DISTANCE;

    const useThrustPath = dist > arrivalDist * 0.35;

    if (useThrustPath) {
      if (useLightspeed) {
        const dir = thrustDir.current.clone().normalize();
        const speed = isOnlineMode()
          ? (() => {
              const wantLudicrous =
                distToBody > AUTO_NAV_WARP_DISTANCE ||
                dist > AUTO_NAV_WARP_DISTANCE;
              const maxMult = tickOnlineAutopilotWarpFuel(dt, wantLudicrous);
              return LIGHTSPEED_MAX * Math.max(1, maxMult);
            })()
          : LIGHTSPEED_MAX;
        const move = Math.min(dist, speed * dt);
        viewerPosition.addScaledVector(dir, move);
        velocity.current.copy(dir).multiplyScalar(speed);
        acceleration.current.set(0, 0, 0);

        const multiple = lightspeedMultiple(speed);
        const ludicrous =
          isOnlineMode() && multiple >= LUDICROUS_SPEED_MULTIPLIER * 0.95;
        const intensity = ludicrous
          ? ludicrousIntensity(speed)
          : lightspeedIntensity(speed);
        setDisplayLightspeedMultiple(multiple >= 0.95 ? multiple : 0);
        lightspeedState.active = true;
        lightspeedState.intensity = intensity;
        lightspeedState.ludicrous = ludicrous;

        flightRef.current.velocity.copy(velocity.current);
        flightRef.current.acceleration.set(0, 0, 0);
        flightRef.current.thrusting = move > 0;
        flightRef.current.throttle = 0.5 + intensity * 0.5;
        flightRef.current.speed = speed;
        flightRef.current.speedKmPerSec = unitsPerSecToKmPerSec(speed);
        flightRef.current.lightspeedActive = true;
        flightRef.current.lightspeedIntensity = intensity;

        setLightspeedIntensity(intensity);
        setLightspeedActive(true);
        setDisplaySpeedKmPerSec(flightRef.current.speedKmPerSec);
      } else {
        const result = applyAutopilotThrust(
          velocity.current,
          acceleration.current,
          thrustDir.current,
          dt,
          effectiveTravelSpeed,
          false,
        );

        viewerPosition.addScaledVector(velocity.current, dt);

        flightRef.current.velocity.copy(velocity.current);
        flightRef.current.acceleration.copy(acceleration.current);
        flightRef.current.thrusting = result.thrusting;
        flightRef.current.throttle = result.throttle;
        flightRef.current.speed = result.speed;
        flightRef.current.speedKmPerSec = unitsPerSecToKmPerSec(result.speed);
        flightRef.current.lightspeedActive = false;
        flightRef.current.lightspeedIntensity = 0;

        resetLightspeedState();
        setLightspeedIntensity(0);
        setLightspeedActive(false);
        setDisplaySpeedKmPerSec(flightRef.current.speedKmPerSec);
      }
    } else {
      velocity.current.multiplyScalar(1 - Math.exp(-8 * dt));
      if (velocity.current.length() < STOP_THRESHOLD) {
        velocity.current.set(0, 0, 0);
      }
      viewerPosition.addScaledVector(velocity.current, dt);
      flightRef.current.velocity.copy(velocity.current);
      flightRef.current.speed = velocity.current.length();
      flightRef.current.speedKmPerSec = unitsPerSecToKmPerSec(
        flightRef.current.speed,
      );
    }

    applyCameraAngles(
      camera,
      yawRef.current,
      pitchRef.current,
      rollRef.current,
    );

    const cam = camera as THREE.PerspectiveCamera;
    if ("fov" in cam) {
      const intensity = flightRef.current.lightspeedIntensity;
      const targetFov =
        intensity > 0.02
          ? lightspeedTargetFov(intensity)
          : BASE_FOV;
      cam.fov = THREE.MathUtils.lerp(
        cam.fov,
        targetFov,
        1 - Math.exp(-4 * dt),
      );
      cam.updateProjectionMatrix();
    }

    const routeArrived =
      dist < arrivalDist * 1.05 &&
      velocity.current.length() < ARRIVAL_SPEED;
    const normalArrived =
      dist < arrivalDist &&
      velocity.current.length() < ARRIVAL_SPEED;

    if (routeArrived || normalArrived) {
      viewerPosition.copy(desiredPos.current);
      velocity.current.set(0, 0, 0);
      acceleration.current.set(0, 0, 0);
      flightRef.current.velocity.copy(velocity.current);
      flightRef.current.thrusting = false;
      flightRef.current.throttle = 0;
      flightRef.current.speed = velocity.current.length();
      flightRef.current.speedKmPerSec = unitsPerSecToKmPerSec(
        flightRef.current.speed,
      );
      resetLightspeedState();
      setLightspeedIntensity(0);
      setLightspeedActive(false);
      setDisplaySpeedKmPerSec(flightRef.current.speedKmPerSec);
      setDisplayLightspeedMultiple(0);

      if (!routeActive && navTargetId) {
        if (isOnlineMode()) {
          idleOrbitState.active = false;
        } else if (isIssTarget(navTargetId)) {
          captureTrackableOrbitFrame(
            viewerPosition,
            absolutePos,
            ISS_ORBIT_SHOWCASE_RADIUS,
            idleOrbitState.frame,
          );
          idleOrbitState.phase = 0;
          activateTrackableFocus(navTargetId, idleOrbitState.frame, 0);
          idleOrbitState.active = false;
        } else {
          captureOrbitFrame(
            viewerPosition,
            absolutePos,
            resolveNavTargetRadius(navTargetId),
            idleOrbitState.frame,
          );
          idleOrbitState.phase = 0;
          captureDiscoveryPlanetOrbit(idleOrbitState.frame, 0);
          if (!isMoonTarget(navTargetId)) {
            activateIdleOrbit(navTargetId);
            idleOrbitState.active = true;
          } else {
            idleOrbitState.active = false;
          }
        }
      }

      if (routeActive) {
        advanceRouteLeg();
      } else {
        clearAutoNavigation();
      }
    }
  }, RENDER_FRAME_PRIORITY.controls);

  return null;
}
