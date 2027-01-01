/** Day-lit Earth still used as the X card thumbnail and embed poster. */
export const X_CARD_THUMBNAIL = "/x-card-earth.jpg";

/** Same FOV as the homepage Canvas camera. */
export const X_CARD_OPENING_FOV = 55;

/**
 * Fixed UTC instant for the card / embed opening frame.
 * 15:30 UTC puts the Americas in daylight; the camera sits on the sunward side.
 */
export const X_CARD_OPENING_DATE_ISO = "2026-06-21T15:30:00.000Z";

/** Camera distance from Earth's center, in Earth radii. ~52% of frame height. */
export const X_CARD_EARTH_DISTANCE_RADII = 3.35;


export function xCardOpeningDate(): Date {
  return new Date(X_CARD_OPENING_DATE_ISO);
}

/** True only on the X player route. The main site stays unchanged. */
export function isXEmbedMode(): boolean {
  if (typeof window === "undefined") return false;
  return window.location.pathname === "/embed" || window.location.pathname.startsWith("/embed/");
}

/** Screenshot mode: hide overlays and hold the opening camera. */
export function isXCardCaptureMode(): boolean {
  if (typeof window === "undefined") return false;
  const value = new URLSearchParams(window.location.search).get("capture");
  return value === "1" || value === "true";
}

let openingFrozen = false;

/** Hold the opening camera and clock until the poster handoff finishes. */
export function freezeXCardOpeningView(): void {
  openingFrozen = true;
}

export function unfreezeXCardOpeningView(): void {
  openingFrozen = false;
}

export function isXCardOpeningFrozen(): boolean {
  if (typeof window === "undefined") return false;
  return openingFrozen || isXCardCaptureMode();
}

let sceneReady = false;
const sceneReadyListeners = new Set<() => void>();

/** Tell the X player's loading poster that the 3D view (or its fallback) is up. */
export function markXEmbedSceneReady(): void {
  if (sceneReady) return;
  sceneReady = true;
  for (const listener of sceneReadyListeners) listener();
}

export function isXEmbedSceneReady(): boolean {
  return sceneReady;
}

export function subscribeXEmbedSceneReady(listener: () => void): () => void {
  sceneReadyListeners.add(listener);
  return () => {
    sceneReadyListeners.delete(listener);
  };
}

/** Highest approach texture tier for the X player: 0 = 2k on touch, 1 = 4k on desktop. */
export function xEmbedTextureTierCap(): 0 | 1 {
  return window.matchMedia("(pointer: coarse)").matches ? 0 : 1;
}

/** Tilt steering for the X player, -1..1 on each axis. */
export const xEmbedTilt = {
  x: 0,
  y: 0,
};

/** Radians per second at full tilt. */
export const X_EMBED_TILT_RATE = 1.6;

export const EMBED_EDGE_HOLD_MS = 900;
export const EMBED_EDGE_LOOK_PX = 22;

type FullscreenDocument = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenRoot = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

export function xEmbedFullscreenEnabled(): boolean {
  if (typeof document === "undefined") return false;
  const doc = document as FullscreenDocument;
  return Boolean(document.fullscreenEnabled ?? doc.webkitFullscreenEnabled);
}

export function xEmbedIsFullscreen(): boolean {
  if (typeof document === "undefined") return false;
  const doc = document as FullscreenDocument;
  return Boolean(document.fullscreenElement ?? doc.webkitFullscreenElement);
}

export async function toggleXEmbedFullscreen(): Promise<void> {
  const doc = document as FullscreenDocument;
  if (xEmbedIsFullscreen()) {
    if (document.exitFullscreen) {
      await document.exitFullscreen();
      return;
    }
    await doc.webkitExitFullscreen?.();
    return;
  }
  const root = document.documentElement as FullscreenRoot;
  if (root.requestFullscreen) {
    await root.requestFullscreen();
    return;
  }
  await root.webkitRequestFullscreen?.();
}

/** -1..1 edge strength. Quadratic so the inner band stays gentle and the rim turns faster. */
export function embedEdgeStrength(pos: number, size: number, zone: number): number {
  if (zone <= 0 || size <= 0) return 0;
  if (pos < zone) {
    const t = Math.min(1, (zone - pos) / zone);
    return -(t * t);
  }
  if (pos > size - zone) {
    const t = Math.min(1, (pos - (size - zone)) / zone);
    return t * t;
  }
  return 0;
}

export function embedEdgeZone(width: number, height: number): number {
  return Math.max(40, Math.min(width, height) * 0.2);
}

export function embedEdgeStrengths(
  x: number,
  y: number,
  width: number,
  height: number,
): { x: number; y: number } {
  const zone = embedEdgeZone(width, height);
  return {
    x: embedEdgeStrength(x, width, zone),
    y: embedEdgeStrength(y, height, zone),
  };
}
