import { describe, it, expect } from 'vitest';
import { Chunk } from '../src/world/Chunk';
import { CHUNK_VOLUME } from '../src/config';

describe('Chunk', () => {
  it('index math is unique and in range', () => {
    const seen = new Set<number>();
    for (let y = 0; y < 128; y += 7) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const i = Chunk.index(x, y, z);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(CHUNK_VOLUME);
      expect(seen.has(i)).toBe(false);
      seen.add(i);
    }
    expect(Chunk.index(15, 127, 15)).toBe(CHUNK_VOLUME - 1);
    expect(Chunk.index(1, 0, 0)).toBe(1);
    expect(Chunk.index(0, 0, 1)).toBe(16);
    expect(Chunk.index(0, 1, 0)).toBe(256);
  });
  it('get/set round-trip', () => {
    const c = new Chunk(-3, 4);
    c.set(5, 60, 9, 7);
    expect(c.get(5, 60, 9)).toBe(7);
    expect(c.get(5, 61, 9)).toBe(0);
    expect(c.blocks[Chunk.index(5, 60, 9)]).toBe(7);
  });
  it('heightMap', () => {
    const c = new Chunk(0, 0);
    c.set(2, 40, 3, 1);
    c.computeHeightMap();
    expect(c.heightMap[3 * 16 + 2]).toBe(40);
  });
});
