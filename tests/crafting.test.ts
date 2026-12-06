import { describe, it, expect } from 'vitest';
import { matchRecipe } from '../src/gameplay/crafting';
import { RECIPES, TIER_MATERIALS } from '../src/gameplay/recipes';
import { B, I } from '../src/world/ids';

const P = B.PLANKS, S = I.STICK, C = B.COBBLESTONE, L = B.LOG, _ = 0;
const res = (grid: number[], w: number) => matchRecipe(grid, w, RECIPES)?.result ?? null;

describe('crafting', () => {
  it('log → 4 planks (shapeless, anywhere)', () => {
    expect(res([L, _, _, _], 2)).toEqual({ id: P, count: 4 });
    expect(res([_, _, _, _, _, _, _, _, L], 3)).toEqual({ id: P, count: 4 });
  });
  it('sticks, crafting table, torches', () => {
    expect(res([P, _, P, _], 2)).toEqual({ id: S, count: 4 });
    expect(res([_, P, _, P], 2)).toEqual({ id: S, count: 4 });
    expect(res([P, P, P, P], 2)).toEqual({ id: B.CRAFTING_TABLE, count: 1 });
    expect(res([I.COAL, _, S, _], 2)).toEqual({ id: B.TORCH, count: 4 });
  });
  it('furnace needs the ring', () => {
    expect(res([C, C, C, C, _, C, C, C, C], 3)).toEqual({ id: B.FURNACE, count: 1 });
    expect(res([C, C, C, C, C, C, C, C, C], 3)).toBeNull();
  });
  it('every tool tier', () => {
    TIER_MATERIALS.forEach((X, t) => {
      const base = 270 + t * 4;
      expect(res([X, X, X, _, S, _, _, S, _], 3)?.id).toBe(base);
      expect(res([X, X, _, X, S, _, _, S, _], 3)?.id).toBe(base + 1);
      expect(res([_, X, _, _, S, _, _, S, _], 3)?.id).toBe(base + 2);
      expect(res([_, _, X, _, _, X, _, _, S], 3)?.id).toBe(base + 3);
    });
  });
  it('mirrored axe matches', () => {
    expect(res([_, P, P, _, S, P, _, S, _], 3)?.id).toBe(I.WOOD_AXE);
    expect(res([P, P, _, P, S, _, _, S, _], 3)?.id).toBe(I.WOOD_AXE);
  });
  it('a shaped recipe placed anywhere in the 3x3 matches', () => {
    expect(res([_, _, _, _, P, P, _, P, P], 3)?.id).toBe(B.CRAFTING_TABLE);
    expect(res([P, P, _, P, P, _, _, _, _], 3)?.id).toBe(B.CRAFTING_TABLE);
    expect(res([_, _, P, _, _, P, _, _, _], 3)?.id).toBe(S);
  });
  it('a 3x3 recipe never matches in 2x2', () => {
    expect(res([C, C, C, C], 2)?.id).not.toBe(B.FURNACE);
    expect(res([P, P, _, S], 2)).toBeNull();
  });
  it('shapeless in any order', () => {
    expect(res([B.SAND, B.STONE, B.STONE, B.SAND], 2)).toEqual({ id: B.BRICKS, count: 4 });
    expect(res([B.STONE, B.SAND, B.SAND, B.STONE], 2)).toEqual({ id: B.BRICKS, count: 4 });
    expect(res([B.STONE, B.STONE, B.STONE, B.STONE], 2)).toEqual({ id: B.STONE_BRICKS, count: 4 });
  });
  it('iron block both ways, lamp', () => {
    const ii = I.IRON_INGOT;
    expect(res([ii, ii, ii, ii, ii, ii, ii, ii, ii], 3)).toEqual({ id: B.IRON_BLOCK, count: 1 });
    expect(res([B.IRON_BLOCK, _, _, _], 2)).toEqual({ id: ii, count: 9 });
    const T = B.TORCH, G = B.GLASS;
    expect(res([_, T, _, T, G, T, _, T, _], 3)).toEqual({ id: B.LAMP, count: 1 });
  });
  it('empty grid and junk', () => {
    expect(res([_, _, _, _], 2)).toBeNull();
    expect(res([B.DIRT, _, _, _], 2)).toBeNull();
  });
});
