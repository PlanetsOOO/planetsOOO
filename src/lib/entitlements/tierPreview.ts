import type { ProductTier } from "@/lib/entitlements/tiers";

export const TIER_PREVIEW_HEADER = "x-orbit-tier-preview";
export const TIER_PREVIEW_STORAGE_KEY = "orbit-tier-preview";

const TIERS: readonly ProductTier[] = [
  "free",
  "learning",
  "gaming",
  "enterprise",
];

/** Local and explicit preview builds only. Production ignores the switch. */
export function tierPreviewAllowed(): boolean {
  return (
    process.env.NODE_ENV !== "production" ||
    process.env.NEXT_PUBLIC_TIER_PREVIEW === "1"
  );
}

export function isProductTier(value: string | null | undefined): value is ProductTier {
  return TIERS.includes(value as ProductTier);
}

export function parseTierPreview(
  value: string | null | undefined,
): ProductTier | null {
  if (!tierPreviewAllowed() || !value) return null;
  const tier = value.trim().toLowerCase();
  return isProductTier(tier) ? tier : null;
}

export function readClientTierPreview(): ProductTier | null {
  if (typeof window === "undefined" || !tierPreviewAllowed()) return null;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.has("tier")) {
      const raw = params.get("tier");
      if (!raw || raw === "off") {
        sessionStorage.removeItem(TIER_PREVIEW_STORAGE_KEY);
        return null;
      }
      const parsed = parseTierPreview(raw);
      if (parsed) {
        sessionStorage.setItem(TIER_PREVIEW_STORAGE_KEY, parsed);
        return parsed;
      }
    }
    return parseTierPreview(sessionStorage.getItem(TIER_PREVIEW_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function tierPreviewRequestHeaders(): Record<string, string> {
  const tier = readClientTierPreview();
  if (!tier) return {};
  return { [TIER_PREVIEW_HEADER]: tier };
}

export function tierPreviewFromRequest(request: Request): ProductTier | null {
  return parseTierPreview(request.headers.get(TIER_PREVIEW_HEADER));
}
