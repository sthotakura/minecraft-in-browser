import { describe, it, expect } from 'vitest';
import { Chunk } from '../src/world/Chunk';
import { meshChunk, FACES } from '../src/render/ChunkMesher';
import { B } from '../src/world/ids';

function single(setup: (c: Chunk) => void) {
  const c = new Chunk(0, 0);
  setup(c);
  c.light.fill(0xf0);
  c.computeHeightMap();
  return meshChunk([null, null, null, null, c, null, null, null, null]);
}

describe('mesher', () => {
  it('single stone block → 6 faces', () => {
    const m = single((c) => c.set(5, 10, 5, B.STONE));
    expect(m.opaque.vertexCount).toBe(24);
    expect(m.opaque.indices.length).toBe(36);
  });
  it('two adjacent stone blocks → 10 faces', () => {
    const m = single((c) => { c.set(5, 10, 5, B.STONE); c.set(6, 10, 5, B.STONE); });
    expect(m.opaque.vertexCount).toBe(40);
  });
  it('stone next to glass still draws the face toward glass', () => {
    const m = single((c) => { c.set(5, 10, 5, B.STONE); c.set(6, 10, 5, B.GLASS); });
    // stone 6 faces + glass 6 faces (glass is not opaque, so stone's face toward it is drawn, and glass's face toward stone is hidden)
    expect(m.opaque.vertexCount).toBe((6 + 5) * 4);
  });
  it('water next to water draws no shared face', () => {
    const m = single((c) => { c.set(5, 10, 5, B.WATER); c.set(6, 10, 5, B.WATER); });
    expect(m.translucent.vertexCount).toBe(10 * 4);
    expect(m.opaque.vertexCount).toBe(0);
  });
  it('face windings are CCW from outside', () => {
    for (const f of FACES) {
      const [a, b, c] = f.corners;
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      expect(n.map((v) => v + 0)).toEqual([...f.dir].map((v) => v + 0));
    }
  });
  it('indices are within vertex count', () => {
    const m = single((c) => { for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) { c.set(x, 0, z, B.STONE); if ((x + z) % 3 === 0) c.set(x, 1, z, B.TORCH); } });
    for (const d of [m.opaque, m.translucent]) for (const i of d.indices) expect(i).toBeLessThan(d.vertexCount);
  });
});
