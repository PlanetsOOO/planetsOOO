"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { KM_PER_UNIT } from "@/data/astronomy";
import { auToUnits } from "@/lib/astronomy/scale";
import { absoluteToRenderSpace } from "@/lib/coordinates/frame";
import { useExplorer } from "@/context/ExplorerContext";
import { createCircularSpriteMaterial } from "@/lib/materials/circularSprite";
import {
  FIELD_VISUALS,
  generateFieldMemberOffsets,
  type FieldVisual,
} from "@/lib/online/asteroidFields";
import { getOnlineOrbitDate } from "@/lib/online/orbitTime";
import { computeProximityLabel } from "@/lib/online/proximityLabel";
import { RENDER_FRAME_PRIORITY } from "@/lib/renderFramePriority";
import { ONLINE_TRACKABLES } from "@/lib/online/trackables";
import { viewerPosition } from "@/lib/viewerState";

const _centerAbsolute = new THREE.Vector3();
const _memberAbsolute = new THREE.Vector3();
const _memberRender = new THREE.Vector3();

function applyFieldCloudVisual(
  material: ReturnType<typeof createCircularSpriteMaterial>,
  points: THREE.Points,
  visible: boolean,
  opacity: number,
): void {
  points.visible = visible;
  material.uniforms.uOpacity.value = opacity * 0.5;
}

function writeFieldMemberPositions(
  attr: THREE.BufferAttribute,
  offsets: THREE.Vector3[],
): void {
  for (let m = 0; m < offsets.length; m += 1) {
    _memberAbsolute
      .copy(_centerAbsolute)
      .addScaledVector(offsets[m]!, auToUnits(1));
    absoluteToRenderSpace(_memberAbsolute, _memberRender);
    attr.setXYZ(m, _memberRender.x, _memberRender.y, _memberRender.z);
  }
  attr.needsUpdate = true;
}

/**
 * One field's decorative cloud — invisible until the player is within the
 * "fieldPocket" proximity range of its trackable; the trackable itself
 * (marker + label) already renders via `OnlineTrackables.tsx`.
 */
function FieldCloud({ field }: { field: FieldVisual }) {
  const pointsRef = useRef<THREE.Points>(null);
  const { showLabels } = useExplorer();
  const trackable = useMemo(
    () => ONLINE_TRACKABLES.find((t) => t.id === field.trackableId) ?? null,
    [field.trackableId],
  );
  const offsets = useMemo(() => generateFieldMemberOffsets(field), [field]);
  const positions = useMemo(
    () => new Float32Array(offsets.length * 3),
    [offsets.length],
  );

  const material = useMemo(() => {
    const mat = createCircularSpriteMaterial({ opacity: 0.5 });
    mat.uniforms.uSize.value = 3;
    return mat;
  }, []);

  useFrame(() => {
    const points = pointsRef.current;
    if (!points || !trackable) return;

    trackable.resolvePosition(getOnlineOrbitDate(), _centerAbsolute);
    const distanceKm = viewerPosition.distanceTo(_centerAbsolute) * KM_PER_UNIT;
    const proximity = computeProximityLabel(distanceKm, "fieldPocket");

    const visible = showLabels && proximity.visible;
    applyFieldCloudVisual(material, points, visible, proximity.opacity);
    if (visible) {
      const attr = points.geometry.getAttribute("position") as THREE.BufferAttribute;
      writeFieldMemberPositions(attr, offsets);
    }
  }, RENDER_FRAME_PRIORITY.overlays);

  useEffect(() => () => material.dispose(), [material]);

  if (!trackable) return null;

  return (
    <points ref={pointsRef} visible={false} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <primitive object={material} attach="material" />
    </points>
  );
}

/**
 * Orbit Online asteroid-field decorative clouds — fog-of-war: no cloud is
 * ever drawn beyond its field's own proximity range. See `asteroidFields.ts`.
 */
export function OnlineAsteroidFields() {
  return (
    <>
      {FIELD_VISUALS.map((field) => (
        <FieldCloud key={field.trackableId} field={field} />
      ))}
    </>
  );
}
