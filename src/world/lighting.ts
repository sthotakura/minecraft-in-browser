// Sky + block light: column pass and BFS flood fill over a small region of chunks.
// Light byte: high nibble = sky (0..15), low nibble = block (0..15).
import { WORLD_HEIGHT } from '../config';
import { LIGHT_EMIT, LIGHT_FILTER, OPAQUE } from './blocks';
import { Chunk, ChunkState } from './Chunk';
import type { World } from './World';

/** Column pass: sky 15 straight down through air and non-filtering transparent blocks; block light = emission. */
export function columnSkyLight(c: Chunk): void {
  const blocks = c.blocks, light = c.light;
  for (let i = 0; i < light.length; i++) light[i] = LIGHT_EMIT[blocks[i]];
  for (let col = 0; col < 256; col++) {
    for (let y = WORLD_HEIGHT - 1; y >= 0; y--) {
      const i = (y << 8) | col;
      const id = blocks[i];
      if (OPAQUE[id]) break;
      const f = LIGHT_FILTER[id];
      if (f === 0) { light[i] |= 0xf0; continue; }
      light[i] |= (15 - 1 - f) << 4;
      break;
    }
  }
}

// ---- region-based flood fill ----
const MAX_RW = 5;
const QSIZE = 1 << 20;
const QMASK = QSIZE - 1;
const queue = new Int32Array(QSIZE);
let qHead = 0, qTail = 0;

const regChunks: (Chunk | null)[] = new Array(MAX_RW * MAX_RW).fill(null);
const regWritable = new Uint8Array(MAX_RW * MAX_RW);
/** bit flags per region chunk: 1 = light changed; 2/4/8/16 = changed on W/E/N/S border */
const regChanged = new Uint8Array(MAX_RW * MAX_RW);
let rw = 3, rx0 = 0, rz0 = 0;

function setupRegion(world: World, cx0: number, cz0: number, size: number, writable: (c: Chunk, dx: number, dz: number) => boolean): void {
  rw = size; rx0 = cx0; rz0 = cz0;
  for (let dz = 0; dz < size; dz++) for (let dx = 0; dx < size; dx++) {
    const i = dz * size + dx;
    const c = world.chunks.get(`${cx0 + dx},${cz0 + dz}`) ?? null;
    regChunks[i] = c;
    regWritable[i] = c && writable(c, dx, dz) ? 1 : 0;
    regChanged[i] = 0;
  }
  qHead = qTail = 0;
}

function push(lx: number, lz: number, y: number): void {
  queue[qTail] = (lx << 14) | (lz << 7) | y;
  qTail = (qTail + 1) & QMASK;
}

const DX = [1, -1, 0, 0, 0, 0];
const DY = [0, 0, 1, -1, 0, 0];
const DZ = [0, 0, 0, 0, 1, -1];

/** Would a cell with light (S,B) raise any writable transparent neighbour? */
function wouldRaise(lx: number, lz: number, y: number, S: number, Bl: number): boolean {
  const W = rw * 16;
  for (let d = 0; d < 6; d++) {
    const nx = lx + DX[d], ny = y + DY[d], nz = lz + DZ[d];
    if (ny < 0 || ny >= WORLD_HEIGHT || nx < 0 || nz < 0 || nx >= W || nz >= W) continue;
    const ci = (nz >> 4) * rw + (nx >> 4);
    if (!regWritable[ci]) continue;
    const c = regChunks[ci]!;
    const ni = (ny << 8) | ((nz & 15) << 4) | (nx & 15);
    const nid = c.blocks[ni];
    if (OPAQUE[nid]) continue;
    const cost = 1 + LIGHT_FILTER[nid];
    const l = c.light[ni];
    const ns = (d === 3 && S === 15 && cost === 1) ? 15 : S - cost;
    if (ns > (l >> 4) || Bl - cost > (l & 15)) return true;
  }
  return false;
}

