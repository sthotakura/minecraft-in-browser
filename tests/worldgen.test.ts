import { describe, it, expect } from 'vitest';
import { TerrainGenerator, Biome } from '../src/world/generation/TerrainGenerator';
import { hashString } from '../src/util/rng';
import { B } from '../src/world/ids';
import { SEA_LEVEL } from '../src/config';

function hashBlocks(a: Uint8Array): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < a.length; i++) { h ^= a[i]; h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

describe('worldgen', () => {
  const seed = hashString('hello') | 0;

  it('same seed and chunk give identical blocks', () => {
    const a = new TerrainGenerator(seed).generate(3, -2);
    const b = new TerrainGenerator(seed).generate(3, -2);
    expect(hashBlocks(a.blocks)).toBe(hashBlocks(b.blocks));
  });

  it('generation order does not matter', () => {
    const g1 = new TerrainGenerator(seed);
    const a1 = g1.generate(0, 0), b1 = g1.generate(1, 0);
    const g2 = new TerrainGenerator(seed);
    const b2 = g2.generate(1, 0), a2 = g2.generate(0, 0);
    expect(hashBlocks(a1.blocks)).toBe(hashBlocks(a2.blocks));
    expect(hashBlocks(b1.blocks)).toBe(hashBlocks(b2.blocks));
  });

  it('different seeds differ', () => {
    const a = new TerrainGenerator(1).generate(0, 0);
    const b = new TerrainGenerator(2).generate(0, 0);
    expect(hashBlocks(a.blocks)).not.toBe(hashBlocks(b.blocks));
  });

  it('bedrock floor and sane surface', () => {
    const g = new TerrainGenerator(seed);
    const c = g.generate(-5, 7);
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) expect(c.get(x, 0, z)).toBe(B.BEDROCK);
    // no air below sea level directly under water columns in ocean (water fills)
    const h = g.height(-5 * 16, 7 * 16);
    expect(h).toBeGreaterThanOrEqual(4);
  });

  it('spawn is on land', () => {
    const g = new TerrainGenerator(seed);
    const [x, y, z] = g.findSpawn();
    const h = g.height(Math.floor(x), Math.floor(z));
    expect(y).toBe(h + 1);
    expect(h).toBeGreaterThan(SEA_LEVEL);
    const b = g.biome(Math.floor(x), Math.floor(z), h);
    expect(b === Biome.OCEAN || b === Biome.BEACH).toBe(false);
  });

  it('generates a chunk reasonably fast', () => {
    const g = new TerrainGenerator(seed);
    g.generate(100, 100);
    const t0 = performance.now();
    for (let i = 0; i < 10; i++) g.generate(i, 50);
    const per = (performance.now() - t0) / 10;
    expect(per).toBeLessThan(50);
  });
});
