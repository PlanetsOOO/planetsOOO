/**
 * Orbit Online abundance RNG — for fog-of-war encounters (hazard rocks,
 * field pockets) that have no hand-authored `resources.ts` entry.
 * Deterministic: seeded from the encounter id + the REAL calendar day (not
 * the accelerated Online orbit clock, which would flip a "day" every few
 * real seconds at 20,000×) — a rock reads the same all day, then reshuffles
 * the next real day. Offline/seeded generation, never a live LLM roll.
 */
import { mulberry32 } from "@/lib/online/seededRandom";
import type {
  MaterialDeposit,
  MaterialType,
  RarityTier,
  ResourceProfile,
} from "@/lib/online/resources";

export type AbundanceTier = "none" | "poor" | "fair" | "rich";

const MATERIAL_POOL: MaterialType[] = [
  "ice",
  "metals",
  "silicates",
  "volatiles",
  "rare",
];

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (Math.imul(31, hash) + input.charCodeAt(i)) | 0;
  }
  return hash >>> 0;
}

function dayBucket(realDate: Date): number {
  return Math.floor(realDate.getTime() / 86_400_000);
}

/** ~20% none, ~35% poor, ~30% fair, ~15% rich. */
export function getAbundanceTier(
  encounterId: string,
  realDate: Date,
): AbundanceTier {
  const seed = (hashString(encounterId) ^ dayBucket(realDate)) >>> 0;
  const roll = mulberry32(seed)();
  if (roll < 0.2) return "none";
  if (roll < 0.55) return "poor";
  if (roll < 0.85) return "fair";
  return "rich";
}

const TIER_RESERVES: Record<AbundanceTier, number> = {
  none: 0,
  poor: 0.2,
  fair: 0.5,
  rich: 0.85,
};

const TIER_RARITY: Record<AbundanceTier, RarityTier> = {
  none: "common",
  poor: "common",
  fair: "uncommon",
  rich: "rare",
};

/** Null for "none" tier — the caller's existing "empty" scan/extract case handles that. */
export function getEncounterAbundanceProfile(
  encounterId: string,
  realDate: Date,
): ResourceProfile | null {
  const tier = getAbundanceTier(encounterId, realDate);
  if (tier === "none") return null;

  const rng = mulberry32(
    (hashString(encounterId) ^ dayBucket(realDate) ^ 0x9e3779b9) >>> 0,
  );
  const materialCount = tier === "rich" ? 2 : 1;
  const usedIndexes = new Set<number>();
  const deposits: MaterialDeposit[] = [];
  while (deposits.length < materialCount) {
    const idx = Math.floor(rng() * MATERIAL_POOL.length);
    if (usedIndexes.has(idx)) continue;
    usedIndexes.add(idx);
    deposits.push({ material: MATERIAL_POOL[idx]!, rarity: TIER_RARITY[tier] });
  }

  return {
    resourceNodeId: `node-${encounterId}`,
    reserves: TIER_RESERVES[tier],
    deposits,
    factionControl: null,
  };
}
