// Pure (DOM-free) atlas layout: tile names → indices → UVs. Painting lives in textures.ts.
import { BLOCKS } from '../world/blocks';

export const TILE_NAMES: string[] = [
  'stone', 'cobblestone', 'dirt', 'grass_top', 'grass_side', 'snow', 'snow_side', 'sand',
  'sandstone_side', 'sandstone_top', 'gravel', 'log_side', 'log_top', 'planks', 'leaves', 'glass',
  'water', 'bedrock', 'coal_ore', 'iron_ore', 'gold_ore', 'crystal_ore', 'table_top', 'table_side',
  'furnace_side', 'furnace_top', 'furnace_front', 'torch', 'cactus_side', 'cactus_top', 'tall_grass', 'flower_red',
  'flower_yellow', 'bricks', 'stone_bricks', 'wool', 'iron_block', 'lamp',
  'crack_0', 'crack_1', 'crack_2', 'crack_3', 'crack_4', 'crack_5', 'crack_6', 'crack_7',
  'stick', 'coal', 'iron_ingot', 'gold_ingot', 'crystal', 'apple', 'raw_meat', 'cooked_meat',
];
for (const tier of ['wood', 'stone', 'iron', 'crystal']) {
  for (const kind of ['pickaxe', 'axe', 'shovel', 'sword']) TILE_NAMES.push(`${tier}_${kind}`);
}

export const TILE_INDEX = new Map<string, number>();
TILE_NAMES.forEach((n, i) => TILE_INDEX.set(n, i));

export function tileIndex(name: string): number {
  const i = TILE_INDEX.get(name);
  if (i === undefined) throw new Error(`Unknown tile ${name}`);
  return i;
}

export interface UV { u0: number; v0: number; u1: number; v1: number }
const E = 0.0005;

export function tileUVByIndex(i: number): UV {
  const c = i & 15, r = i >> 4;
  return { u0: c / 16 + E, u1: (c + 1) / 16 - E, v1: 1 - r / 16 - E, v0: 1 - (r + 1) / 16 + E };
}

export function tileUV(name: string): UV {
  return tileUVByIndex(tileIndex(name));
}

/** Per block, per face (0..5 as in FACES, 6 = front): packed u0,v0,u1,v1. */
export const FACE_UV = new Float32Array(256 * 7 * 4);
const FACE_TEX: ('side' | 'top' | 'bottom')[] = ['side', 'side', 'top', 'bottom', 'side', 'side'];
for (const b of BLOCKS) {
  if (b.render === 'none') continue;
  for (let f = 0; f < 7; f++) {
    const name = f === 6 ? (b.tex.front ?? b.tex.side) : b.tex[FACE_TEX[f]];
    const uv = tileUV(name);
    const o = (b.id * 7 + f) * 4;
    FACE_UV[o] = uv.u0; FACE_UV[o + 1] = uv.v0; FACE_UV[o + 2] = uv.u1; FACE_UV[o + 3] = uv.v1;
  }
}
