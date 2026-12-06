import { describe, it, expect } from 'vitest';
import { newFurnace, tickFurnace } from '../src/gameplay/smelting';
import { B, I } from '../src/world/ids';

describe('furnace', () => {
  it('smelts iron ore with coal', () => {
    const f = newFurnace(5);
    f.input = { id: B.IRON_ORE, count: 3 };
    f.fuel = { id: I.COAL, count: 1 };
    for (let i = 0; i < 20 * 16; i++) tickFurnace(f);
    expect(f.output).toEqual({ id: I.IRON_INGOT, count: 3 });
    expect(f.input).toBeNull();
    expect(f.fuel).toBeNull();
    expect(f.burnLeft).toBeGreaterThan(0);
  });
  it('does not burn fuel without something to smelt', () => {
    const f = newFurnace(5);
    f.fuel = { id: I.COAL, count: 1 };
    for (let i = 0; i < 100; i++) tickFurnace(f);
    expect(f.fuel).toEqual({ id: I.COAL, count: 1 });
  });
  it('a stick burns 2.5 s: not enough for one item', () => {
    const f = newFurnace(5);
    f.input = { id: B.SAND, count: 1 };
    f.fuel = { id: I.STICK, count: 1 };
    for (let i = 0; i < 20 * 6; i++) tickFurnace(f);
    expect(f.output).toBeNull();
    expect(f.cook).toBeCloseTo(2.5, 1);
  });
  it('stops when output is full or different', () => {
    const f = newFurnace(5);
    f.input = { id: B.SAND, count: 5 };
    f.output = { id: I.COAL, count: 1 };
    f.fuel = { id: I.COAL, count: 5 };
    for (let i = 0; i < 200; i++) tickFurnace(f);
    expect(f.fuel!.count).toBe(5);
  });
});
