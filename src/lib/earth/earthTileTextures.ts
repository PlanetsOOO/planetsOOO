/**
 * Shared TextureLoader cache for Earth imagery tiles (CORS anonymous).
 */

import { earthTileUrl } from "@/lib/earth/earthTileUrl";
import type { MercatorTile } from "@/lib/earth/webMercator";
import { tileKey } from "@/lib/earth/webMercator";
import * as THREE from "three";

const cache = new Map<string, THREE.Texture>();
const pending = new Map<string, Promise<THREE.Texture | null>>();
const failed = new Set<string>();
const loader = new THREE.TextureLoader();
loader.crossOrigin = "anonymous";

export function getEarthTileTexture(tile: MercatorTile): THREE.Texture | null {
  return cache.get(tileKey(tile)) ?? null;
}

export function isEarthTileFailed(tile: MercatorTile): boolean {
  return failed.has(tileKey(tile));
}

export function requestEarthTileTexture(
  tile: MercatorTile,
): Promise<THREE.Texture | null> {
  const key = tileKey(tile);
  if (failed.has(key)) return Promise.resolve(null);
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);
  const inflight = pending.get(key);
  if (inflight) return inflight;

  const url = earthTileUrl(tile);
  const load = new Promise<THREE.Texture | null>((resolve) => {
    loader.load(
      url,
      (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 8;
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.userData.tileKey = key;
        cache.set(key, texture);
        pending.delete(key);
        resolve(texture);
      },
      undefined,
      () => {
        failed.add(key);
        pending.delete(key);
        resolve(null);
      },
    );
  });
  pending.set(key, load);
  return load;
}

/** Drop textures not in the keep set (simple LRU-ish eviction). */
export function pruneEarthTileTextures(keepKeys: Set<string>, maxCached = 64): void {
  if (cache.size <= maxCached) return;
  for (const key of cache.keys()) {
    if (keepKeys.has(key)) continue;
    const tex = cache.get(key);
    tex?.dispose();
    cache.delete(key);
    if (cache.size <= maxCached * 0.75) break;
  }
}