/** Seed from every cell of region chunk (dx, dz), up to maxY. */
function seedChunk(dx: number, dz: number, maxY: number): void {
  const c = regChunks[dz * rw + dx]!;
  const light = c.light, bx = dx * 16, bz = dz * 16;
  for (let y = 0; y <= maxY; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
    const l = light[(y << 8) | (z << 4) | x];
    const S = l >> 4, Bl = l & 15;
    if (S <= 1 && Bl <= 1) continue;
    if (wouldRaise(bx + x, bz + z, y, S, Bl)) push(bx + x, bz + z, y);
  }
}

/** Seed from the slab of read-only chunk (dx, dz) that touches writable chunks. */
function seedBorders(dx: number, dz: number, maxY: number): void {
  const c = regChunks[dz * rw + dx]!;
  const light = c.light, bx = dx * 16, bz = dz * 16;
  const wr = (ddx: number, ddz: number) => {
    const x = dx + ddx, z = dz + ddz;
    return x >= 0 && z >= 0 && x < rw && z < rw && regWritable[z * rw + x] === 1;
  };
  const slabs: [number, number, number, number][] = []; // x0,x1,z0,z1 local
  if (wr(-1, 0)) slabs.push([0, 0, 0, 15]);
  if (wr(1, 0)) slabs.push([15, 15, 0, 15]);
  if (wr(0, -1)) slabs.push([0, 15, 0, 0]);
  if (wr(0, 1)) slabs.push([0, 15, 15, 15]);
  for (const [x0, x1, z0, z1] of slabs) {
    for (let y = 0; y <= maxY; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const l = light[(y << 8) | (z << 4) | x];
      if ((l >> 4) <= 1 && (l & 15) <= 1) continue;
      push(bx + x, bz + z, y);
    }
  }
}

function regionMaxY(): number {
  let m = 0;
  for (let i = 0; i < rw * rw; i++) {
    const c = regChunks[i];
    if (!c) continue;
    for (let k = 0; k < 256; k++) if (c.heightMap[k] > m) m = c.heightMap[k];
  }
  return Math.min(WORLD_HEIGHT - 1, m + 2);
}

function runBFS(): void {
  const W = rw * 16;
  while (qHead !== qTail) {
    const p = queue[qHead];
    qHead = (qHead + 1) & QMASK;
    const lx = p >> 14, lz = (p >> 7) & 127, y = p & 127;
    const c = regChunks[(lz >> 4) * rw + (lx >> 4)]!;
    const l = c.light[(y << 8) | ((lz & 15) << 4) | (lx & 15)];
    const S = l >> 4, Bl = l & 15;
    if (S <= 1 && Bl <= 1) continue;
    for (let d = 0; d < 6; d++) {
      const nx = lx + DX[d], ny = y + DY[d], nz = lz + DZ[d];
      if (ny < 0 || ny >= WORLD_HEIGHT || nx < 0 || nz < 0 || nx >= W || nz >= W) continue;
      const ci = (nz >> 4) * rw + (nx >> 4);
      if (!regWritable[ci]) continue;
      const nc = regChunks[ci]!;
      const ix = nx & 15, iz = nz & 15;
      const ni = (ny << 8) | (iz << 4) | ix;
      const nid = nc.blocks[ni];
      if (OPAQUE[nid]) continue;
      const f = LIGHT_FILTER[nid];
      const cost = 1 + f;
      const ns = (d === 3 && S === 15 && f === 0) ? 15 : S - cost;
      const nb = Bl - cost;
      const nl = nc.light[ni];
      const os = nl >> 4, ob = nl & 15;
      if (ns > os || nb > ob) {
        nc.light[ni] = (Math.max(ns, os) << 4) | Math.max(nb, ob);
        let flag = 1;
        if (ix === 0) flag |= 2; else if (ix === 15) flag |= 4;
        if (iz === 0) flag |= 8; else if (iz === 15) flag |= 16;
        regChanged[ci] |= flag;
        push(nx, nz, ny);
      }
    }
  }
}

