import { GEN_BUDGET_MS, MAX_GEN_PER_FRAME, MESH_BUDGET_MS, WORLD_HEIGHT } from '../config';
import type { FurnaceState } from '../gameplay/smelting';
import { meshChunk, ChunkMeshData } from '../render/ChunkMesher';
import { BLOCKS, SOLID } from './blocks';
import { Chunk, ChunkState } from './Chunk';
import { TerrainGenerator } from './generation/TerrainGenerator';
import { B } from './ids';
import { columnSkyLight, floodLightChunk, relightRegion } from './lighting';

export interface ChunkSink {
  upload(chunk: Chunk, data: ChunkMeshData): void;
  remove(chunk: Chunk): void;
}

export interface SavedChunk {
  key: string;
  worldId: string;
  cx: number;
  cz: number;
  blocks: Uint8Array;
  blockEntities: { i: number; data: FurnaceState }[];
}

export interface StreamBudget { genMs: number; meshMs: number; maxGen: number }
export const DEFAULT_BUDGET: StreamBudget = { genMs: GEN_BUDGET_MS, meshMs: MESH_BUDGET_MS, maxGen: MAX_GEN_PER_FRAME };

const key = (cx: number, cz: number) => `${cx},${cz}`;

export class World {
  readonly chunks = new Map<string, Chunk>();
  readonly gen: TerrainGenerator;
  renderDistance: number;
  /** Saved chunk data (from DB, plus unloaded modified chunks). Checked before generating. */
  savedChunks = new Map<string, SavedChunk>();
  /** Unloaded chunks with unsaved changes, waiting for the next save. */
  pendingSaves = new Map<string, SavedChunk>();
  worldId = '';
  genQueueLength = 0;
  /** Called when a supported block (torch, plant) pops off because its support was removed. */
  onSupportBreak: ((x: number, y: number, z: number, id: number) => void) | null = null;
  /** Called when a block entity is removed because its block was replaced. */
  onBlockEntityRemoved: ((x: number, y: number, z: number, be: FurnaceState) => void) | null = null;
  lastRelightMs = 0;

  private lastChunk: Chunk | null = null;

  constructor(seed: number, renderDistance: number, private sink: ChunkSink) {
    this.gen = new TerrainGenerator(seed);
    this.renderDistance = renderDistance;
  }

  getChunk(cx: number, cz: number): Chunk | undefined {
    const lc = this.lastChunk;
    if (lc && lc.cx === cx && lc.cz === cz) return lc;
    const c = this.chunks.get(key(cx, cz));
    if (c) this.lastChunk = c;
    return c;
  }

  getBlock(x: number, y: number, z: number): number {
    if (y < 0) return B.BEDROCK;
    if (y >= WORLD_HEIGHT) return B.AIR;
    const c = this.getChunk(x >> 4, z >> 4);
    if (!c) return B.AIR;
    return c.blocks[(y << 8) | ((z & 15) << 4) | (x & 15)];
  }

  /** Packed light byte. Out-of-world or unloaded: sky 15, block 0. */
  getLight(x: number, y: number, z: number): number {
    if (y < 0 || y >= WORLD_HEIGHT) return 0xf0;
    const c = this.getChunk(x >> 4, z >> 4);
    if (!c) return 0xf0;
    return c.light[(y << 8) | ((z & 15) << 4) | (x & 15)];
  }

  isSolidAt = (x: number, y: number, z: number): boolean => {
    if (y < 0) return true;
    if (y >= WORLD_HEIGHT) return false;
    const c = this.getChunk(x >> 4, z >> 4);
    if (!c) return true;
    return SOLID[c.blocks[(y << 8) | ((z & 15) << 4) | (x & 15)]] === 1;
  };

  getBlockEntity(x: number, y: number, z: number): FurnaceState | undefined {
    const c = this.getChunk(x >> 4, z >> 4);
    return c?.blockEntities.get(Chunk.index(x & 15, y, z & 15));
  }

  setBlockEntity(x: number, y: number, z: number, be: FurnaceState): void {
    const c = this.getChunk(x >> 4, z >> 4);
    if (!c) return;
    c.blockEntities.set(Chunk.index(x & 15, y, z & 15), be);
    c.modified = true; c.unsaved = true;
  }

  markUnsaved(x: number, z: number): void {
    const c = this.getChunk(x >> 4, z >> 4);
    if (c) { c.modified = true; c.unsaved = true; }
  }

