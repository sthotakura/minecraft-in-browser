import { BLOCKS, ToolType } from './blocks';
import { B, I } from './ids';

export interface ItemDef {
  id: number; name: string; displayName: string;
  icon: string;
  maxStack: number;
  blockId?: number;
  tool?: { type: ToolType; tier: number; durability: number; damage: number };
  food?: number;
  fuel?: number;
}

export type Slot = { id: number; count: number; durability?: number } | null;

export const ITEMS: (ItemDef | undefined)[] = [];

// Block items share ids with blocks. Air and water have no item.
for (const b of BLOCKS) {
  if (b.id === B.AIR || b.id === B.WATER) continue;
  ITEMS[b.id] = { id: b.id, name: b.name, displayName: b.displayName, icon: b.tex.side, maxStack: 64, blockId: b.id };
}
ITEMS[B.PLANKS]!.fuel = 15;
ITEMS[B.LOG]!.fuel = 15;
ITEMS[B.CRAFTING_TABLE]!.fuel = 15;

function item(id: number, name: string, displayName: string, extra: Partial<ItemDef> = {}): void {
  ITEMS[id] = { id, name, displayName, icon: name, maxStack: 64, ...extra };
}

item(I.STICK, 'stick', 'Stick', { fuel: 2.5 });
item(I.COAL, 'coal', 'Coal', { fuel: 40 });
item(I.IRON_INGOT, 'iron_ingot', 'Iron Ingot');
item(I.GOLD_INGOT, 'gold_ingot', 'Gold Ingot');
item(I.CRYSTAL, 'crystal', 'Crystal');
item(I.APPLE, 'apple', 'Apple', { food: 4 });
item(I.RAW_MEAT, 'raw_meat', 'Raw Meat', { food: 3 });
item(I.COOKED_MEAT, 'cooked_meat', 'Cooked Meat', { food: 8 });

export const TIER_NAMES = ['wood', 'stone', 'iron', 'crystal'] as const;
const TIER_LABEL = ['Wooden', 'Stone', 'Iron', 'Crystal'];
const DURABILITY = [64, 128, 256, 1024];
const TOOL_KINDS: { type: Exclude<ToolType, null>; label: string; dmg: number[] }[] = [
  { type: 'pickaxe', label: 'Pickaxe', dmg: [2, 3, 4, 5] },
  { type: 'axe', label: 'Axe', dmg: [3, 4, 5, 6] },
  { type: 'shovel', label: 'Shovel', dmg: [2, 3, 4, 5] },
  { type: 'sword', label: 'Sword', dmg: [4, 5, 6, 7] },
];
for (let t = 0; t < 4; t++) {
  for (let k = 0; k < 4; k++) {
    const id = 270 + t * 4 + k;
    const kind = TOOL_KINDS[k];
    const name = `${TIER_NAMES[t]}_${kind.type}`;
    item(id, name, `${TIER_LABEL[t]} ${kind.label}`, {
      maxStack: 1,
      tool: { type: kind.type, tier: t + 1, durability: DURABILITY[t], damage: kind.dmg[t] },
    });
  }
}

export const TIER_SPEED = [1, 2, 4, 6, 8];

export function getItem(id: number): ItemDef | undefined {
  return ITEMS[id];
}

export function allItemIds(): number[] {
  const out: number[] = [];
  for (let i = 0; i < ITEMS.length; i++) if (ITEMS[i]) out.push(i);
  return out;
}

export function maxStackOf(id: number): number {
  return ITEMS[id]?.maxStack ?? 64;
}

export function attackDamage(id: number | undefined): number {
  if (id === undefined) return 1;
  return ITEMS[id]?.tool?.damage ?? 1;
}
