"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { getPlanet } from "@/data/planets";
import { getTargetPosition } from "@/lib/targetPositions";
import { getSimulationDate } from "@/lib/simulationTime";
import { absoluteToRenderSpace } from "@/lib/coordinates/frame";
import { RENDER_FRAME_PRIORITY } from "@/lib/renderFramePriority";
import { viewerPosition } from "@/lib/viewerState";
import { isXEmbedMode } from "@/lib/xEmbed";
import {
  earthAltitudeKm,
  earthFixedDirection,
  earthFixedDirectionToHeliocentric,
  directionToLatLon,
} from "@/lib/earth/geodesy";
import { earthFlightRegimeState } from "@/lib/earth/earthFlightRegime";
import {
  EARTH_TILE_RING_MAX,
  altitudeKmToZoom,
  clampEarthTileZoom,
  earthAtmosphereStrength,
  earthSurfaceTileBlend,
  earthTileHandoffState,
  earthTileRingForZoom,
  resetEarthTileHandoff,
  resolveEarthVisualPhase,
} from "@/lib/earth/earthTileHandoff";
import { earthTileCredit } from "@/lib/earth/earthTileUrl";
import {
  getEarthTileTexture,
  pruneEarthTileTextures,
  requestEarthTileTexture,
} from "@/lib/earth/earthTileTextures";
import {
  latLonToTile,
  tileCenterLatLon,
  tileEdgeUnits,
  tileKey,
  tilesAround,
  type MercatorTile,
} from "@/lib/earth/webMercator";
import { shouldRunThrottled } from "@/lib/throttledTick";

const earthAbs = new THREE.Vector3();
const footAbs = new THREE.Vector3();
const renderPos = new THREE.Vector3();
const normal = new THREE.Vector3();
const east = new THREE.Vector3();
const north = new THREE.Vector3();
const toCamera = new THREE.Vector3();
const viewFromTile = new THREE.Vector3();
const worldUp = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _mat = new THREE.Matrix4();
const _fixed = new THREE.Vector3();

const SURFACE_LIFT = 1.0012;
const MAX_TILE_MESHES = (EARTH_TILE_RING_MAX * 2 + 1) ** 2;
const FACING_DOT_MIN = 0.28;

type TileSlot = {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  key: string;
};

/**
 * Depth-scaled Mercator landscape. Opacity follows regime `surfaceBlend`
 * (veil clears → landscape emerges). Zoom + ring grow with decreasing altitude.
 */