/** Remesh already-meshed chunks outside the writable set whose faces read changed border cells. */
function markBorderNeighbours(world: World): void {
  for (let dz = 0; dz < rw; dz++) for (let dx = 0; dx < rw; dx++) {
    const f = regChanged[dz * rw + dx];
    if (!f) continue;
    const cx = rx0 + dx, cz = rz0 + dz;
    const mark = (ncx: number, ncz: number) => {
      const n = world.getChunk(ncx, ncz);
      if (n && n.state === ChunkState.Meshed) n.dirtyMesh = true;
    };
    if (f & 2) mark(cx - 1, cz);
    if (f & 4) mark(cx + 1, cz);
    if (f & 8) mark(cx, cz - 1);
    if (f & 16) mark(cx, cz + 1);
  }
}

/** First light for a freshly generated chunk; neighbours are read-only seeds. Then pushes its light into lit neighbours. */
export function floodLightChunk(world: World, c: Chunk): void {
  // 1. light the chunk itself
  setupRegion(world, c.cx - 1, c.cz - 1, 3, (n) => n === c);
  const maxY = regionMaxY();
  seedChunk(1, 1, maxY);
  for (let dz = 0; dz < 3; dz++) for (let dx = 0; dx < 3; dx++) {
    if ((dx === 1 && dz === 1) || !regChunks[dz * 3 + dx]) continue;
    seedBorders(dx, dz, maxY);
  }
  runBFS();
  markBorderNeighbours(world);

  // 2. spread this chunk's light into already-lit neighbours (they were lit without it)
  setupRegion(world, c.cx - 1, c.cz - 1, 3, (n) => n !== c && n.state >= ChunkState.Lit);
  let any = false;
  for (let i = 0; i < 9; i++) if (regWritable[i]) any = true;
  if (!any) return;
  seedBorders(1, 1, maxY);
  runBFS();
  for (let i = 0; i < 9; i++) if (regChanged[i] && regChunks[i]!.state === ChunkState.Meshed) regChunks[i]!.dirtyMesh = true;
  markBorderNeighbours(world);
}

const snapshots: Uint8Array[] = Array.from({ length: 9 }, () => new Uint8Array(32768));

/** Relight the 3×3 chunks around (cx, cz) after an edit; the ring around them provides read-only seeds. */
export function relightRegion(world: World, cx: number, cz: number): void {
  setupRegion(world, cx - 2, cz - 2, 5, (n, dx, dz) => dx >= 1 && dx <= 3 && dz >= 1 && dz <= 3 && n.state >= ChunkState.Lit);
  // snapshot + column pass on writable chunks
  for (let dz = 1; dz <= 3; dz++) for (let dx = 1; dx <= 3; dx++) {
    const i = dz * 5 + dx;
    if (!regWritable[i]) continue;
    const c = regChunks[i]!;
    snapshots[(dz - 1) * 3 + (dx - 1)].set(c.light);
    columnSkyLight(c);
  }
  const maxY = regionMaxY();
  for (let dz = 0; dz < 5; dz++) for (let dx = 0; dx < 5; dx++) {
    const i = dz * 5 + dx;
    if (!regChunks[i]) continue;
    if (regWritable[i]) seedChunk(dx, dz, maxY);
    else seedBorders(dx, dz, maxY);
  }
  runBFS();
  for (let dz = 1; dz <= 3; dz++) for (let dx = 1; dx <= 3; dx++) {
    const i = dz * 5 + dx;
    if (!regWritable[i]) continue;
    const c = regChunks[i]!;
    const snap = snapshots[(dz - 1) * 3 + (dx - 1)];
    const L = c.light;
    let changed = false;
    for (let k = 0; k < L.length; k++) if (L[k] !== snap[k]) { changed = true; break; }
    if (changed) c.dirtyMesh = true;
  }
}
