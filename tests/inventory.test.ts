import { describe, it, expect } from 'vitest';
import { Inventory } from '../src/gameplay/Inventory';
import { B, I } from '../src/world/ids';

describe('Inventory', () => {
  it('merges into existing stacks, hotbar first', () => {
    const inv = new Inventory();
    inv.slots[3] = { id: B.DIRT, count: 60 };
    inv.slots[20] = { id: B.DIRT, count: 10 };
    expect(inv.add(B.DIRT, 10)).toBe(0);
    expect(inv.slots[3]!.count).toBe(64);
    expect(inv.slots[20]!.count).toBe(16);
  });
  it('fills empty slots after merging', () => {
    const inv = new Inventory();
    expect(inv.add(B.STONE, 130)).toBe(0);
    expect(inv.slots[0]!.count).toBe(64);
    expect(inv.slots[1]!.count).toBe(64);
    expect(inv.slots[2]!.count).toBe(2);
    expect(inv.count(B.STONE)).toBe(130);
  });
  it('overflow returns leftover', () => {
    const inv = new Inventory();
    for (let i = 0; i < 36; i++) inv.slots[i] = { id: B.SAND, count: 64 };
    inv.slots[5] = { id: B.DIRT, count: 50 };
    expect(inv.add(B.DIRT, 20)).toBe(6);
    expect(inv.add(B.GLASS, 3)).toBe(3);
  });
  it('tools do not stack and carry durability', () => {
    const inv = new Inventory();
    expect(inv.add(I.WOOD_PICKAXE, 1)).toBe(0);
    expect(inv.add(I.WOOD_PICKAXE, 1, 10)).toBe(0);
    expect(inv.slots[0]).toEqual({ id: I.WOOD_PICKAXE, count: 1, durability: 64 });
    expect(inv.slots[1]).toEqual({ id: I.WOOD_PICKAXE, count: 1, durability: 10 });
  });
  it('removeFromSlot and serialize round trip', () => {
    const inv = new Inventory();
    inv.add(B.LOG, 5);
    const r = inv.removeFromSlot(0, 2);
    expect(r).toEqual({ id: B.LOG, count: 2 });
    expect(inv.slots[0]!.count).toBe(3);
    inv.removeFromSlot(0, 10);
    expect(inv.slots[0]).toBeNull();
    inv.add(I.APPLE, 3);
    const inv2 = new Inventory();
    inv2.deserialize(inv.serialize());
    expect(inv2.slots[0]).toEqual({ id: I.APPLE, count: 3 });
  });
});
