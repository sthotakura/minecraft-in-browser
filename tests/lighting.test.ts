import { describe, it, expect } from 'vitest';
import { World } from '../src/world/World';
import { Chunk, ChunkState } from '../src/world/Chunk';
import { B } from '../src/world/ids';
import { columnSkyLight } from '../src/world/lighting';

const sink = { upload() {}, remove() {} };

/** A flat world: stone up to y=40, air above, 5×5 chunks, all lit. */
function flatWorld(): World {
  const w = new World(1, 2, sink);
  for (let cz = -2; cz <= 2; cz++) for (let cx = -2; cx <= 2; cx++) {
    const c = new Chunk(cx, cz);
    for (let y = 0; y <= 40; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) c.set(x, y, z, B.STONE);
    c.computeHeightMap();
    columnSkyLight(c);
    w.chunks.set(`${cx},${cz}`, c);
  }
  w.stream(0, 0, { genMs: 1000, meshMs: 0, maxGen: 0 }); // lights chunks with all neighbours
  return w;
}
const sky = (w: World, x: number, y: number, z: number) => w.getLight(x, y, z) >> 4;
const blk = (w: World, x: number, y: number, z: number) => w.getLight(x, y, z) & 15;

describe('lighting', () => {
  it('column pass: sky above ground, dark below', () => {
    const w = flatWorld();
    expect(w.getChunk(0, 0)!.state).toBeGreaterThanOrEqual(ChunkState.Lit);
    expect(sky(w, 3, 41, 3)).toBe(15);
    expect(sky(w, 3, 40, 3)).toBe(0);
  });

  it('a dug shaft becomes lit from above, covering it darkens below', () => {
    const w = flatWorld();
    for (let y = 30; y <= 40; y++) w.setBlock(5, y, 5, B.AIR);
    expect(sky(w, 5, 30, 5)).toBe(15);
    // a side pocket at the bottom gets attenuated light
    w.setBlock(6, 30, 5, B.AIR);
    expect(sky(w, 6, 30, 5)).toBe(14);
    w.setBlock(5, 40, 5, B.STONE);
    expect(sky(w, 5, 30, 5)).toBe(0);
    expect(sky(w, 6, 30, 5)).toBe(0);
  });

  it('torch light falls off by 1 per block and is removed when broken', () => {
    const w = flatWorld();
    // tunnel along x at y=35
    for (let x = -10; x <= 10; x++) w.setBlock(x, 35, 0, B.AIR);
    w.setBlock(0, 35, 0, B.TORCH);
    expect(blk(w, 0, 35, 0)).toBe(14);
    expect(blk(w, 5, 35, 0)).toBe(9);
    expect(blk(w, -5, 35, 0)).toBe(9);
    expect(sky(w, 5, 35, 0)).toBe(0);
    w.setBlock(0, 35, 0, B.AIR);
    expect(blk(w, 5, 35, 0)).toBe(0);
  });

  it('light crosses chunk borders', () => {
    const w = flatWorld();
    for (let x = 10; x <= 22; x++) w.setBlock(x, 35, 0, B.AIR);
    w.setBlock(14, 35, 0, B.LAMP);
    expect(blk(w, 18, 35, 0)).toBe(11);
  });

  it('leaves filter sky light', () => {
    const w = flatWorld();
    w.setBlock(2, 45, 2, B.LEAVES);
    expect(sky(w, 2, 44, 2)).toBeLessThan(15);
    expect(sky(w, 2, 44, 2)).toBeGreaterThan(10);
  });

  it('relight cost is reasonable', () => {
    const w = flatWorld();
    const t0 = performance.now();
    for (let i = 0; i < 5; i++) w.setBlock(i, 40, 0, B.AIR);
    expect((performance.now() - t0) / 5).toBeLessThan(100);
  });
});
