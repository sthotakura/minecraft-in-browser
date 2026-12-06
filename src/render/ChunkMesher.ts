// Builds plain typed-array mesh data for a chunk (no three.js; testable in Node).
import { WORLD_HEIGHT } from '../config';
import { OPAQUE, RENDER } from '../world/blocks';
import { B } from '../world/ids';
import { Chunk } from '../world/Chunk';
import { FACE_UV } from './atlasLayout';

export const FACES = [
  { dir: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 0.80, tex: 'side' },   // +X east
  { dir: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 0.80, tex: 'side' },  // -X west
  { dir: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], shade: 1.00, tex: 'top' },    // +Y up
  { dir: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.50, tex: 'bottom' }, // -Y down
  { dir: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.90, tex: 'side' },   // +Z south
  { dir: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.90, tex: 'side' },  // -Z north
] as const;

export const AO_CURVE = [0.45, 0.65, 0.82, 1.0];

export interface MeshData {
  positions: Float32Array;
  uvs: Float32Array;
  sky: Float32Array;
  block: Float32Array;
  shade: Float32Array;
  indices: Uint16Array | Uint32Array;
  vertexCount: number;
}

export interface ChunkMeshData { opaque: MeshData; translucent: MeshData }

// Padded volume: x,z in -1..16, y in -1..128
const PW = 18, PH = WORLD_HEIGHT + 2;
const SX = 1, SZ = PW, SY = PW * PW;
const padBlocks = new Uint8Array(PW * PW * PH);
const padLight = new Uint8Array(PW * PW * PH);
const STRIDE = [SX, SY, SZ];

const FACE_OFF = FACES.map((f) => f.dir[0] * SX + f.dir[1] * SY + f.dir[2] * SZ);
/** [face][corner] → [side1, side2, corner] offsets relative to the block (p), already including dir */
const AO_OFF: number[][][] = FACES.map((f, fi) => {
  const axes = [0, 1, 2].filter((a) => f.dir[a] === 0);
  const [a, b] = axes;
  return f.corners.map((c) => {
    const sa = c[a] ? 1 : -1, sb = c[b] ? 1 : -1;
    const base = FACE_OFF[fi];
    return [base + sa * STRIDE[a], base + sb * STRIDE[b], base + sa * STRIDE[a] + sb * STRIDE[b]];
  });
});

class Builder {
  pos = new Float32Array(1 << 16);
  uv = new Float32Array(1 << 16);
  sky = new Float32Array(1 << 15);
  blk = new Float32Array(1 << 15);
  shd = new Float32Array(1 << 15);
  idx = new Uint32Array(1 << 16);
  v = 0; i = 0;

  reset(): void { this.v = 0; this.i = 0; }

  ensure(nv: number, ni: number): void {
    if ((this.v + nv) * 3 > this.pos.length) {
      const grow = (a: Float32Array, k: number) => { const n = new Float32Array(Math.max(a.length * 2, (this.v + nv) * k)); n.set(a); return n; };
      this.pos = grow(this.pos, 3); this.uv = grow(this.uv, 2);
      this.sky = grow(this.sky, 1); this.blk = grow(this.blk, 1); this.shd = grow(this.shd, 1);
    }
    if (this.i + ni > this.idx.length) {
      const n = new Uint32Array(Math.max(this.idx.length * 2, this.i + ni)); n.set(this.idx); this.idx = n;
    }
  }

  vert(x: number, y: number, z: number, u: number, v: number, s: number, b: number, sh: number): void {
    const k = this.v;
    this.pos[k * 3] = x; this.pos[k * 3 + 1] = y; this.pos[k * 3 + 2] = z;
    this.uv[k * 2] = u; this.uv[k * 2 + 1] = v;
    this.sky[k] = s; this.blk[k] = b; this.shd[k] = sh;
    this.v++;
  }

