"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import {
  absoluteToCameraSpace,
  AU_PER_LEGACY_UNIT,
  getRenderClipPlanes,
  getFloatingOriginOffset,
  syncFloatingOrigin,
} from "@/lib/coordinates/frame";
import { getPlanet } from "@/data/planets";
import { RENDER_NEAR_AU } from "@/lib/trackableDisplay";
import { getTargetPosition } from "@/lib/targetPositions";
import { RENDER_FRAME_PRIORITY } from "@/lib/renderFramePriority";
import { viewerPosition } from "@/lib/viewerState";

const issCamDist = new THREE.Vector3();

export function FloatingOrigin({ children }: { children: React.ReactNode }) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame(({ camera }) => {
    syncFloatingOrigin();

    if (groupRef.current) {
      getFloatingOriginOffset(groupRef.current.position);
    }

    let closestDistAu: number | undefined;
    const issPos = getTargetPosition("iss");
    if (issPos) {
      const distAu = absoluteToCameraSpace(issPos, issCamDist).length();
      if (distAu < RENDER_NEAR_AU * 3) {
        closestDistAu = distAu;
      }
    }

    // Pull near clip in when skimming Earth so surface tiles aren't z-fought away.
    const earthPos = getTargetPosition("earth");
    if (earthPos) {
      const earthRadius = getPlanet("earth").radius;
      const clearanceUnits = Math.max(
        0.05,
        viewerPosition.distanceTo(earthPos) - earthRadius,
      );
      const clearanceAu = clearanceUnits * AU_PER_LEGACY_UNIT;
      if (clearanceAu < RENDER_NEAR_AU * 40) {
        closestDistAu =
          closestDistAu === undefined
            ? clearanceAu
            : Math.min(closestDistAu, clearanceAu);
      }
    }

    const cam = camera as THREE.PerspectiveCamera;
    if ("fov" in cam) {
      const { near, far } = getRenderClipPlanes(closestDistAu);
      if (cam.near !== near || cam.far !== far) {
        cam.near = near;
        cam.far = far;
        cam.updateProjectionMatrix();
      }
    }
  }, RENDER_FRAME_PRIORITY.origin);

  return <group ref={groupRef}>{children}</group>;
}
