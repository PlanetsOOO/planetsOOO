"use client";

import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { getPlanet } from "@/data/planets";
import { assetUrl } from "@/lib/assetUrl";
import { absoluteToRenderSpace } from "@/lib/coordinates/frame";
import { earthFlightRegimeState } from "@/lib/earth/earthFlightRegime";
import { RENDER_FRAME_PRIORITY } from "@/lib/renderFramePriority";
import { getTargetPosition } from "@/lib/targetPositions";

const earthAbs = new THREE.Vector3();
const renderPos = new THREE.Vector3();

/**
 * Sparse clouds weighted by `earthFlightRegimeState.atmoBlend`.
 * Peaks under the entry veil; eases down as surface landscape takes over.
 */
export function EarthCloudDeck() {
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.MeshStandardMaterial>(null);
  const radius = getPlanet("earth").radius;
  const clouds = useTexture(assetUrl("/textures/2k_earth_clouds.jpg"));

  useEffect(() => {
    clouds.wrapS = clouds.wrapT = THREE.RepeatWrapping;
    clouds.colorSpace = THREE.SRGBColorSpace;
    clouds.anisotropy = 4;
  }, [clouds]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    const mat = matRef.current;
    if (!mesh || !mat) return;

    const earth = getTargetPosition("earth");
    const targetOpacity = THREE.MathUtils.clamp(
      earthFlightRegimeState.atmoBlend * 0.34,
      0,
      0.34,
    );

    mat.opacity = THREE.MathUtils.lerp(
      mat.opacity,
      targetOpacity,
      1 - Math.exp(-1.1 * delta),
    );

    if (!earth || mat.opacity < 0.02) {
      mesh.visible = false;
      return;
    }

    earthAbs.copy(earth);
    absoluteToRenderSpace(earthAbs, renderPos);
    mesh.position.copy(renderPos);
    mesh.scale.setScalar(radius * 1.014);
    mesh.visible = true;

    const scroll = 0.0035 * delta * (0.6 + earthFlightRegimeState.atmoBlend);
    clouds.offset.x = (clouds.offset.x + scroll) % 1;
    clouds.offset.y = (clouds.offset.y + scroll * 0.25) % 1;
  }, RENDER_FRAME_PRIORITY.overlays);

  return (
    <mesh
      ref={meshRef}
      visible={false}
      frustumCulled={false}
      renderOrder={3}
    >
      <sphereGeometry args={[1, 48, 32]} />
      <meshStandardMaterial
        ref={matRef}
        map={clouds}
        transparent
        opacity={0}
        depthWrite={false}
        roughness={1}
        metalness={0}
        side={THREE.FrontSide}
      />
    </mesh>
  );
}
