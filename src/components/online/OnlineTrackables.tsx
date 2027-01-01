"use client";

import { useEffect, useMemo, useRef } from "react";
import { Html } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useExplorer } from "@/context/ExplorerContext";
import { KM_PER_UNIT } from "@/data/astronomy";
import { absoluteToRenderSpace } from "@/lib/coordinates/frame";
import { createCircularSpriteMaterial } from "@/lib/materials/circularSprite";
import { computeProximityLabel } from "@/lib/online/proximityLabel";
import { getOnlineOrbitDate } from "@/lib/online/orbitTime";
import { ONLINE_TRACKABLES, type OnlineTrackable } from "@/lib/online/trackables";
import { RENDER_FRAME_PRIORITY } from "@/lib/renderFramePriority";
import { viewerPosition } from "@/lib/viewerState";

const _absolute = new THREE.Vector3();
const _worldPos = new THREE.Vector3();
const _ndc = new THREE.Vector3();

function inViewNdc(ndc: THREE.Vector3): boolean {
  return (
    ndc.z >= -1 &&
    ndc.z <= 1 &&
    ndc.x >= -1 &&
    ndc.x <= 1 &&
    ndc.y >= -1 &&
    ndc.y <= 1
  );
}

function applyTrackableMarkerVisual(
  material: ReturnType<typeof createCircularSpriteMaterial>,
  points: THREE.Points,
  visible: boolean,
  opacity: number,
): void {
  points.visible = visible;
  material.uniforms.uOpacity.value = opacity * 0.85;
}

/** One demo trackable — point-sprite marker + proximity-faded label, both gated by range. */
function TrackableMarker({ trackable }: { trackable: OnlineTrackable }) {
  const groupRef = useRef<THREE.Group>(null);
  const pointsRef = useRef<THREE.Points>(null);
  const htmlRootRef = useRef<HTMLDivElement>(null);
  const { showLabels } = useExplorer();
  const { camera } = useThree();

  const material = useMemo(
    () => createCircularSpriteMaterial({ opacity: 0.85, additive: true }),
    [],
  );

  useFrame(() => {
    const group = groupRef.current;
    const points = pointsRef.current;
    const htmlRoot = htmlRootRef.current;
    if (!group || !points || !htmlRoot) return;

    const date = getOnlineOrbitDate();
    trackable.resolvePosition(date, _absolute);
    const distanceKm = viewerPosition.distanceTo(_absolute) * KM_PER_UNIT;
    const proximity = computeProximityLabel(distanceKm, trackable.bodyClass);

    absoluteToRenderSpace(_absolute, group.position);
    group.getWorldPosition(_worldPos);
    camera.updateMatrixWorld(true);
    _ndc.copy(_worldPos).project(camera);
    const onScreen = inViewNdc(_ndc);

    const markerVisible = showLabels && proximity.visible && onScreen;
    applyTrackableMarkerVisual(material, points, markerVisible, proximity.opacity);

    htmlRoot.style.display = markerVisible ? "block" : "none";
    htmlRoot.style.opacity = String(proximity.opacity);
  }, RENDER_FRAME_PRIORITY.overlays);

  useEffect(() => () => material.dispose(), [material]);

  return (
    <group ref={groupRef}>
      <points ref={pointsRef} visible={false} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[new Float32Array([0, 0, 0]), 3]}
          />
        </bufferGeometry>
        <primitive object={material} attach="material" />
      </points>
      <Html
        center
        zIndexRange={[20, 0]}
        style={{ pointerEvents: "none", userSelect: "none" }}
      >
        <div
          ref={htmlRootRef}
          style={{ display: "none", transition: "opacity 300ms ease-out" }}
        >
          <span
            className="font-mono text-[9px] tracking-[0.2em] uppercase whitespace-nowrap text-amber-200/70"
            style={{ textShadow: "0 0 5px rgba(0,0,0,0.5)" }}
          >
            {trackable.name}
          </span>
        </div>
      </Html>
    </group>
  );
}

/** Orbit Online proximity trackables — truth + game catalog, see trackables.ts header. */
export function OnlineTrackables() {
  return (
    <>
      {ONLINE_TRACKABLES.map((trackable) => (
        <TrackableMarker key={trackable.id} trackable={trackable} />
      ))}
    </>
  );
}