  /** Tick every furnace in loaded chunks (20 Hz). */
  tickBlockEntities(tick: (be: FurnaceState) => boolean): void {
    for (const c of this.chunks.values()) {
      if (c.blockEntities.size === 0) continue;
      for (const be of c.blockEntities.values()) if (tick(be)) c.unsaved = true;
    }
  }

  /** Sets a block, handling meshing, lighting and support. Returns false if the chunk isn't loaded. */
  setBlock(x: number, y: number, z: number, id: number): boolean {
    if (y < 0 || y >= WORLD_HEIGHT) return false;
    const cx = x >> 4, cz = z >> 4;
    const c = this.getChunk(cx, cz);
    if (!c) return false;
    const lx = x & 15, lz = z & 15;
    const idx = Chunk.index(lx, y, lz);
    const old = c.blocks[idx];
    if (old === id) return true;
    c.blocks[idx] = id;
    c.modified = true; c.unsaved = true;
    c.dirtyMesh = true; c.urgentMesh = true;
    const be = c.blockEntities.get(idx);
    if (be) { c.blockEntities.delete(idx); this.onBlockEntityRemoved?.(x, y, z, be); }
    // height map
    const col = (lz << 4) | lx;
    if (id !== B.AIR && y > c.heightMap[col]) c.heightMap[col] = y;
    else if (id === B.AIR && y === c.heightMap[col]) {
      let yy = y;
      while (yy > 0 && c.blocks[(yy << 8) | col] === B.AIR) yy--;
      c.heightMap[col] = yy;
    }
    const markN = (ncx: number, ncz: number) => {
      const n = this.getChunk(ncx, ncz);
      if (n) { n.dirtyMesh = true; n.urgentMesh = true; }
    };
    if (lx === 0) markN(cx - 1, cz);
    if (lx === 15) markN(cx + 1, cz);
    if (lz === 0) markN(cx, cz - 1);
    if (lz === 15) markN(cx, cz + 1);
    if (lx === 0 && lz === 0) markN(cx - 1, cz - 1);
    if (lx === 15 && lz === 0) markN(cx + 1, cz - 1);
    if (lx === 0 && lz === 15) markN(cx - 1, cz + 1);
    if (lx === 15 && lz === 15) markN(cx + 1, cz + 1);

    if (c.state >= ChunkState.Lit) {
      const t0 = performance.now();
      relightRegion(this, cx, cz);
      this.lastRelightMs = performance.now() - t0;
    }

    // support check
    if (y + 1 < WORLD_HEIGHT && !SOLID[id]) {
      const above = c.blocks[Chunk.index(lx, y + 1, lz)];
      if (BLOCKS[above]?.needsSupport) {
        this.setBlock(x, y + 1, z, B.AIR);
        this.onSupportBreak?.(x, y + 1, z, above);
      }
    }
    return true;
  }

  /** Generation, lighting, meshing and unloading within budgets. Call every frame. */
  stream(px: number, pz: number, budget: StreamBudget = DEFAULT_BUDGET): void {
    const pcx = Math.floor(px) >> 4, pcz = Math.floor(pz) >> 4;
    const R = this.renderDistance;
    const t0 = performance.now();

    // 1. generate
    const missing: [number, number, number][] = [];
    for (let dz = -R - 1; dz <= R + 1; dz++) for (let dx = -R - 1; dx <= R + 1; dx++) {
      if (!this.chunks.has(key(pcx + dx, pcz + dz))) missing.push([pcx + dx, pcz + dz, dx * dx + dz * dz]);
    }
    this.genQueueLength = missing.length;
    if (missing.length) {
      missing.sort((a, b) => a[2] - b[2]);
      let n = 0;
      for (const [cx, cz] of missing) {
        if (n >= budget.maxGen || performance.now() - t0 > budget.genMs) break;
        this.loadOrGenerate(cx, cz);
        n++;
      }
    }

    // 2. light
    const toLight: [Chunk, number][] = [];
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const c = this.chunks.get(key(pcx + dx, pcz + dz));
      if (c && c.state === ChunkState.Generated && this.hasAllNeighbours(c.cx, c.cz, true)) toLight.push([c, dx * dx + dz * dz]);
    }
    if (toLight.length) {
      toLight.sort((a, b) => a[1] - b[1]);
      for (const [c] of toLight) {
        if (performance.now() - t0 > budget.genMs) break;
        floodLightChunk(this, c);
        c.state = ChunkState.Lit;
        c.dirtyMesh = true;
      }
    }

