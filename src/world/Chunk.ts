import { CHUNK_VOLUME, WORLD_HEIGHT } from '../config';
import type { FurnaceState } from '../gameplay/smelting';

export enum ChunkState { Generated = 1, Lit = 2, Meshed = 3 }

export class Chunk {
  readonly blocks = new Uint8Array(CHUNK_VOLUME);
  /** high nibble = sky (0..15), low nibble = block (0..15) */
  readonly light = new Uint8Array(CHUNK_VOLUME);
  state = ChunkState.Generated;
  dirtyMesh = true;
  /** Remesh this frame, bypassing the budget (player edits). */
  urgentMesh = false;
  /** Differs from the generated terrain (edited by the player), so it must be saved. */
  modified = false;
  /** Changed since it was last written to IndexedDB. */
  unsaved = false;
  /** Owned by the renderer side (three.js meshes); typed loosely to keep this module WebGL-free. */
  meshOpaque: unknown = null;
  meshTranslucent: unknown = null;
  blockEntities = new Map<number, FurnaceState>();
  heightMap = new Uint8Array(256);

  constructor(public cx: number, public cz: number) {}

  static index(x: number, y: number, z: number): number { return (y << 8) | (z << 4) | x; }
  get(x: number, y: number, z: number): number { return this.blocks[(y << 8) | (z << 4) | x]; }
  set(x: number, y: number, z: number, id: number): void { this.blocks[(y << 8) | (z << 4) | x] = id; }

  getSky(x: number, y: number, z: number): number { return this.light[(y << 8) | (z << 4) | x] >> 4; }
  getBlockLight(x: number, y: number, z: number): number { return this.light[(y << 8) | (z << 4) | x] & 15; }

  computeHeightMap(): void {
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      let y = WORLD_HEIGHT - 1;
      while (y > 0 && this.blocks[(y << 8) | (z << 4) | x] === 0) y--;
      this.heightMap[(z << 4) | x] = y;
    }
  }
}
