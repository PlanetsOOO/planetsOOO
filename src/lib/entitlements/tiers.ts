/** Minimal subscription shape for client tier gates (avoids AuthContext cycles). */
export interface TierSubscriptionLike {
  active: boolean;
  /** Future Stripe product mapping. */
  tier?: "learning" | "gaming" | "enterprise" | string | null;
  source?: string;
}

/** Recurring product tiers (extension Premium is separate / one-time). */
export type ProductTier = "free" | "learning" | "gaming" | "enterprise";

/**
 * Resolve the highest paid tier for menu / feature gates.
 * Until Stripe maps `tier` on subscription records, any active sub is Gaming
 * (and therefore includes Learning).
 */
export function resolveProductTier(
  subscription: TierSubscriptionLike | null | undefined,
): ProductTier {
  if (!subscription?.active) return "free";
  const mapped = subscription.tier;
  if (mapped === "free") return "free";
  if (mapped === "enterprise") return "enterprise";
  if (mapped === "gaming") return "gaming";
  if (mapped === "learning") return "learning";
  // Admin / generic Stripe active → Gaming (includes Learning).
  return "gaming";
}

export function hasLearningAccess(
  subscription: TierSubscriptionLike | null | undefined,
): boolean {
  const tier = resolveProductTier(subscription);
  return tier === "learning" || tier === "gaming" || tier === "enterprise";
}

export function hasGamingAccess(
  subscription: TierSubscriptionLike | null | undefined,
): boolean {
  const tier = resolveProductTier(subscription);
  return tier === "gaming" || tier === "enterprise";
}

export function hasEnterpriseAccess(
  subscription: TierSubscriptionLike | null | undefined,
): boolean {
  return resolveProductTier(subscription) === "enterprise";
}
