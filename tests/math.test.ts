import { describe, it, expect } from 'vitest';
import { mod, clamp, lerp, smoothstep } from '../src/util/math';

describe('math', () => {
  it('mod handles negatives', () => {
    expect(mod(-1, 16)).toBe(15);
    expect(mod(-16, 16)).toBe(0);
    expect(mod(-17, 16)).toBe(15);
    expect(mod(5, 16)).toBe(5);
    expect(mod(16, 16)).toBe(0);
  });
  it('bit ops match floor division for ints', () => {
    for (const x of [-33, -17, -16, -1, 0, 1, 15, 16, 31]) {
      expect(x >> 4).toBe(Math.floor(x / 16));
      expect(x & 15).toBe(mod(x, 16));
    }
  });
  it('clamp/lerp/smoothstep', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(lerp(0, 10, 0.5)).toBe(5);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5);
    expect(smoothstep(0, 1, 2)).toBe(1);
  });
});
