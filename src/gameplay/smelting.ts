import { B, I } from '../world/ids';
import { ITEMS, Slot, maxStackOf } from '../world/items';

export interface FurnaceState {
  input: Slot;
  fuel: Slot;
  output: Slot;
  burnLeft: number;
  burnTotal: number;
  cook: number;
  /** face index 0, 1, 4 or 5 (see FACES) */
  facing: number;
}

export const COOK_TIME = 5;

export const SMELTING: Record<number, number> = {
  [B.SAND]: B.GLASS,
  [B.IRON_ORE]: I.IRON_INGOT,
  [B.GOLD_ORE]: I.GOLD_INGOT,
  [I.RAW_MEAT]: I.COOKED_MEAT,
  [B.COBBLESTONE]: B.STONE,
  [B.LOG]: I.COAL,
};

export function newFurnace(facing: number): FurnaceState {
  return { input: null, fuel: null, output: null, burnLeft: 0, burnTotal: 0, cook: 0, facing };
}

export function fuelValue(id: number): number {
  return ITEMS[id]?.fuel ?? 0;
}

export function smeltResult(id: number): number | undefined {
  return SMELTING[id];
}

/** Is there something to smelt with room in the output? */
export function canSmelt(f: FurnaceState): boolean {
  if (!f.input) return false;
  const r = SMELTING[f.input.id];
  if (r === undefined) return false;
  if (!f.output) return true;
  return f.output.id === r && f.output.count < maxStackOf(r);
}

/** One 20 Hz tick (dt = 0.05 s). Returns true if anything changed. */
export function tickFurnace(f: FurnaceState, dt = 0.05): boolean {
  let changed = false;
  const smeltable = canSmelt(f);
  if (f.burnLeft <= 0 && smeltable && f.fuel && fuelValue(f.fuel.id) > 0) {
    const v = fuelValue(f.fuel.id);
    f.fuel.count--;
    if (f.fuel.count <= 0) f.fuel = null;
    f.burnLeft = f.burnTotal = v;
    changed = true;
  }
  if (f.burnLeft > 0) {
    f.burnLeft = Math.max(0, f.burnLeft - dt);
    if (smeltable) {
      f.cook += dt;
      if (f.cook >= COOK_TIME - 1e-9) {
        const r = SMELTING[f.input!.id];
        if (f.output) f.output.count++;
        else f.output = { id: r, count: 1 };
        f.input!.count--;
        if (f.input!.count <= 0) f.input = null;
        f.cook = 0;
      }
    }
    changed = true;
  }
  if (!f.input && f.cook !== 0) { f.cook = 0; changed = true; }
  return changed;
}
