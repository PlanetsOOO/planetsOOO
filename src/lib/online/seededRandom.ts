/**
 * Deterministic PRNG (mulberry32) — for offline-authored-feeling procedural
 * content (asteroid field member placement) that must be identical across
 * reloads/sessions. Never used for anything claiming to be simulation truth.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic float in [min, max) from a seeded generator. */
export function randRange(rng: () => number, min: number, max: number): number {
  return min + rng() * (max - min);
}
