import { CHUNK_SIZE, SEA_LEVEL, WORLD_HEIGHT } from '../../config';
import { clamp, smoothstep } from '../../util/math';
import { NoiseFields, fbm2, fbm3 } from '../../util/noise';
import { chunkRng } from '../../util/rng';
import { Chunk } from '../Chunk';
import { B } from '../ids';
import { placeOres, placeTreesAndCacti, placePlants } from './features';

export enum Biome { OCEAN, BEACH, PLAINS, FOREST, DESERT, SNOWY, MOUNTAIN }
export const BIOME_NAMES = ['Ocean', 'Beach', 'Plains', 'Forest', 'Desert', 'Snowy', 'Mountain'];

// Cave noise is sampled on a coarse grid and trilinearly interpolated.
const CS = 4;                       // cell size
const GX = CHUNK_SIZE / CS + 1;     // 5
const GY = WORLD_HEIGHT / CS + 1;   // 33

export class TerrainGenerator {
  readonly noise: NoiseFields;
  private caveGridA = new Float32Array(GX * GX * GY);
  private caveGridB = new Float32Array(GX * GX * GY);
  private cavernGrid = new Float32Array(GX * GX * GY);
  private colH = new Int32Array(256);
  private colBiome = new Uint8Array(256);

  constructor(readonly seed: number) {
    this.noise = new NoiseFields(seed);
  }

  height(x: number, z: number): number {
    const n = this.noise;
    const c = fbm2(n.continental, x / 700, z / 700, 4);
    const m = Math.max(0, fbm2(n.mountain, x / 350, z / 350, 4));
    const d = fbm2(n.detail, x / 60, z / 60, 3);
    const h = SEA_LEVEL + 2 + c * 22 + (m * m) * 55 * smoothstep(-0.1, 0.4, c) + d * 4;
    return clamp(Math.floor(h), 4, WORLD_HEIGHT - 8);
  }

  biome(x: number, z: number, h: number): Biome {
    if (h < SEA_LEVEL - 2) return Biome.OCEAN;
    if (h <= SEA_LEVEL + 1) return Biome.BEACH;
    if (h > 88) return Biome.MOUNTAIN;
    const t = fbm2(this.noise.temperature, x / 500, z / 500, 2);
    const w = fbm2(this.noise.moisture, x / 450, z / 450, 2);
    if (t > 0.35 && w < 0.0) return Biome.DESERT;
    if (t < -0.4) return Biome.SNOWY;
    if (w > 0.15) return Biome.FOREST;
    return Biome.PLAINS;
  }

  /** The top block a column would have (before caves/features). */
  surfaceBlock(b: Biome, h: number): number {
    switch (b) {
      case Biome.PLAINS: case Biome.FOREST: return h < SEA_LEVEL ? B.DIRT : B.GRASS;
      case Biome.SNOWY: return B.SNOW_GRASS;
      case Biome.DESERT: case Biome.BEACH: return B.SAND;
      case Biome.OCEAN: return h < SEA_LEVEL - 10 ? B.GRAVEL : B.SAND;
      case Biome.MOUNTAIN: return h > 96 ? B.SNOW_GRASS : h < 80 ? (h < SEA_LEVEL ? B.DIRT : B.GRASS) : B.STONE;
    }
  }

  /** Pure function of (seed, cx, cz). */
  generate(cx: number, cz: number): Chunk {
    const chunk = new Chunk(cx, cz);
    this.fillTerrain(chunk);
    this.carveCaves(chunk);
    placeOres(chunk, chunkRng(this.seed, cx, cz, 0x0e5));
    placeTreesAndCacti(this, chunk);
    placePlants(this, chunk, this.colBiome);
    chunk.computeHeightMap();
    return chunk;
  }

