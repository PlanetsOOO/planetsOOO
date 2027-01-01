"use client";

import { Html, Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { AU_UNITS } from "@/lib/astronomy/constants";
import {
  absoluteToRenderSpace,
  AU_PER_LEGACY_UNIT,
} from "@/lib/coordinates/frame";
import {
  getDivisionAngleBounds,
  ONLINE_DIVISION_INNER_AU,
  ONLINE_DIVISION_LABEL_AU,
  ONLINE_DIVISION_OUTER_AU,
  ORBIT_DIVISIONS,
  type OrbitDivision,
} from "@/lib/online/divisions";
import { getFactionById } from "@/lib/online/factions";
import { RENDER_FRAME_PRIORITY } from "@/lib/renderFramePriority";

/**
 * Orbit Online districts (O) — aesthetic boundary map:
 * color-coded glow along division seams only (no filled pie / beach-ball panels).
 * Labels sit outside the busy inner radius so they don’t fight body labels.
 */

const RIM_ARC = 40;
const SEAM_SEGS = 36;
const GLOW_RADIAL_SEGS = 24;
/** Soft ribbon half-width in AU (ecliptic glow strip along the radial seam). */
const GLOW_HALF_WIDTH_AU = 0.12;

const CORE_OPACITY = 0.72;
const SOFT_OPACITY = 0.28;
const RIBBON_OPACITY = 0.1;
const SEAM_OPACITY = 0.22;
const RIM_OPACITY = 0.2;
const EQUATOR_LIFT = 0.008;

const sunAbsolute = new THREE.Vector3(0, 0, 0);

function auRadius(au: number): number {
  return au * AU_UNITS * AU_PER_LEGACY_UNIT;
}

/** Soft translucent ribbon along a radial boundary on the ecliptic. */
function radialGlowRibbonGeometry(longitude: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const half = auRadius(GLOW_HALF_WIDTH_AU);
  const nx = -Math.sin(longitude);
  const nz = Math.cos(longitude);

  for (let i = 0; i <= GLOW_RADIAL_SEGS; i += 1) {
    const t = i / GLOW_RADIAL_SEGS;
    const radiusAu =
      ONLINE_DIVISION_INNER_AU +
      (ONLINE_DIVISION_OUTER_AU - ONLINE_DIVISION_INNER_AU) * t;
    const radius = auRadius(radiusAu);
    const cx = Math.cos(longitude) * radius;
    const cz = Math.sin(longitude) * radius;
    positions.push(
      cx + nx * half,
      EQUATOR_LIFT,
      cz + nz * half,
      cx - nx * half,
      EQUATOR_LIFT,
      cz - nz * half,
    );
  }

  for (let i = 0; i < GLOW_RADIAL_SEGS; i += 1) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function radialBoundaryPoints(longitude: number): THREE.Vector3[] {
  const inner = auRadius(ONLINE_DIVISION_INNER_AU);
  const outer = auRadius(ONLINE_DIVISION_OUTER_AU);
  return [
    new THREE.Vector3(
      Math.cos(longitude) * inner,
      EQUATOR_LIFT,
      Math.sin(longitude) * inner,
    ),
    new THREE.Vector3(
      Math.cos(longitude) * outer,
      EQUATOR_LIFT,
      Math.sin(longitude) * outer,
    ),
  ];
}

/** Faint beach-ball seam (pole → equator → pole) — line only, no filled gore. */
function goreSeamPoints(longitude: number, radiusAu: number): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  const r = auRadius(radiusAu);
  for (let i = 0; i <= SEAM_SEGS; i += 1) {
    const latitude = -Math.PI / 2 + Math.PI * (i / SEAM_SEGS);
    const cl = Math.cos(latitude);
    pts.push(
      new THREE.Vector3(
        r * cl * Math.cos(longitude),
        r * Math.sin(latitude),
        r * cl * Math.sin(longitude),
      ),
    );
  }
  return pts;
}

function outerRimPoints(startLon: number, endLon: number): THREE.Vector3[] {
  const radius = auRadius(ONLINE_DIVISION_OUTER_AU);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= RIM_ARC; i += 1) {
    const longitude = startLon + (endLon - startLon) * (i / RIM_ARC);
    pts.push(
      new THREE.Vector3(
        Math.cos(longitude) * radius,
        EQUATOR_LIFT,
        Math.sin(longitude) * radius,
      ),
    );
  }
  return pts;
}

