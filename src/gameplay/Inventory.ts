import { ITEMS, Slot, maxStackOf } from '../world/items';

export const INVENTORY_SIZE = 36;
export const HOTBAR_SIZE = 9;

export function makeStack(id: number, count: number, durability?: number): Slot {
  const tool = ITEMS[id]?.tool;
  if (tool) return { id, count: 1, durability: durability ?? tool.durability };
  return { id, count };
}

export class Inventory {
  slots: Slot[] = new Array(INVENTORY_SIZE).fill(null);
  cursor: Slot = null;
  /** Bumped on every change, so the UI can redraw only when needed. */
  version = 0;

  changed(): void { this.version++; }

  /** Merge into existing stacks (hotbar first), then empty slots. Returns leftover count. */
  add(id: number, count: number, durability?: number): number {
    const max = maxStackOf(id);
    let left = count;
    if (max > 1) {
      for (let i = 0; i < INVENTORY_SIZE && left > 0; i++) {
        const s = this.slots[i];
        if (s && s.id === id && s.count < max) {
          const n = Math.min(max - s.count, left);
          s.count += n; left -= n;
        }
      }
    }
    for (let i = 0; i < INVENTORY_SIZE && left > 0; i++) {
      if (!this.slots[i]) {
        const n = Math.min(max, left);
        this.slots[i] = makeStack(id, n, durability);
        left -= n;
      }
    }
    if (left !== count) this.changed();
    return left;
  }

  /** Can `count` of `id` fit entirely? */
  canFit(id: number, count: number): number {
    const max = maxStackOf(id);
    let room = 0;
    for (const s of this.slots) {
      if (!s) room += max;
      else if (s.id === id && max > 1) room += max - s.count;
      if (room >= count) return count;
    }
    return room;
  }

  removeFromSlot(i: number, n: number): Slot {
    const s = this.slots[i];
    if (!s) return null;
    const k = Math.min(n, s.count);
    s.count -= k;
    const out: Slot = { id: s.id, count: k, ...(s.durability !== undefined ? { durability: s.durability } : {}) };
    if (s.count <= 0) this.slots[i] = null;
    this.changed();
    return out;
  }

  count(id: number): number {
    let n = 0;
    for (const s of this.slots) if (s && s.id === id) n += s.count;
    return n;
  }

  clear(): void {
    this.slots.fill(null);
    this.cursor = null;
    this.changed();
  }

  serialize(): Slot[] {
    return this.slots.map((s) => (s ? { ...s } : null));
  }

  deserialize(arr: Slot[] | undefined): void {
    this.slots = new Array(INVENTORY_SIZE).fill(null);
    if (arr) for (let i = 0; i < INVENTORY_SIZE && i < arr.length; i++) {
      const s = arr[i];
      if (s && ITEMS[s.id] && s.count > 0) this.slots[i] = { ...s };
    }
    this.changed();
  }
}
