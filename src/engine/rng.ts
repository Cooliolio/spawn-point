/**
 * Seeded PRNG for game logic.
 *
 * The game RNG must only be used by Stage.roll(), always in the same stage order,
 * so that a seed replays the exact same life. Visual randomness (particles, wobble)
 * must use Math.random or a separate Rng, never the game one.
 */

export interface Rng {
  /** Uniform float in [0, 1). */
  next(): number;
}

/** cyrb128: hashes a string into four 32-bit seeds for sfc32. */
export function cyrb128(str: string): [number, number, number, number] {
  let h1 = 1779033703,
    h2 = 3144134277,
    h3 = 1013904242,
    h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

/** sfc32: small fast counter PRNG, 128-bit state. */
export function sfc32(a: number, b: number, c: number, d: number): Rng {
  return {
    next() {
      a |= 0;
      b |= 0;
      c |= 0;
      d |= 0;
      const t = (((a + b) | 0) + d) | 0;
      d = (d + 1) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11);
      c = (c + t) | 0;
      return (t >>> 0) / 4294967296;
    },
  };
}

export function createRng(seed: string): Rng {
  const rng = sfc32(...cyrb128(seed));
  // Discard the first outputs: sfc32 mixes poorly for the first few draws.
  for (let i = 0; i < 12; i++) rng.next();
  return rng;
}

const SEED_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
export const SEED_PATTERN = /^[0-9a-z]{6}$/;
/** Seeds accepted from a URL (lenient, so hand-typed seeds also work). */
export const URL_SEED_PATTERN = /^[0-9a-z]{1,16}$/;

/** A fresh random seed (uses crypto, not the game RNG). */
export function randomSeed(length = 6): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  // 252 = 7 × 36: reject the top values to avoid modulo bias.
  let out = "";
  while (out.length < length) {
    for (const b of bytes) {
      if (b < 252 && out.length < length) out += SEED_ALPHABET[b % 36];
    }
    crypto.getRandomValues(bytes);
  }
  return out;
}