  quadIdx(base: number, flip: boolean): void {
    const I = this.idx; let i = this.i;
    if (flip) { I[i++] = base + 1; I[i++] = base + 2; I[i++] = base + 3; I[i++] = base + 1; I[i++] = base + 3; I[i++] = base; }
    else { I[i++] = base; I[i++] = base + 1; I[i++] = base + 2; I[i++] = base; I[i++] = base + 2; I[i++] = base + 3; }
    this.i = i;
  }

  quadIdxReversed(base: number): void {
    const I = this.idx; let i = this.i;
    I[i++] = base; I[i++] = base + 2; I[i++] = base + 1; I[i++] = base; I[i++] = base + 3; I[i++] = base + 2;
    this.i = i;
  }

  finish(): MeshData {
    const vc = this.v;
    const indices = vc < 65536 ? new Uint16Array(this.i) : new Uint32Array(this.i);
    for (let k = 0; k < this.i; k++) indices[k] = this.idx[k];
    return {
      positions: this.pos.slice(0, vc * 3), uvs: this.uv.slice(0, vc * 2),
      sky: this.sky.slice(0, vc), block: this.blk.slice(0, vc), shade: this.shd.slice(0, vc),
      indices, vertexCount: vc,
    };
  }
}

const opaqueB = new Builder();
const transB = new Builder();

function fillPadded(n: (Chunk | null)[]): void {
  // y = -1 → bedrock (opaque), y = 128 → air with full sky light
  padBlocks.fill(B.BEDROCK, 0, SY);
  padLight.fill(0, 0, SY);
  padBlocks.fill(B.AIR, (PH - 1) * SY, PH * SY);
  padLight.fill(0xf0, (PH - 1) * SY, PH * SY);
  for (let pz = 0; pz < PW; pz++) {
    const nz = pz === 0 ? 0 : pz === PW - 1 ? 2 : 1;
    const lz = (pz - 1) & 15;
    const cW = n[nz * 3], cC = n[nz * 3 + 1], cE = n[nz * 3 + 2];
    for (let y = 0; y < WORLD_HEIGHT; y++) {
      const dst = (y + 1) * SY + pz * SZ;
      const src = (y << 8) | (lz << 4);
      if (cC) {
        padBlocks.set(cC.blocks.subarray(src, src + 16), dst + 1);
        padLight.set(cC.light.subarray(src, src + 16), dst + 1);
      } else {
        padBlocks.fill(0, dst + 1, dst + 17); padLight.fill(0xf0, dst + 1, dst + 17);
      }
      if (cW) { padBlocks[dst] = cW.blocks[src + 15]; padLight[dst] = cW.light[src + 15]; }
      else { padBlocks[dst] = 0; padLight[dst] = 0xf0; }
      if (cE) { padBlocks[dst + 17] = cE.blocks[src]; padLight[dst + 17] = cE.light[src]; }
      else { padBlocks[dst + 17] = 0; padLight[dst + 17] = 0xf0; }
    }
  }
}

const WATER_TOP = 0.875;
const ao = [0, 0, 0, 0];

/**
 * Mesh the centre chunk. `n` is the 3×3 neighbourhood, row-major by z then x:
 * index = (dz+1)*3 + (dx+1); n[4] is the chunk itself. Missing neighbours may be null.
 */
export function meshChunk(n: (Chunk | null)[]): ChunkMeshData {
  const chunk = n[4]!;
  fillPadded(n);
  opaqueB.reset(); transB.reset();

  let maxY = 0;
  for (let k = 0; k < 256; k++) if (chunk.heightMap[k] > maxY) maxY = chunk.heightMap[k];
  maxY = Math.min(WORLD_HEIGHT - 1, maxY + 1);
  // heightMap may be stale after edits; scan for safety above it
  for (let y = WORLD_HEIGHT - 1; y > maxY; y--) {
    let any = false;
    const base = y << 8;
    for (let k = 0; k < 256; k++) if (chunk.blocks[base + k]) { any = true; break; }
    if (any) { maxY = y; break; }
  }

  for (let y = 0; y <= maxY; y++) {
    for (let z = 0; z < 16; z++) {
      let p = (y + 1) * SY + (z + 1) * SZ + 1;
      for (let x = 0; x < 16; x++, p++) {
        const id = padBlocks[p];
        const r = RENDER[id];
        if (r === 0) continue;
        if (r === 4) { emitCross(x, y, z, id, p); continue; }
        if (r === 3) { emitWater(x, y, z, id, p); continue; }
        let facing = -1;
        if (id === B.FURNACE) facing = chunk.blockEntities.get(Chunk.index(x, y, z))?.facing ?? 5;
        const isGlass = id === B.GLASS;
        for (let f = 0; f < 6; f++) {
          const np = p + FACE_OFF[f];
          const nid = padBlocks[np];
          if (OPAQUE[nid]) continue;
          if (isGlass && nid === B.GLASS) continue;
          const uvFace = f === facing ? 6 : f;
          emitFace(opaqueB, x, y, z, f, id, uvFace, p, true, 1);
        }
      }
    }
  }
  return { opaque: opaqueB.finish(), translucent: transB.finish() };
}