    // 3. mesh: urgent ones unbudgeted, then already-meshed dirty ones, then new ones
    const t1 = performance.now();
    const toMesh: [Chunk, number][] = [];
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const c = this.chunks.get(key(pcx + dx, pcz + dz));
      if (!c || !c.dirtyMesh || c.state < ChunkState.Lit) continue;
      if (!this.hasAllNeighbours(c.cx, c.cz, false)) continue;
      const pri = c.urgentMesh ? -1e9 : c.state === ChunkState.Meshed ? -1e6 : 0;
      toMesh.push([c, pri + dx * dx + dz * dz]);
    }
    if (toMesh.length) {
      toMesh.sort((a, b) => a[1] - b[1]);
      for (const [c] of toMesh) {
        if (!c.urgentMesh && performance.now() - t1 > budget.meshMs) break;
        this.meshNow(c);
      }
    }

    // 4. unload
    for (const c of this.chunks.values()) {
      if (Math.max(Math.abs(c.cx - pcx), Math.abs(c.cz - pcz)) > R + 2) this.unloadChunk(c);
    }
  }

  meshNow(c: Chunk): void {
    const n: (Chunk | null)[] = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) n.push(this.chunks.get(key(c.cx + dx, c.cz + dz)) ?? null);
    const data = meshChunk(n);
    this.sink.upload(c, data);
    c.dirtyMesh = false; c.urgentMesh = false;
    c.state = ChunkState.Meshed;
  }

  private hasAllNeighbours(cx: number, cz: number, diagonals: boolean): boolean {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dz === 0) continue;
      if (!diagonals && dx !== 0 && dz !== 0) continue;
      if (!this.chunks.has(key(cx + dx, cz + dz))) return false;
    }
    return true;
  }

  loadOrGenerate(cx: number, cz: number): Chunk {
    const k = key(cx, cz);
    const saved = this.savedChunks.get(k);
    let c: Chunk;
    if (saved) {
      c = new Chunk(cx, cz);
      c.blocks.set(saved.blocks);
      for (const { i, data } of saved.blockEntities) c.blockEntities.set(i, structuredClone(data));
      c.modified = true;
      c.unsaved = this.pendingSaves.has(k);
      c.computeHeightMap();
    } else {
      c = this.gen.generate(cx, cz);
    }
    columnSkyLight(c);
    this.chunks.set(k, c);
    return c;
  }

  snapshot(c: Chunk): SavedChunk {
    const blockEntities: SavedChunk['blockEntities'] = [];
    for (const [i, data] of c.blockEntities) blockEntities.push({ i, data: structuredClone(data) });
    return { key: `${this.worldId}:${c.cx}:${c.cz}`, worldId: this.worldId, cx: c.cx, cz: c.cz, blocks: c.blocks.slice(), blockEntities };
  }

  unloadChunk(c: Chunk): void {
    const k = key(c.cx, c.cz);
    if (c.modified) {
      const snap = this.snapshot(c);
      this.savedChunks.set(k, snap);
      if (c.unsaved) this.pendingSaves.set(k, snap);
    }
    this.sink.remove(c);
    this.chunks.delete(k);
    if (this.lastChunk === c) this.lastChunk = null;
  }

  /** Everything that needs writing: loaded unsaved chunks plus pending unloaded ones. Clears the flags. */
  collectUnsaved(): SavedChunk[] {
    const out: SavedChunk[] = [...this.pendingSaves.values()];
    this.pendingSaves.clear();
    for (const c of this.chunks.values()) {
      if (c.modified && c.unsaved) {
        const snap = this.snapshot(c);
        this.savedChunks.set(key(c.cx, c.cz), snap);
        out.push(snap);
        c.unsaved = false;
      }
    }
    return out;
  }

  /** Are all chunks within `r` of the position meshed? Returns [meshed, total]. */
  readiness(px: number, pz: number, r: number): [number, number] {
    const pcx = Math.floor(px) >> 4, pcz = Math.floor(pz) >> 4;
    let ok = 0, total = 0;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      total++;
      const c = this.chunks.get(key(pcx + dx, pcz + dz));
      if (c && c.state === ChunkState.Meshed) ok++;
    }
    return [ok, total];
  }

  dispose(): void {
    for (const c of this.chunks.values()) this.sink.remove(c);
    this.chunks.clear();
    this.lastChunk = null;
  }
}
