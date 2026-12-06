import type { Slot } from '../world/items';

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

export function newFurnace(facing: number): FurnaceState {
  return { input: null, fuel: null, output: null, burnLeft: 0, burnTotal: 0, cook: 0, facing };
}
