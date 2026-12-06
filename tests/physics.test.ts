import { describe, it, expect } from 'vitest';
import { makeBody, moveBody, SolidFn } from '../src/player/physics';

const setOf = (blocks: [number, number, number][]) => {
  const s = new Set(blocks.map((b) => b.join(',')));
  return ((x, y, z) => s.has(`${x},${y},${z}`)) as SolidFn;
};
const floor: SolidFn = (_x, y) => y < 10;

describe('physics', () => {
  it('body dropped onto a floor lands with onGround and pos.y = floor top', () => {
    const b = makeBody(0.5, 15, 0.5, 0.3, 1.8);
    for (let i = 0; i < 120; i++) { b.vel[1] -= 32 / 60; moveBody(b, 1 / 60, floor); }
    expect(b.onGround).toBe(true);
    expect(b.pos[1]).toBe(10);
  });

  it('fast fall does not tunnel', () => {
    const b = makeBody(0.5, 30, 0.5, 0.3, 1.8);
    b.vel[1] = -200;
    moveBody(b, 0.1, floor);
    moveBody(b, 0.1, floor);
    expect(b.pos[1]).toBeCloseTo(10, 9);
    expect(b.pos[1]).toBeGreaterThanOrEqual(10);
  });

  it('moving into a wall stops at wall - halfW', () => {
    const wall: SolidFn = (x, y) => y < 10 || x >= 5;
    const b = makeBody(2.5, 10, 0.5, 0.3, 1.8);
    for (let i = 0; i < 60; i++) { b.vel[0] = 5; b.vel[1] -= 32 / 60; moveBody(b, 1 / 60, wall); }
    expect(b.pos[0]).toBeCloseTo(5 - 0.3, 9);
    expect(b.hitWall).toBe(true);
  });

  it('negative wall', () => {
    const wall: SolidFn = (x, y) => y < 10 || x < -5;
    const b = makeBody(-2.5, 10, 0.5, 0.3, 1.8);
    for (let i = 0; i < 60; i++) { b.vel[0] = -5; b.vel[1] -= 32 / 60; moveBody(b, 1 / 60, wall); }
    expect(b.pos[0]).toBeCloseTo(-5 + 0.3, 9);
  });

  it('sliding along a wall in z is not blocked by the wall in x', () => {
    const wall: SolidFn = (x, y) => y < 10 || x >= 5;
    const b = makeBody(4.7, 10, 0.5, 0.3, 1.8); // touching wall
    const z0 = b.pos[2];
    for (let i = 0; i < 30; i++) { b.vel[0] = 2; b.vel[2] = 4; b.vel[1] -= 32 / 60; moveBody(b, 1 / 60, wall); }
    expect(b.pos[0]).toBeCloseTo(4.7, 9);
    expect(b.pos[2] - z0).toBeGreaterThan(1.5);
  });

  it('a 1-block step blocks horizontal movement', () => {
    const step: SolidFn = (x, y) => y < 10 || (x >= 3 && y < 11);
    const b = makeBody(1.5, 10, 0.5, 0.3, 1.8);
    for (let i = 0; i < 60; i++) { b.vel[0] = 4; b.vel[1] -= 32 / 60; moveBody(b, 1 / 60, step); }
    expect(b.pos[0]).toBeCloseTo(3 - 0.3, 9);
  });

  it('jumping clears a 1-block step but not a 2-block one', () => {
    const run = (stepH: number) => {
      const step: SolidFn = (x, y) => y < 10 || (x >= 3 && y < 10 + stepH);
      const b = makeBody(2.0, 10, 0.5, 0.3, 1.8);
      b.onGround = true;
      for (let i = 0; i < 90; i++) {
        if (b.onGround && i < 5) b.vel[1] = 9;
        b.vel[0] = 4; b.vel[1] -= 32 / 60;
        moveBody(b, 1 / 60, step);
      }
      return b.pos[0];
    };
    expect(run(1)).toBeGreaterThan(3.5);
    expect(run(2)).toBeCloseTo(2.7, 6);
  });

  it('uses the given set helper', () => {
    const s = setOf([[0, 0, 0]]);
    expect(s(0, 0, 0)).toBe(true);
    expect(s(1, 0, 0)).toBe(false);
  });
});
