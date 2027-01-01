/**
 * Web Mercator (EPSG:3857) helpers for Earth imagery tiles.
 * Used by the birds-eye tile handoff — not for ephemeris truth.
 */

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

export interface MercatorTile {
  z: number;
  x: number;
  y: number;
}

export function clampTileZoom(z: number, min = 0, max = 12): number {
  return Math.max(min, Math.min(max, Math.floor(z)));
}

/** Lon/lat (deg) → fractional tile coords at zoom z. */
export function latLonToTileFrac(
  latDeg: number,
  lonDeg: number,
  z: number,
): { x: number; y: number } {
  const lat = Math.max(-85.05112878, Math.min(85.05112878, latDeg));
  const n = 2 ** z;
  const x = ((lonDeg + 180) / 360) * n;
  const latRad = lat * DEG;
  const y =
    ((1 -
      Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) /
      2) *
    n;
  return { x, y };
}

export function latLonToTile(
  latDeg: number,
  lonDeg: number,
  z: number,
): MercatorTile {
  const { x, y } = latLonToTileFrac(latDeg, lonDeg, z);
  const n = 2 ** z;
  return {
    z,
    x: ((Math.floor(x) % n) + n) % n,
    y: Math.max(0, Math.min(n - 1, Math.floor(y))),
  };
}

/** NW / SE corners of a tile in degrees. */
export function tileLatLonBounds(tile: MercatorTile): {
  north: number;
  south: number;
  west: number;
  east: number;
} {
  const n = 2 ** tile.z;
  const west = (tile.x / n) * 360 - 180;
  const east = ((tile.x + 1) / n) * 360 - 180;
  const north =
    Math.atan(Math.sinh(Math.PI * (1 - (2 * tile.y) / n))) * RAD;
  const south =
    Math.atan(Math.sinh(Math.PI * (1 - (2 * (tile.y + 1)) / n))) * RAD;
  return { north, south, west, east };
}

export function tileCenterLatLon(tile: MercatorTile): {
  lat: number;
  lon: number;
} {
  const b = tileLatLonBounds(tile);
  return {
    lat: (b.north + b.south) * 0.5,
    lon: (b.west + b.east) * 0.5,
  };
}

/** Approximate tile edge length in scene units (1 unit = 1,000 km). */
export function tileEdgeUnits(tile: MercatorTile, latDeg: number): number {
  const earthCircumferenceKm = 40_075.017;
  const n = 2 ** tile.z;
  const cosLat = Math.max(0.08, Math.cos(latDeg * DEG));
  return (earthCircumferenceKm * cosLat) / n / 1_000;
}

export function tileKey(tile: MercatorTile): string {
  return `${tile.z}/${tile.x}/${tile.y}`;
}

/** Ring of tiles around a center (manhattan/chebyshev square). */
export function tilesAround(
  center: MercatorTile,
  radius: number,
): MercatorTile[] {
  const n = 2 ** center.z;
  const out: MercatorTile[] = [];
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      const y = center.y + dy;
      if (y < 0 || y >= n) continue;
      const x = ((center.x + dx) % n + n) % n;
      out.push({ z: center.z, x, y });
    }
  }
  return out;
}
