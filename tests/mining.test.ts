import { describe, it, expect } from 'vitest';
import { breakTime, canHarvest } from '../src/gameplay/mining';
import { BLOCKS } from '../src/world/blocks';
import { B } from '../src/world/ids';

const pick = (tier: number) => ({ type: 'pickaxe' as const, tier });
const axe = (tier: number) => ({ type: 'axe' as const, tier });

describe('mining', () => {
  const stone = BLOCKS[B.STONE], dirt = BLOCKS[B.DIRT], log = BLOCKS[B.LOG], iron = BLOCKS[B.IRON_ORE];
  it('stone by hand: slow and no drop', () => {
    expect(breakTime(stone)).toBeCloseTo(1.5 * 5);
    expect(canHarvest(stone)).toBe(false);
  });
  it('stone with wooden pickaxe', () => {
    expect(breakTime(stone, pick(1))).toBeCloseTo(1.5 * 1.5 / 2);
    expect(canHarvest(stone, pick(1))).toBe(true);
  });
  it('iron ore needs stone pickaxe', () => {
    expect(canHarvest(iron, pick(1))).toBe(false);
    expect(breakTime(iron, pick(1))).toBeCloseTo(3 * 5 / 2);
    expect(canHarvest(iron, pick(2))).toBe(true);
    expect(breakTime(iron, pick(2))).toBeCloseTo(3 * 1.5 / 4);
  });
  it('gold/crystal need iron pickaxe', () => {
    expect(canHarvest(BLOCKS[B.GOLD_ORE], pick(2))).toBe(false);
    expect(canHarvest(BLOCKS[B.CRYSTAL_ORE], pick(3))).toBe(true);
  });
  it('dirt and logs harvestable by hand; matching tool speeds up', () => {
    expect(canHarvest(dirt)).toBe(true);
    expect(breakTime(dirt)).toBeCloseTo(0.75);
    expect(breakTime(log)).toBeCloseTo(3);
    expect(breakTime(log, axe(4))).toBeCloseTo(3 / 8);
    expect(breakTime(log, pick(4))).toBeCloseTo(3); // wrong tool
  });
  it('instant and unbreakable', () => {
    expect(breakTime(BLOCKS[B.TORCH])).toBe(0);
    expect(breakTime(BLOCKS[B.BEDROCK], pick(4))).toBe(Infinity);
    expect(canHarvest(BLOCKS[B.BEDROCK], pick(4))).toBe(false);
  });
});
