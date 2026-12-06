import { describe, it, expect } from 'vitest';
import { raycastVoxels, rayAABB } from '../src/player/raycast';

const only = (bx: number, by: number, bz: number) => (x: number, y: number, z: number) => x === bx && y === by && z === bz;

describe('raycast', () => {
  it('axis-aligned +X', () => {
    const h = raycastVoxels(0.5, 0.5, 0.5, 1, 0, 0, 10, only(4, 0, 0))!;
    expect([h.x, h.y, h.z]).toEqual([4, 0, 0]);
    expect([h.nx, h.ny, h.nz]).toEqual([-1, 0, 0]);
    expect(h.dist).toBeCloseTo(3.5);
  });
  it('axis-aligned -Y onto floor', () => {
    const h = raycastVoxels(0.5, 5.5, 0.5, 0, -1, 0, 10, (_x, y) => y <= 1)!;
    expect([h.x, h.y, h.z]).toEqual([0, 1, 0]);
    expect([h.nx, h.ny, h.nz]).toEqual([0, 1, 0]);
  });
  it('axis-aligned -Z', () => {
    const h = raycastVoxels(0.5, 0.5, 0.5, 0, 0, -1, 10, only(0, 0, -3))!;
    expect([h.x, h.y, h.z]).toEqual([0, 0, -3]);
    expect([h.nx, h.ny, h.nz]).toEqual([0, 0, 1]);
  });
  it('diagonal ray', () => {
    const d = Math.SQRT1_2;
    const h = raycastVoxels(0.5, 0.5, 0.5, d, d, 0, 10, only(2, 3, 0))!;
    expect(h).not.toBeNull();
    expect([h.x, h.y, h.z]).toEqual([2, 3, 0]);
    // enters from below (y face) or from -x
    expect(Math.abs(h.nx) + Math.abs(h.ny) + Math.abs(h.nz)).toBe(1);
  });
  it('diagonal hits wall face', () => {
    const v = [1, 0.2, 0.3]; const l = Math.hypot(...v);
    const h = raycastVoxels(0.5, 10.5, 0.5, v[0] / l, v[1] / l, v[2] / l, 10, (x) => x >= 4)!;
    expect(h.x).toBe(4);
    expect([h.nx, h.ny, h.nz]).toEqual([-1, 0, 0]);
  });
  it('negative coordinates', () => {
    const h = raycastVoxels(-0.5, 0.5, -0.5, -1, 0, 0, 10, only(-4, 0, -1))!;
    expect([h.x, h.y, h.z]).toEqual([-4, 0, -1]);
    expect([h.nx, h.ny, h.nz]).toEqual([1, 0, 0]);
    expect(h.dist).toBeCloseTo(2.5);
  });
  it('misses beyond max distance', () => {
    expect(raycastVoxels(0.5, 0.5, 0.5, 1, 0, 0, 3, only(10, 0, 0))).toBeNull();
  });
  it('rayAABB', () => {
    expect(rayAABB([0, 0, 0], [1, 0, 0], [2, -1, -1], [3, 1, 1])).toBeCloseTo(2);
    expect(rayAABB([0, 0, 0], [-1, 0, 0], [2, -1, -1], [3, 1, 1])).toBeNull();
    expect(rayAABB([2.5, 0, 0], [1, 0, 0], [2, -1, -1], [3, 1, 1])).toBe(0);
    expect(rayAABB([0, 5, 0], [1, 0, 0], [2, -1, -1], [3, 1, 1])).toBeNull();
  });
});
