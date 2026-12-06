import { SEA_LEVEL, WORLD_HEIGHT } from '../../config';
import { hash2 } from '../../util/rng';
import { Chunk } from '../Chunk';
import { B } from '../ids';
import type { TerrainGenerator } from './TerrainGenerator';
import { Biome } from './TerrainGenerator';

const ORES = [
  { id: B.COAL_ORE, veins: 18, y0: 5, y1: 100, s0: 6, s1: 12 },
  { id: B.IRON_ORE, veins: 10, y0: 5, y1: 64, s0: 4, s1: 8 },
  { id: B.GOLD_ORE, veins: 3, y0: 5, y1: 32, s0: 4, s1: 7 },
  { id: B.CRYSTAL_ORE, veins: 1, y0: 5, y1: 16, s0: 2, s1: 5 },
];

export function placeOres(chunk: Chunk, rng: () => number): void {
  for (const o of ORES) {
    for (let v = 0; v < o.veins; v++) {
      let x = (rng() * 16) | 0, z = (rng() * 16) | 0;
      let y = o.y0 + ((rng() * (o.y1 - o.y0 + 1)) | 0);
      const size = o.s0 + ((rng() * (o.s1 - o.s0 + 1)) | 0);
      for (let i = 0; i < size; i++) {
        if (chunk.get(x, y, z) === B.STONE) chunk.set(x, y, z, o.id);
        const axis = (rng() * 3) | 0, d = rng() < 0.5 ? -1 : 1;
        if (axis === 0) x = Math.min(15, Math.max(0, x + d));
        else if (axis === 1) y = Math.min(o.y1, Math.max(1, y + d));
        else z = Math.min(15, Math.max(0, z + d));
      }
    }
  }
}

function putIfInChunk(chunk: Chunk, wx: number, y: number, wz: number, id: number, onlyIfAir: boolean): void {
  if (y < 0 || y >= WORLD_HEIGHT) return;
  if ((wx >> 4) !== chunk.cx || (wz >> 4) !== chunk.cz) return;
  const lx = wx & 15, lz = wz & 15;
  if (onlyIfAir && chunk.get(lx, y, lz) !== B.AIR) return;
  chunk.set(lx, y, lz, id);
}

const TREE_SALT = 0x7ee5;
const TRUNK_SALT = 0x7a11;
const CORNER_SALT = 0x1eaf;
const CACTUS_SALT = 0xcac7;
const MAX_DENSITY = 0.035;

function treeDensity(b: Biome, h: number): number {
  switch (b) {
    case Biome.FOREST: return 0.035;
    case Biome.PLAINS: return 0.003;
    case Biome.SNOWY: return 0.01;
    case Biome.MOUNTAIN: return h < 80 ? 0.005 : 0;
    default: return 0;
  }
}

/** Iterates candidate positions in the 3×3 chunk neighbourhood; writes only into `chunk`. */
export function placeTreesAndCacti(gen: TerrainGenerator, chunk: Chunk): void {
  const seed = gen.seed;
  for (let ncx = chunk.cx - 1; ncx <= chunk.cx + 1; ncx++) {
    for (let ncz = chunk.cz - 1; ncz <= chunk.cz + 1; ncz++) {
      for (let lx = 0; lx < 16; lx++) for (let lz = 0; lz < 16; lz++) {
        const wx = ncx * 16 + lx, wz = ncz * 16 + lz;
        const r = hash2(seed ^ TREE_SALT, wx, wz);
        if (r >= MAX_DENSITY) continue;
        // a tree's leaves reach at most 2 blocks from the trunk; a cactus stays in its column
        const nearX = wx >= chunk.cx * 16 - 2 && wx <= chunk.cx * 16 + 17;
        const nearZ = wz >= chunk.cz * 16 - 2 && wz <= chunk.cz * 16 + 17;
        if (!nearX || !nearZ) continue;
        const h = gen.height(wx, wz);
        const b = gen.biome(wx, wz, h);
        if (b === Biome.DESERT) {
          if (r < 0.006 && h > SEA_LEVEL && gen.surfaceBlock(b, h) === B.SAND) {
            const tall = 1 + Math.floor(hash2(seed ^ CACTUS_SALT, wx, wz) * 3);
            for (let i = 1; i <= tall; i++) putIfInChunk(chunk, wx, h + i, wz, B.CACTUS, false);
          }
          continue;
        }
        if (r >= treeDensity(b, h) || h <= SEA_LEVEL) continue;
        const surf = gen.surfaceBlock(b, h);
        if (surf !== B.GRASS && surf !== B.SNOW_GRASS) continue;
        const trunk = 4 + Math.floor(hash2(seed ^ TRUNK_SALT, wx, wz) * 3);
        for (let dy = trunk - 2; dy <= trunk + 1; dy++) {
          const radius = dy >= trunk ? 1 : 2;
          for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) {
            if (radius === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2 &&
                hash2(seed ^ CORNER_SALT, wx * 31 + dx * 7 + dy * 131, wz * 17 + dz) < 0.5) continue;
            if (dy === trunk + 1 && radius === 1 && Math.abs(dx) === 1 && Math.abs(dz) === 1) continue;
            putIfInChunk(chunk, wx + dx, h + dy, wz + dz, B.LEAVES, true);
          }
        }
        for (let i = 1; i <= trunk; i++) putIfInChunk(chunk, wx, h + i, wz, B.LOG, false);
      }
    }
  }
}

export function placePlants(gen: TerrainGenerator, chunk: Chunk, colBiome: Uint8Array): void {
  const seed = gen.seed;
  for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
    const wx = chunk.cx * 16 + lx, wz = chunk.cz * 16 + lz;
    let y = WORLD_HEIGHT - 2;
    while (y > 0 && chunk.get(lx, y, lz) === B.AIR) y--;
    if (chunk.get(lx, y, lz) !== B.GRASS || chunk.get(lx, y + 1, lz) !== B.AIR) continue;
    const r = hash2(seed ^ 0x9a55, wx, wz);
    const b = colBiome[lz * 16 + lx];
    if (r < 0.006) chunk.set(lx, y + 1, lz, B.FLOWER_RED);
    else if (r < 0.012) chunk.set(lx, y + 1, lz, B.FLOWER_YELLOW);
    else if (r < 0.12 && (b === Biome.PLAINS || b === Biome.FOREST)) chunk.set(lx, y + 1, lz, B.TALL_GRASS);
  }
}
