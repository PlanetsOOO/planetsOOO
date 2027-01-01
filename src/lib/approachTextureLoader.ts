import type { PlanetId } from "@/data/planets";
import {
  getPlanetApproachTierUrlByIndex,
  type ApproachTextureTier,
} from "@/data/planetApproachTextures";
import type { ApproachTierIndex } from "@/lib/approachLayers";
import { assetUrl } from "@/lib/assetUrl";
import { isXEmbedMode, xEmbedTextureTierCap } from "@/lib/xEmbed";
import * as THREE from "three";

const APPROACH_TIERS: ApproachTextureTier[] = ["2k", "4k", "8k"];

const tierCache = new Map<string, THREE.Texture>();
const tierLoads = new Map<string, Promise<THREE.Texture>>();
/** URLs that 404'd or failed — don't stall the speed governor waiting on them. */
const missingUrls = new Set<string>();

export type ApproachTextureStatus = "ready" | "loading" | "missing" | "idle";

function configureApproachTexture(
  texture: THREE.Texture,
  sourceUrl: string,
): THREE.Texture {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.sourceUrl = sourceUrl;
  return texture;
}

function rememberLoad(
  url: string,
  fallback: THREE.Texture,
): Promise<THREE.Texture> {
  const cached = tierCache.get(url);
  if (cached) return Promise.resolve(cached);

  const pending = tierLoads.get(url);
  if (pending) return pending;

  const load = new Promise<THREE.Texture>((resolve) => {
    const loader = new THREE.TextureLoader();
    loader.load(
      assetUrl(url),
      (texture) => {
        configureApproachTexture(texture, url);
        tierCache.set(url, texture);
        missingUrls.delete(url);
        tierLoads.delete(url);
        resolve(texture);
      },
      undefined,
      () => {
        missingUrls.add(url);
        tierLoads.delete(url);
        resolve(fallback);
      },
    );
  });

  tierLoads.set(url, load);
  return load;
}

/** Rewrite a texture URL down to the X player's cap. Other routes pass through. */
function capTextureUrl(url: string): string {
  if (!isXEmbedMode()) return url;
  const cap = APPROACH_TIERS[xEmbedTextureTierCap()];
  return url.replace(/\/(4k|8k)_/, (match, tier: ApproachTextureTier) =>
    APPROACH_TIERS.indexOf(tier) > APPROACH_TIERS.indexOf(cap)
      ? `/${cap}_`
      : match,
  );
}

function loadCapped(url: string, fallback: THREE.Texture): Promise<THREE.Texture> {
  const capped = capTextureUrl(url);
  if (capped !== url && capped.includes("/2k_")) {
    return Promise.resolve(fallback);
  }
  return rememberLoad(capped, fallback);
}

export function getApproachTextureStatus(requested: string): ApproachTextureStatus {
  if (!requested) return "idle";
  const url = capTextureUrl(requested);
  if (url !== requested && url.includes("/2k_")) return "ready";
  if (missingUrls.has(url)) return "missing";
  if (tierCache.has(url)) return "ready";
  if (tierLoads.has(url)) return "loading";
  return "idle";
}

/** True once a URL is GPU-ready or known missing (safe to leave the layer). */
export function isApproachTextureSettled(url: string): boolean {
  const status = getApproachTextureStatus(url);
  return status === "ready" || status === "missing";
}

export function loadApproachTextureByUrl(
  url: string,
  fallback: THREE.Texture,
): Promise<THREE.Texture> {
  if (!url || url === fallback.userData?.sourceUrl) {
    return Promise.resolve(fallback);
  }
  return loadCapped(url, fallback);
}

/** Load a higher-res approach tier; falls back to `fallback` on 404 or error. */
export function loadApproachTierTexture(
  planetId: PlanetId,
  tierIndex: ApproachTierIndex,
  fallback: THREE.Texture,
): Promise<THREE.Texture> {
  if (tierIndex <= 0) {
    return Promise.resolve(fallback);
  }
  const url = getPlanetApproachTierUrlByIndex(planetId, tierIndex);
  return loadCapped(url, fallback);
}

export function getApproachTierLabel(
  tierIndex: ApproachTierIndex,
): ApproachTextureTier {
  return APPROACH_TIERS[tierIndex] ?? "2k";
}
