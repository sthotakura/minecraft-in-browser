import { B, I } from '../world/ids';
import type { Recipe } from './crafting';

const shaped = (pattern: string[], key: Record<string, number>, id: number, count = 1): Recipe =>
  ({ type: 'shaped', pattern, key, result: { id, count } });
const shapeless = (ingredients: number[], id: number, count = 1): Recipe =>
  ({ type: 'shapeless', ingredients, result: { id, count } });

export const RECIPES: Recipe[] = [
  shapeless([B.LOG], B.PLANKS, 4),
  shaped(['P', 'P'], { P: B.PLANKS }, I.STICK, 4),
  shaped(['PP', 'PP'], { P: B.PLANKS }, B.CRAFTING_TABLE),
  shaped(['c', 'S'], { c: I.COAL, S: I.STICK }, B.TORCH, 4),
  shaped(['CCC', 'C C', 'CCC'], { C: B.COBBLESTONE }, B.FURNACE),
  shaped(['##', '##'], { '#': B.STONE }, B.STONE_BRICKS, 4),
  shapeless([B.STONE, B.STONE, B.SAND, B.SAND], B.BRICKS, 4),
  shaped(['III', 'III', 'III'], { I: I.IRON_INGOT }, B.IRON_BLOCK),
  shapeless([B.IRON_BLOCK], I.IRON_INGOT, 9),
  shaped([' T ', 'TGT', ' T '], { T: B.TORCH, G: B.GLASS }, B.LAMP),
];

/** Tier materials in tier order: wood, stone, iron, crystal. */
export const TIER_MATERIALS = [B.PLANKS, B.COBBLESTONE, I.IRON_INGOT, I.CRYSTAL];

TIER_MATERIALS.forEach((X, t) => {
  const base = 270 + t * 4;
  RECIPES.push(
    shaped(['XXX', ' S ', ' S '], { X, S: I.STICK }, base + 0),
    shaped(['XX', 'XS', ' S'], { X, S: I.STICK }, base + 1),
    shaped(['X', 'S', 'S'], { X, S: I.STICK }, base + 2),
    shaped(['X', 'X', 'S'], { X, S: I.STICK }, base + 3),
  );
});