function emitFace(b: Builder, x: number, y: number, z: number, f: number, id: number, uvFace: number,
                  p: number, doAO: boolean, topH: number): void {
  const face = FACES[f];
  const np = p + FACE_OFF[f];
  const l = padLight[np];
  const sky = (l >> 4) / 15, blk = (l & 15) / 15;
  const o = (id * 7 + uvFace) * 4;
  const u0 = FACE_UV[o], v0 = FACE_UV[o + 1], u1 = FACE_UV[o + 2], v1 = FACE_UV[o + 3];
  b.ensure(4, 6);
  const base = b.v;
  const offs = AO_OFF[f];
  for (let c = 0; c < 4; c++) {
    let a = 3;
    if (doAO) {
      const oc = offs[c];
      const s1 = OPAQUE[padBlocks[p + oc[0]]], s2 = OPAQUE[padBlocks[p + oc[1]]], cr = OPAQUE[padBlocks[p + oc[2]]];
      a = (s1 && s2) ? 0 : 3 - (s1 + s2 + cr);
    }
    ao[c] = a;
    const cc = face.corners[c];
    const cy = cc[1] === 1 ? topH : 0;
    const u = (c === 0 || c === 3) ? u0 : u1;
    const v = (c < 2) ? v0 : v1;
    b.vert(x + cc[0], y + cy, z + cc[2], u, v, sky, blk, face.shade * AO_CURVE[a]);
  }
  b.quadIdx(base, ao[0] + ao[2] > ao[1] + ao[3]);
}

function emitWater(x: number, y: number, z: number, id: number, p: number): void {
  const above = padBlocks[p + SY];
  const lowered = above !== B.WATER;
  const topH = lowered ? WATER_TOP : 1;
  for (let f = 0; f < 6; f++) {
    const nid = padBlocks[p + FACE_OFF[f]];
    if (nid === B.WATER || OPAQUE[nid]) continue;
    emitFace(transB, x, y, z, f, id, f, p, false, topH);
  }
}

const CROSS = [
  [[0, 0, 0], [1, 0, 1], [1, 1, 1], [0, 1, 0]],
  [[1, 0, 0], [0, 0, 1], [0, 1, 1], [1, 1, 0]],
];

function emitCross(x: number, y: number, z: number, id: number, p: number): void {
  const l = padLight[p];
  const sky = (l >> 4) / 15, blk = (l & 15) / 15;
  const o = (id * 7 + 0) * 4;
  const u0 = FACE_UV[o], v0 = FACE_UV[o + 1], u1 = FACE_UV[o + 2], v1 = FACE_UV[o + 3];
  const b = opaqueB;
  for (const q of CROSS) {
    for (let side = 0; side < 2; side++) {
      b.ensure(4, 6);
      const base = b.v;
      for (let c = 0; c < 4; c++) {
        const cc = q[c];
        b.vert(x + cc[0], y + cc[1], z + cc[2], (c === 0 || c === 3) ? u0 : u1, c < 2 ? v0 : v1, sky, blk, 1);
      }
      if (side === 0) b.quadIdx(base, false); else b.quadIdxReversed(base);
    }
  }
}
