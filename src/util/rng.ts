export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a, for text seeds. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

/** Deterministic 0..1 */
export function hash2(seed: number, x: number, z: number): number {
  let h = (seed ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(z | 0, 0x165667b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function hash3(seed: number, x: number, y: number, z: number): number {
  return hash2(seed ^ Math.imul(y | 0, 0x5bd1e995), x, z);
}

export function chunkRng(seed: number, cx: number, cz: number, salt: number): () => number {
  return mulberry32(Math.floor(hash2(seed ^ salt, cx, cz) * 4294967296));
}

/** Seed input: empty → random; numeric → parseInt; otherwise hashString. */
export function parseSeed(input: string): number {
  const s = input.trim();
  if (s === '') return (Math.random() * 4294967296) >>> 0;
  if (/^-?\d+$/.test(s)) return parseInt(s, 10) | 0;
  return hashString(s) | 0;
}
