/**
 * Orbit Online resource profiles — peacetime "prospect" fantasy layered on
 * the dual trackable catalog (`lib/online/trackables.ts`): real minor bodies
 * (`data/minorBodies.ts`) and authored game nodes (`lib/online/gameNodes.ts`).
 *
 * Truth-body entries are grounded in each object's real published spectral
 * classification (see per-entry comments). Game-node entries are authored
 * flavor, clearly not citing any real classification — both are fixed,
 * hand-authored tables, never generated at runtime.
 */

export type MaterialType = "ice" | "metals" | "silicates" | "volatiles" | "rare";
export type RarityTier = "common" | "uncommon" | "rare";

export interface MaterialDeposit {
  material: MaterialType;
  rarity: RarityTier;
}

export interface ResourceProfile {
  /** Stub hook for the future wartime resource contest. */
  resourceNodeId: string;
  /** Coarse 0–1 relative reserve size — flavor/pacing stub, not an economy value. */
  reserves: number;
  deposits: MaterialDeposit[];
  /** No faction can claim a node yet — always null until wartime systems ship. */
  factionControl: string | null;
}

/**
 * Keyed by `MinorBody.id` from `data/minorBodies.ts`. Deliberately a subset —
 * Itokawa (25143) and Apophis (99942) have no entry, which is the "poor/empty"
 * scan case: real S-type siliceous bodies, but small enough (~330–340 m) that
 * there's nothing worth flagging for this pass.
 */
export const MINOR_BODY_RESOURCES: Record<string, ResourceProfile> = {
  // 433 Eros — S-type (siliceous + nickel-iron); NEAR Shoemaker composition
  // data. Largest body in this catalog (~16.8 km), reserves scaled accordingly.
  "433": {
    resourceNodeId: "node-433-eros",
    reserves: 0.8,
    deposits: [
      { material: "silicates", rarity: "common" },
      { material: "metals", rarity: "common" },
    ],
    factionControl: null,
  },
  // 101955 Bennu — B-type carbonaceous, hydrated clays + organics per
  // OSIRIS-REx sample return. Tiny (~490 m) but scientifically prized —
  // small reserves, rare material.
  "101955": {
    resourceNodeId: "node-101955-bennu",
    reserves: 0.25,
    deposits: [
      { material: "volatiles", rarity: "rare" },
      { material: "silicates", rarity: "uncommon" },
    ],
    factionControl: null,
  },
  // 1P/Halley — classic icy-dust ("dirty snowball") cometary nucleus,
  // ~11 km. Large, ice-rich, distant — high reserves, rare tier.
  "1P": {
    resourceNodeId: "node-1P-halley",
    reserves: 0.75,
    deposits: [
      { material: "ice", rarity: "rare" },
      { material: "volatiles", rarity: "rare" },
    ],
    factionControl: null,
  },
  // 2P/Encke — icy nucleus (~4.8 km) but real-world dust-mantled from
  // hundreds of perihelion passages, suppressing outgassing vs Halley —
  // moderate reserves, one tier down.
  "2P": {
    resourceNodeId: "node-2P-encke",
    reserves: 0.45,
    deposits: [
      { material: "ice", rarity: "uncommon" },
      { material: "volatiles", rarity: "uncommon" },
    ],
    factionControl: null,
  },
  // Game node (authored flavor, not a real classification) — a derelict
  // convoy wreck, metal-rich cargo scrap.
  "game-helios-relay": {
    resourceNodeId: "node-game-helios-relay",
    reserves: 0.5,
    deposits: [{ material: "metals", rarity: "uncommon" }],
    factionControl: null,
  },
  // Game node (authored flavor) — a Ring Syndicate mining drift, their
  // faction blurb ("resource extraction specialists") made literal.
  "game-ring-drift": {
    resourceNodeId: "node-game-ring-drift",
    reserves: 0.6,
    deposits: [
      { material: "silicates", rarity: "common" },
      { material: "rare", rarity: "rare" },
    ],
    factionControl: null,
  },
};