export function EarthTilePatch() {
  const groupRef = useRef<THREE.Group>(null);
  const slotsRef = useRef<TileSlot[]>([]);
  const zoomSmoothed = useRef(6);
  const zoomShown = useRef(6);
  const radius = getPlanet("earth").radius;
  const { camera } = useThree();

  const slots = useMemo(() => {
    const list: TileSlot[] = [];
    for (let i = 0; i < MAX_TILE_MESHES; i += 1) {
      const material = new THREE.MeshBasicMaterial({
        color: "#ffffff",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: true,
        side: THREE.FrontSide,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      list.push({ mesh, material, key: "" });
    }
    return list;
  }, []);

  useEffect(() => {
    slotsRef.current = slots;
    return () => {
      for (const slot of slots) {
        slot.material.map = null;
        slot.material.dispose();
        slot.mesh.geometry.dispose();
      }
      resetEarthTileHandoff();
    };
  }, [slots]);

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;

    const earth = getTargetPosition("earth");
    if (!earth) {
      resetEarthTileHandoff();
      group.visible = false;
      return;
    }
    earthAbs.copy(earth);

    const dist = viewerPosition.distanceTo(earthAbs);
    const distanceRatio = dist / Math.max(radius, 1e-6);
    const altitudeKm = earthAltitudeKm(viewerPosition, earthAbs, radius);
    const phase =
      earthFlightRegimeState.regime !== "space"
        ? earthFlightRegimeState.regime
        : resolveEarthVisualPhase(altitudeKm, distanceRatio);

    const atmoTarget = earthAtmosphereStrength(altitudeKm);
    const regimeSurface = earthFlightRegimeState.surfaceBlend;
    const fallbackSurface =
      phase === "surface" || phase === "atmosphere"
        ? earthSurfaceTileBlend(altitudeKm)
        : 0;
    const tileTarget =
      regimeSurface > 0.01 || earthFlightRegimeState.braking
        ? Math.max(regimeSurface, fallbackSurface * (1 - earthFlightRegimeState.entryVeil))
        : fallbackSurface;

    const blend = THREE.MathUtils.lerp(
      earthTileHandoffState.blend,
      tileTarget,
      1 - Math.exp(-0.7 * delta),
    );
    const atmosphere = THREE.MathUtils.lerp(
      earthTileHandoffState.atmosphere,
      atmoTarget * (1 - earthFlightRegimeState.entryVeil * 0.5),
      1 - Math.exp(-0.8 * delta),
    );

    const date = getSimulationDate();
    const fixed = earthFixedDirection(viewerPosition, earthAbs, date, _fixed);
    const { lat, lon } = directionToLatLon(fixed);

    earthTileHandoffState.phase = phase;
    earthTileHandoffState.atmosphere = atmosphere;
    earthTileHandoffState.blend = blend;
    earthTileHandoffState.lat = lat;
    earthTileHandoffState.lon = lon;
    earthTileHandoffState.altitudeKm = altitudeKm;
    earthTileHandoffState.active =
      phase !== "space" || atmosphere > 0.05 || blend > 0.02;

    // The X player keeps the atmosphere state but skips satellite tiles.
    if (blend < 0.02 || isXEmbedMode()) {
      earthTileHandoffState.credit = "";
      group.visible = false;
      for (const slot of slotsRef.current) {
        slot.mesh.visible = false;
        slot.material.opacity = 0;
        slot.key = "";
      }
      return;
    }

    const desiredZoom = altitudeKmToZoom(altitudeKm);
    // Depth scaling: ease zoom with altitude so detail grows/shrinks smoothly.
    const zoomRate = altitudeKm < 200 ? 0.55 : altitudeKm < 800 ? 0.4 : 0.28;
    zoomSmoothed.current = THREE.MathUtils.lerp(
      zoomSmoothed.current,
      desiredZoom,
      1 - Math.exp(-zoomRate * delta),
    );
    if (Math.abs(zoomSmoothed.current - zoomShown.current) >= 0.7) {
      zoomShown.current = clampEarthTileZoom(zoomSmoothed.current);
    }

    const zoom = zoomShown.current;
    const ring = earthTileRingForZoom(zoom);
    earthTileHandoffState.zoom = zoom;
    earthTileHandoffState.credit = earthTileCredit(zoom);
    group.visible = true;

    const centerTile = latLonToTile(lat, lon, zoom);
    const wanted = tilesAround(centerTile, ring);
    const keep = new Set(wanted.map(tileKey));

    if (shouldRunThrottled("earth-tile-request", 120)) {
      for (const tile of wanted) {
        if (!getEarthTileTexture(tile)) void requestEarthTileTexture(tile);
      }
      pruneEarthTileTextures(keep, 64);
    }

    if (
      shouldRunThrottled("earth-tile-prefetch", 380) &&
      zoom < 12 &&
      zoomSmoothed.current > zoom - 0.2
    ) {
      const next = latLonToTile(lat, lon, zoom + 1);
      for (const tile of tilesAround(next, ring)) {
        void requestEarthTileTexture(tile);
      }
    }

    const online =
      typeof navigator === "undefined" ? true : navigator.onLine !== false;
    camera.getWorldPosition(toCamera);

    for (let i = 0; i < slotsRef.current.length; i += 1) {
      const slot = slotsRef.current[i]!;
      const tile = wanted[i];
      if (!tile || !online) {
        slot.mesh.visible = false;
        slot.material.opacity = 0;
        slot.key = "";
        continue;
      }
      placeTileMesh(
        slot,
        tile,
        earthAbs,
        date,
        radius,
        blend,
        toCamera,
        altitudeKm,
      );
    }
  }, RENDER_FRAME_PRIORITY.overlays);

  return (
    <group ref={groupRef} visible={false}>
      {slots.map((slot, i) => (
        <primitive key={i} object={slot.mesh} />
      ))}
    </group>
  );
}

function placeTileMesh(
  slot: TileSlot,
  tile: MercatorTile,
  earthCenter: THREE.Vector3,
  date: Date,
  radius: number,
  blend: number,
  cameraWorld: THREE.Vector3,
  altitudeKm: number,
): void {
  const key = tileKey(tile);
  const texture = getEarthTileTexture(tile);

  if (!texture) {
    slot.mesh.visible = false;
    slot.material.opacity = 0;
    if (slot.key !== key) slot.key = "";
    void requestEarthTileTexture(tile);
    return;
  }

  const { lat, lon } = tileCenterLatLon(tile);
  earthFixedDirectionToHeliocentric(lat, lon, date, normal);
  footAbs.copy(earthCenter).addScaledVector(normal, radius * SURFACE_LIFT);
  absoluteToRenderSpace(footAbs, renderPos);

  viewFromTile.copy(cameraWorld).sub(renderPos).normalize();
  if (normal.dot(viewFromTile) < FACING_DOT_MIN) {
    slot.mesh.visible = false;
    slot.material.opacity = 0;
    return;
  }

  if (slot.material.map !== texture) {
    slot.material.map = texture;
    slot.material.needsUpdate = true;
  }
  slot.key = key;

  east.crossVectors(worldUp, normal);
  if (east.lengthSq() < 1e-10) east.set(1, 0, 0);
  else east.normalize();
  north.crossVectors(normal, east).normalize();

  const edge = tileEdgeUnits(tile, lat);
  // Slight oversize at high altitude to hide seams; tighter near surface.
  const pad = altitudeKm > 600 ? 1.03 : altitudeKm > 150 ? 1.02 : 1.012;
  slot.mesh.scale.set(edge * pad, edge * pad, 1);

  _mat.makeBasis(east, north, normal);
  _quat.setFromRotationMatrix(_mat);
  slot.mesh.quaternion.copy(_quat);
  slot.mesh.position.copy(renderPos);

  // Depth fade: center footprint fuller; keep overall blend from regime.
  const depthFade = THREE.MathUtils.clamp(1.05 - altitudeKm / 8_000, 0.55, 1);
  slot.material.opacity = blend * 0.97 * depthFade;
  slot.mesh.visible = blend > 0.04;
}