  private fillTerrain(chunk: Chunk): void {
    const rng = chunkRng(this.seed, chunk.cx, chunk.cz, 0xbed);
    const blocks = chunk.blocks;
    for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
      const wx = chunk.cx * 16 + lx, wz = chunk.cz * 16 + lz;
      const h = this.height(wx, wz);
      const biome = this.biome(wx, wz, h);
      this.colH[lz * 16 + lx] = h;
      this.colBiome[lz * 16 + lx] = biome;
      const col = (lz << 4) | lx;
      for (let y = 0; y < WORLD_HEIGHT; y++) {
        let id: number = B.AIR;
        if (y === 0) id = B.BEDROCK;
        else if (y <= 2 && rng() < 0.5) id = B.BEDROCK;
        else if (y <= h) id = this.layerBlock(biome, h, h - y, y);
        else if (y <= SEA_LEVEL) id = B.WATER;
        else break;
        blocks[(y << 8) | col] = id;
      }
    }
  }

  private layerBlock(b: Biome, h: number, depth: number, y: number): number {
    switch (b) {
      case Biome.PLAINS: case Biome.FOREST:
        if (depth === 0) return y < SEA_LEVEL ? B.DIRT : B.GRASS;
        return depth <= 3 ? B.DIRT : B.STONE;
      case Biome.SNOWY:
        if (depth === 0) return B.SNOW_GRASS;
        return depth <= 3 ? B.DIRT : B.STONE;
      case Biome.DESERT:
        return depth <= 3 ? B.SAND : depth <= 6 ? B.SANDSTONE : B.STONE;
      case Biome.BEACH:
        return depth <= 3 ? B.SAND : B.STONE;
      case Biome.OCEAN:
        return depth <= 2 ? (h < SEA_LEVEL - 10 ? B.GRAVEL : B.SAND) : B.STONE;
      case Biome.MOUNTAIN:
        if (depth === 0) {
          if (h > 96) return B.SNOW_GRASS;
          if (h < 80) return y < SEA_LEVEL ? B.DIRT : B.GRASS;
        }
        return B.STONE;
    }
  }

  private carveCaves(chunk: Chunk): void {
    const n = this.noise;
    const bx = chunk.cx * 16, bz = chunk.cz * 16;
    let maxH = 0;
    for (let i = 0; i < 256; i++) if (this.colH[i] > maxH) maxH = this.colH[i];
    const gyMax = Math.min(GY - 1, Math.ceil((maxH - 4) / CS) + 1);
    // sample the coarse grid
    for (let gy = 0; gy <= gyMax; gy++) for (let gz = 0; gz < GX; gz++) for (let gx = 0; gx < GX; gx++) {
      const wx = bx + gx * CS, wy = gy * CS, wz = bz + gz * CS;
      const i = (gy * GX + gz) * GX + gx;
      this.caveGridA[i] = n.caveA(wx / 48, wy / 32, wz / 48);
      this.caveGridB[i] = n.caveB(wx / 48, wy / 32, wz / 48);
      this.cavernGrid[i] = wy < 44 ? fbm3(n.cavern, wx / 80, wy / 80, wz / 80, 2) : -1;
    }
    const blocks = chunk.blocks;
    for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
      const h = this.colH[lz * 16 + lx];
      if (h < SEA_LEVEL + 2) continue;
      const gx = lx >> 2, gz = lz >> 2;
      const fx = (lx & 3) / CS, fz = (lz & 3) / CS;
      for (let y = 3; y <= h - 4; y++) {
        const gy = y >> 2, fy = (y & 3) / CS;
        const i000 = (gy * GX + gz) * GX + gx;
        const a = tri(this.caveGridA, i000, fx, fy, fz);
        const b = tri(this.caveGridB, i000, fx, fy, fz);
        const spaghetti = Math.abs(a) < 0.07 && Math.abs(b) < 0.07;
        const cavern = y < 40 && tri(this.cavernGrid, i000, fx, fy, fz) > 0.62;
        if (spaghetti || cavern) {
          const idx = (y << 8) | (lz << 4) | lx;
          if (blocks[idx] !== B.BEDROCK) blocks[idx] = B.AIR;
        }
      }
    }
  }

  /** Spiral outward from (0,0) in 8-block steps. */
  findSpawn(): [number, number, number] {
    let x = 0, z = 0, dx = 8, dz = 0, segLen = 1, segPassed = 0, turns = 0;
    for (let i = 0; i < 20000; i++) {
      const h = this.height(x, z);
      const b = this.biome(x, z, h);
      if (b !== Biome.OCEAN && b !== Biome.BEACH && h > SEA_LEVEL) return [x + 0.5, h + 1, z + 0.5];
      x += dx; z += dz; segPassed++;
      if (segPassed === segLen) {
        segPassed = 0; [dx, dz] = [-dz, dx]; turns++;
        if (turns % 2 === 0) segLen++;
      }
    }
    return [0.5, this.height(0, 0) + 1, 0.5];
  }
}

function tri(g: Float32Array, i000: number, fx: number, fy: number, fz: number): number {
  const SZ = GX, SYY = GX * GX;
  const c000 = g[i000], c100 = g[i000 + 1], c010 = g[i000 + SYY], c110 = g[i000 + SYY + 1];
  const c001 = g[i000 + SZ], c101 = g[i000 + SZ + 1], c011 = g[i000 + SYY + SZ], c111 = g[i000 + SYY + SZ + 1];
  const x00 = c000 + (c100 - c000) * fx, x10 = c010 + (c110 - c010) * fx;
  const x01 = c001 + (c101 - c001) * fx, x11 = c011 + (c111 - c011) * fx;
  const y0 = x00 + (x10 - x00) * fy, y1 = x01 + (x11 - x01) * fy;
  return y0 + (y1 - y0) * fz;
}
