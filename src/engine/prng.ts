/**
 * Deterministic Mulberry32 PRNG and seeded spatial helpers.
 * Guarantees reproducible universe geometry and particle distributions per seed.
 */
export function createSeededRng(seed: number): () => number {
  let state = (seed | 0) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededRange(rng: () => number, min: number, max: number): number {
  return min + (max - min) * rng();
}

export function seededGaussian(rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

export function normalizeSeed(input: number): number {
  if (!Number.isFinite(input)) return 2027;
  const clamped = Math.abs(Math.floor(input)) % 999999;
  return clamped === 0 ? 2027 : clamped;
}

export function formatSeedHex(seed: number): string {
  return `0x${normalizeSeed(seed).toString(16).toUpperCase().padStart(6, '0')}`;
}
