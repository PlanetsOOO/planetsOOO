"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getPlanet } from "@/data/planets";
import { absoluteToRenderSpace } from "@/lib/coordinates/frame";
import { earthFlightRegimeState } from "@/lib/earth/earthFlightRegime";
import { earthTileHandoffState } from "@/lib/earth/earthTileHandoff";
import { RENDER_FRAME_PRIORITY } from "@/lib/renderFramePriority";
import { getTargetPosition } from "@/lib/targetPositions";

const earthAbs = new THREE.Vector3();
const renderPos = new THREE.Vector3();

const ATMO_VERT = /* glsl */ `
varying vec3 vWorldNormal;
varying vec3 vWorldPosition;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorldPosition = world.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const ATMO_FRAG = /* glsl */ `
uniform float uIntensity;
uniform vec3 uColor;
varying vec3 vWorldNormal;
varying vec3 vWorldPosition;
void main() {
  vec3 view = normalize(cameraPosition - vWorldPosition);
  float ndotv = abs(dot(normalize(vWorldNormal), view));
  // Quiet limb only — no face veil / additive flash.
  float fresnel = pow(1.0 - ndotv, 3.2);
  float alpha = fresnel * uIntensity;
  if (alpha < 0.008) discard;
  gl_FragColor = vec4(uColor, alpha);
}
`;

/**
 * Soft limb haze from space. Dimmed hard once inside atmosphere —
 * clouds + tiles own that vista (no flashing additive shell).
 */
export function EarthAtmosphere() {
  const meshRef = useRef<THREE.Mesh>(null);
  const radius = getPlanet("earth").radius;

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: ATMO_VERT,
        fragmentShader: ATMO_FRAG,
        uniforms: {
          uIntensity: { value: 0 },
          uColor: { value: new THREE.Color("#6a9cc8") },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide,
        blending: THREE.NormalBlending,
        toneMapped: true,
      }),
    [],
  );

  useEffect(() => () => material.dispose(), [material]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const earth = getTargetPosition("earth");
    const limb = earthTileHandoffState.atmosphere;
    const inAtmo = earthFlightRegimeState.regime === "atmosphere";
    const inSurface = earthFlightRegimeState.regime === "surface";
    // Space limb only; veil/clouds own the entry flash budget.
    const veil = earthFlightRegimeState.entryVeil;
    const targetIntensity =
      inAtmo || inSurface
        ? Math.min(limb * 0.12, 0.06) * (1 - veil * 0.85)
        : limb * 0.5 * (1 - veil * 0.4);

    const intensity = material.uniforms.uIntensity!.value as number;
    material.uniforms.uIntensity!.value = THREE.MathUtils.lerp(
      intensity,
      targetIntensity,
      1 - Math.exp(-0.9 * delta),
    );

    const shown = material.uniforms.uIntensity!.value as number;
    if (!earth || shown < 0.01) {
      mesh.visible = false;
      return;
    }

    earthAbs.copy(earth);
    absoluteToRenderSpace(earthAbs, renderPos);
    mesh.position.copy(renderPos);
    mesh.scale.setScalar(radius * 1.035);
    mesh.visible = true;
  }, RENDER_FRAME_PRIORITY.overlays);

  return (
    <mesh ref={meshRef} visible={false} frustumCulled={false} renderOrder={2}>
      <sphereGeometry args={[1, 64, 48]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}