function labelPosition(division: OrbitDivision): THREE.Vector3 {
  const radius = auRadius(ONLINE_DIVISION_LABEL_AU);
  return new THREE.Vector3(
    Math.cos(division.centerAngle) * radius,
    EQUATOR_LIFT * 10,
    Math.sin(division.centerAngle) * radius,
  );
}

function DistrictBoundary({ division }: { division: OrbitDivision }) {
  const bounds = getDivisionAngleBounds(division.index);
  const { start, end } = bounds;
  const color = division.color;

  const ribbon = useMemo(() => radialGlowRibbonGeometry(start), [start]);
  useEffect(() => () => ribbon.dispose(), [ribbon]);

  const radial = useMemo(() => radialBoundaryPoints(start), [start]);
  const seam = useMemo(
    () => goreSeamPoints(start, ONLINE_DIVISION_OUTER_AU),
    [start],
  );
  const rim = useMemo(() => outerRimPoints(start, end), [end, start]);
  const labelPos = useMemo(() => labelPosition(division), [division]);
  const faction = getFactionById(division.homeFactionId);

  return (
    <group>
      {/* Soft ecliptic glow strip along the seam */}
      <mesh geometry={ribbon} frustumCulled={false}>
        <meshBasicMaterial
          color={color}
          transparent
          opacity={RIBBON_OPACITY}
          depthWrite={false}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>

      {/* Soft outer stroke */}
      <Line
        points={radial}
        color={color}
        transparent
        opacity={SOFT_OPACITY}
        lineWidth={3.2}
        depthWrite={false}
      />
      {/* Bright core */}
      <Line
        points={radial}
        color={color}
        transparent
        opacity={CORE_OPACITY}
        lineWidth={1.25}
        depthWrite={false}
      />

      {/* Quiet vertical seam — beach-ball structure without fill */}
      <Line
        points={seam}
        color={color}
        transparent
        opacity={SEAM_OPACITY}
        lineWidth={0.85}
        depthWrite={false}
      />

      {/* Outer crust tick for this slice */}
      <Line
        points={rim}
        color={color}
        transparent
        opacity={RIM_OPACITY}
        lineWidth={1}
        depthWrite={false}
      />

      <group position={labelPos}>
        <Html
          center
          zIndexRange={[12, 0]}
          style={{ pointerEvents: "none", userSelect: "none" }}
        >
          <div className="flex flex-col items-center gap-1">
            <p
              className="font-mono text-[9px] uppercase tracking-[0.38em] whitespace-nowrap"
              style={{
                color,
                textShadow: `0 0 14px ${color}66, 0 0 3px rgba(0,0,0,0.9)`,
                opacity: 0.7,
              }}
            >
              {division.name}
            </p>
            <span
              className="block h-px w-8"
              style={{
                background: `linear-gradient(90deg, transparent, ${color}, transparent)`,
                opacity: 0.45,
              }}
              aria-hidden
            />
            {faction ? (
              <p
                className="font-mono text-[7px] uppercase tracking-[0.26em] whitespace-nowrap text-zinc-500/70"
                style={{ textShadow: "0 0 4px rgba(0,0,0,0.75)" }}
              >
                {faction.tag}
              </p>
            ) : null}
          </div>
        </Html>
      </group>
    </group>
  );
}

/**
 * District map for Orbit Online (toggle O with orbits).
 * Boundary glows only — playing field stays readable.
 */
export function OnlineDistrictOverlay() {
  const groupRef = useRef<THREE.Group>(null);

  useFrame(() => {
    if (!groupRef.current) return;
    absoluteToRenderSpace(sunAbsolute, groupRef.current.position);
  }, RENDER_FRAME_PRIORITY.bodies);

  return (
    <group ref={groupRef}>
      {ORBIT_DIVISIONS.map((division) => (
        <DistrictBoundary key={division.id} division={division} />
      ))}
    </group>
  );
}
