/**
 * Earth imagery tile URLs for birds-eye handoff.
 *
 * z 0–8: NASA GIBS Blue Marble Next Generation (visualization, equirect→WMTS)
 * z 9–12: Esri World Imagery (fills the gap Blue Marble cannot — closer flight)
 *
 * Simulation still owns pose (lat/lon from ephemeris + geodesy). Imagery is
 * display only — same IMPROVE exception as landing tiles.
 */

import type { MercatorTile } from "@/lib/earth/webMercator";

export const EARTH_TILE_MIN_ZOOM = 2;
export const EARTH_TILE_MAX_ZOOM = 12;
/** Blue Marble WMTS tops out at GoogleMapsCompatible_Level8. */
export const EARTH_TILE_BLUEMARBLE_MAX_ZOOM = 8;

const GIBS_BM =
  "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_NextGeneration/default/GoogleMapsCompatible_Level8";
const ESRI_WORLD =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile";

export function earthTileUrl(tile: MercatorTile): string {
  const z = Math.max(
    EARTH_TILE_MIN_ZOOM,
    Math.min(EARTH_TILE_MAX_ZOOM, tile.z),
  );
  if (z <= EARTH_TILE_BLUEMARBLE_MAX_ZOOM) {
    // GIBS: …/{z}/{y}/{x}.jpg
    return `${GIBS_BM}/${z}/${tile.y}/${tile.x}.jpg`;
  }
  // Esri: …/tile/{z}/{y}/{x}
  return `${ESRI_WORLD}/${z}/${tile.y}/${tile.x}`;
}

export function earthTileCredit(zoom: number): string {
  if (zoom <= EARTH_TILE_BLUEMARBLE_MAX_ZOOM) {
    return "NASA GIBS · Blue Marble";
  }
  return "Esri World Imagery";
}
