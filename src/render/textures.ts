import * as THREE from 'three';
import { mulberry32 } from '../util/rng';
import { TILE_NAMES, tileIndex } from './atlasLayout';

type RGB = [number, number, number];
type Ctx = CanvasRenderingContext2D;
type Rng = () => number;

let ox = 0, oy = 0; // current tile origin

function px(ctx: Ctx, x: number, y: number, c: RGB, a = 1): void {
  if (x < 0 || y < 0 || x > 15 || y > 15) return;
  ctx.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  ctx.fillRect(ox + x, oy + y, 1, 1);
}
function clear(ctx: Ctx, x: number, y: number): void {
  ctx.clearRect(ox + x, oy + y, 1, 1);
}
function shade(c: RGB, f: number): RGB {
  return [Math.min(255, c[0] * f), Math.min(255, c[1] * f), Math.min(255, c[2] * f)];
}
function noisy(ctx: Ctx, base: RGB, variance: number, rng: Rng): void {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(ctx, x, y, shade(base, 1 + (rng() - 0.5) * variance));
}
function blob(ctx: Ctx, cx: number, cy: number, r: number, c: RGB | ((x: number, y: number) => RGB), rng: Rng): void {
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    if (x * x + y * y <= r * r + rng() * r) {
      const col = typeof c === 'function' ? c(cx + x, cy + y) : c;
      px(ctx, cx + x, cy + y, col);
    }
  }
}
function rect(ctx: Ctx, x: number, y: number, w: number, h: number, c: RGB, a = 1): void {
  ctx.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  ctx.fillRect(ox + x, oy + y, w, h);
}
function mask(ctx: Ctx, rows: string[], colors: Record<string, RGB>): void {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const ch = rows[y][x];
    const c = colors[ch];
    if (c) px(ctx, x, y, c);
  }
}

const STONE: RGB = [125, 125, 125];
const DIRT: RGB = [134, 96, 67];
const GRASS: RGB = [95, 159, 53];
const SAND: RGB = [219, 207, 163];
const PLANK: RGB = [162, 130, 78];
const SNOW: RGB = [240, 245, 250];

const painters: Record<string, (ctx: Ctx, rng: Rng) => void> = {
  stone(ctx, rng) {
    noisy(ctx, STONE, 0.25, rng);
    for (let i = 0; i < 10; i++) { const x = (rng() * 15) | 0, y = (rng() * 16) | 0; px(ctx, x, y, shade(STONE, 0.7)); px(ctx, x + 1, y, shade(STONE, 0.72)); }
  },
  cobblestone(ctx, rng) {
    noisy(ctx, shade(STONE, 0.6), 0.2, rng);
    const owner = new Int8Array(256).fill(-1);
    const seeds: [number, number][] = [];
    const n = 6 + ((rng() * 2) | 0);
    for (let i = 0; i < n; i++) seeds.push([rng() * 16, rng() * 16]);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let best = 1e9, bi = 0, second = 1e9;
      for (let i = 0; i < n; i++) {
        for (const [wx, wy] of [[0, 0], [16, 0], [-16, 0], [0, 16], [0, -16]]) {
          const d = Math.hypot(x - seeds[i][0] - wx, y - seeds[i][1] - wy);
          if (d < best) { second = best; best = d; bi = i; } else if (d < second) second = d;
        }
      }
      owner[y * 16 + x] = second - best < 1.1 ? -1 : bi;
    }
    const shades = seeds.map(() => 0.8 + rng() * 0.4);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const o = owner[y * 16 + x];
      if (o < 0) px(ctx, x, y, shade(STONE, 0.5 + rng() * 0.1));
      else px(ctx, x, y, shade(STONE, shades[o] * (1 + (rng() - 0.5) * 0.15)));
    }
  },
  dirt(ctx, rng) {
    noisy(ctx, DIRT, 0.3, rng);
    for (let i = 0; i < 8; i++) px(ctx, (rng() * 16) | 0, (rng() * 16) | 0, shade(DIRT, 0.7));
  },
  grass_top(ctx, rng) { noisy(ctx, GRASS, 0.25, rng); },
  grass_side(ctx, rng) {
    painters.dirt(ctx, rng);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 16; x++) {
      if (y < 3 || rng() < 0.5) px(ctx, x, y, shade(GRASS, 1 + (rng() - 0.5) * 0.25));
    }
  },
  snow(ctx, rng) { noisy(ctx, SNOW, 0.06, rng); },
  snow_side(ctx, rng) {
    painters.dirt(ctx, rng);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 16; x++) {
      if (y < 4 || rng() < 0.5) px(ctx, x, y, shade(SNOW, 1 + (rng() - 0.5) * 0.06));
    }
  },
  sand(ctx, rng) { noisy(ctx, SAND, 0.12, rng); },
  sandstone_side(ctx, rng) {
    noisy(ctx, shade(SAND, 0.95), 0.08, rng);
    for (const r of [4, 10, 15]) for (let x = 0; x < 16; x++) px(ctx, x, r, shade(SAND, 0.78));
  },
  sandstone_top(ctx, rng) {
    noisy(ctx, shade(SAND, 1.03), 0.06, rng);
    for (let i = 0; i < 16; i++) { px(ctx, i, 0, shade(SAND, 0.8)); px(ctx, i, 15, shade(SAND, 0.8)); px(ctx, 0, i, shade(SAND, 0.8)); px(ctx, 15, i, shade(SAND, 0.8)); }
  },
  gravel(ctx, rng) {
    const cols: RGB[] = [[130, 124, 120], [100, 95, 92], [150, 140, 128]];
    for (let y = 0; y < 16; y += 2) for (let x = 0; x < 16; x += 2) {
      const c = cols[(rng() * 3) | 0];
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) px(ctx, x + dx, y + dy, shade(c, 1 + (rng() - 0.5) * 0.15));
    }
  },
  log_side(ctx, rng) {
    const a: RGB = [102, 81, 50], b: RGB = [80, 62, 38];
    for (let x = 0; x < 16; x++) {
      const base = (x % 3 === 0) ? b : a;
      for (let y = 0; y < 16; y++) px(ctx, x, y, shade(base, 1 + (rng() - 0.5) * 0.2));
    }
  },
  log_top(ctx, rng) {
    const ring1: RGB = [176, 143, 92], ring2: RGB = [150, 118, 72], bark: RGB = [90, 70, 42];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      const c = d > 7 ? bark : (Math.floor(d) % 2 === 0 ? ring1 : ring2);
      px(ctx, x, y, shade(c, 1 + (rng() - 0.5) * 0.1));
    }
  },
  planks(ctx, rng) {
    for (let board = 0; board < 4; board++) {
      const seam = (board * 5 + 3) % 16;
      const f = 0.92 + rng() * 0.14;
      for (let y = board * 4; y < board * 4 + 4; y++) for (let x = 0; x < 16; x++) {
        let c = shade(PLANK, f * (1 + (rng() - 0.5) * 0.12));
        if (y === board * 4 + 3 || x === seam) c = shade(PLANK, 0.62);
        px(ctx, x, y, c);
      }
    }
  },
  leaves(ctx, rng) {
    const g: RGB = [60, 140, 40];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (rng() < 0.25) clear(ctx, x, y);
      else px(ctx, x, y, shade(g, 1 + (rng() - 0.5) * 0.5));
    }
  },
  glass(ctx) {
    const edge: RGB = [215, 235, 245];
    for (let i = 0; i < 16; i++) { px(ctx, i, 0, edge); px(ctx, i, 15, edge); px(ctx, 0, i, edge); px(ctx, 15, i, edge); }
    px(ctx, 3, 4, edge); px(ctx, 4, 3, edge); px(ctx, 10, 12, edge); px(ctx, 11, 11, edge);
  },
  water(ctx, rng) { noisy(ctx, [50, 90, 200], 0.1, rng); },
  bedrock(ctx, rng) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = 25 + rng() * 70; px(ctx, x, y, [v, v, v]); }
  },
  table_top(ctx, rng) {
    painters.planks(ctx, rng);
    const d = shade(PLANK, 0.5);
    for (let i = 0; i < 16; i++) { px(ctx, i, 0, d); px(ctx, i, 15, d); px(ctx, 0, i, d); px(ctx, 15, i, d); px(ctx, i, 7, d); px(ctx, 7, i, d); }
  },
  table_side(ctx, rng) {
    painters.planks(ctx, rng);
    const d: RGB = [70, 50, 30];
    rect(ctx, 0, 0, 16, 2, shade(PLANK, 0.75));
    // saw: blade + handle
    for (let x = 3; x < 10; x++) { px(ctx, x, 6, d); px(ctx, x, 7, [150, 150, 150]); }
    for (let x = 3; x < 10; x += 2) px(ctx, x, 8, [120, 120, 120]);
    rect(ctx, 10, 5, 2, 4, d);
    // hammer
    rect(ctx, 11, 10, 3, 2, [100, 100, 100]);
    rect(ctx, 12, 12, 1, 3, d);
  },
  furnace_side(ctx, rng) {
    painters.cobblestone(ctx, rng);
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(ox, oy, 16, 16);
  },
  furnace_top(ctx, rng) {
    painters.cobblestone(ctx, rng);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(ox, oy, 16, 16);
  },
  furnace_front(ctx, rng) {
    painters.furnace_side(ctx, rng);
    rect(ctx, 4, 8, 8, 5, [25, 22, 20]);
    rect(ctx, 4, 12, 8, 1, [90, 40, 20]);
    rect(ctx, 3, 7, 10, 1, shade(STONE, 0.5));
  },
  torch(ctx) {
    rect(ctx, 7, 6, 2, 10, [120, 85, 50]);
    rect(ctx, 7, 3, 2, 3, [255, 200, 60]);
    px(ctx, 7, 3, [255, 240, 150]); px(ctx, 8, 5, [240, 130, 30]);
  },
  cactus_side(ctx, rng) {
    const g: RGB = [80, 140, 60];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const stripe = x % 4 === 1;
      px(ctx, x, y, shade(g, (stripe ? 0.75 : 1) * (1 + (rng() - 0.5) * 0.12)));
    }
    for (let i = 0; i < 8; i++) px(ctx, ((rng() * 4) | 0) * 4 + 3, (rng() * 16) | 0, [220, 230, 190]);
  },
  cactus_top(ctx, rng) {
    const g: RGB = [110, 170, 80];
    noisy(ctx, g, 0.1, rng);
    for (let i = 0; i < 16; i++) { px(ctx, i, 0, shade(g, 0.7)); px(ctx, i, 15, shade(g, 0.7)); px(ctx, 0, i, shade(g, 0.7)); px(ctx, 15, i, shade(g, 0.7)); }
  },
  tall_grass(ctx, rng) {
    const blades = 6 + ((rng() * 3) | 0);
    for (let i = 0; i < blades; i++) {
      const x = 1 + ((rng() * 14) | 0), h = 6 + ((rng() * 9) | 0);
      const lean = rng() < 0.5 ? -1 : 1;
      for (let j = 0; j < h; j++) px(ctx, x + (j > h * 0.6 ? lean : 0), 15 - j, shade(GRASS, 0.85 + rng() * 0.3));
    }
  },
  flower_red(ctx) { flower(ctx, [210, 40, 40]); },
  flower_yellow(ctx) { flower(ctx, [245, 215, 50]); },
  bricks(ctx, rng) {
    const brick: RGB = [150, 75, 60], mortar: RGB = [190, 185, 180];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const row = y >> 2;
      const off = (row & 1) ? 4 : 0;
      const isMortar = (y & 3) === 3 || ((x + off) & 7) === 7;
      px(ctx, x, y, isMortar ? mortar : shade(brick, 1 + (rng() - 0.5) * 0.2));
    }
  },
  stone_bricks(ctx, rng) {
    noisy(ctx, STONE, 0.15, rng);
    const g = shade(STONE, 0.6);
    for (let x = 0; x < 16; x++) { px(ctx, x, 7, g); px(ctx, x, 15, g); }
    for (let y = 0; y < 7; y++) px(ctx, 7, y, g);
    for (let y = 8; y < 15; y++) { px(ctx, 3, y, g); px(ctx, 11, y, g); }
  },
  wool(ctx, rng) {
    const w: RGB = [230, 230, 225];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = ((x + y) % 4 === 0) || ((x - y + 32) % 4 === 0);
      px(ctx, x, y, shade(w, (d ? 0.9 : 1) * (1 + (rng() - 0.5) * 0.05)));
    }
  },
  iron_block(ctx, rng) {
    const c: RGB = [220, 220, 220];
    noisy(ctx, c, 0.04, rng);
    for (let i = 0; i < 16; i++) { px(ctx, i, 0, [245, 245, 245]); px(ctx, 0, i, [245, 245, 245]); px(ctx, i, 15, [160, 160, 160]); px(ctx, 15, i, [160, 160, 160]); }
  },
  lamp(ctx, rng) {
    const c: RGB = [240, 200, 110];
    noisy(ctx, c, 0.08, rng);
    rect(ctx, 0, 0, 16, 2, [130, 95, 50]); rect(ctx, 0, 14, 16, 2, [130, 95, 50]);
    rect(ctx, 0, 0, 2, 16, [130, 95, 50]); rect(ctx, 14, 0, 2, 16, [130, 95, 50]);
    rect(ctx, 5, 5, 6, 6, [255, 240, 190]);
  },
  // ---- items ----
  stick(ctx) {
    for (let i = 0; i < 11; i++) { px(ctx, 3 + i, 13 - i, [120, 85, 50]); px(ctx, 4 + i, 13 - i, [90, 62, 35]); }
  },
  coal(ctx, rng) {
    blob(ctx, 8, 8, 5, () => { const v = 20 + rng() * 30; return [v, v, v]; }, rng);
    px(ctx, 6, 6, [90, 90, 90]); px(ctx, 9, 5, [80, 80, 80]);
  },
  iron_ingot(ctx) { ingot(ctx, [220, 220, 220]); },
  gold_ingot(ctx) { ingot(ctx, [250, 215, 60]); },
  crystal(ctx) {
    const c: RGB = [90, 230, 220];
    for (let y = 2; y < 14; y++) {
      const w = y < 6 ? (y - 2) * 1.5 + 1 : (14 - y) * 0.8 + 1;
      for (let x = Math.round(8 - w); x <= Math.round(7 + w); x++) px(ctx, x, y, shade(c, y < 6 ? 1.1 : 0.85));
    }
    px(ctx, 6, 4, [255, 255, 255]); px(ctx, 7, 4, [255, 255, 255]); px(ctx, 6, 5, [230, 255, 255]);
  },
  apple(ctx, rng) {
    blob(ctx, 8, 9, 5, (x, y) => shade([200, 30, 30], 1 - (x + y - 17) * 0.03), rng);
    px(ctx, 6, 7, [255, 160, 160]);
    rect(ctx, 8, 2, 1, 3, [100, 70, 40]);
    rect(ctx, 9, 2, 2, 1, [70, 160, 50]); px(ctx, 10, 3, [70, 160, 50]);
  },
  raw_meat(ctx, rng) {
    blob(ctx, 8, 8, 5, [210, 80, 85], rng);
    for (let i = 0; i < 6; i++) px(ctx, 5 + ((rng() * 7) | 0), 5 + ((rng() * 7) | 0), [250, 225, 225]);
    px(ctx, 4, 8, [250, 240, 240]); px(ctx, 3, 8, [250, 240, 240]);
  },
  cooked_meat(ctx, rng) {
    blob(ctx, 8, 8, 5, [140, 85, 45], rng);
    for (let i = 0; i < 6; i++) px(ctx, 5 + ((rng() * 7) | 0), 5 + ((rng() * 7) | 0), [90, 50, 25]);
    px(ctx, 4, 8, [230, 220, 200]); px(ctx, 3, 8, [230, 220, 200]);
  },
};

function flower(ctx: Ctx, c: RGB): void {
  rect(ctx, 7, 8, 2, 8, [60, 140, 40]);
  px(ctx, 9, 11, [60, 140, 40]); px(ctx, 10, 10, [60, 140, 40]);
  rect(ctx, 6, 4, 4, 4, c);
  px(ctx, 7, 5, shade(c, 0.55)); px(ctx, 8, 6, shade(c, 0.55)); px(ctx, 7, 6, shade(c, 0.7)); px(ctx, 8, 5, shade(c, 0.7));
  px(ctx, 6, 4, shade(c, 1.15)); px(ctx, 9, 7, shade(c, 0.85));
}

function ingot(ctx: Ctx, c: RGB): void {
  for (let y = 6; y < 12; y++) {
    const inset = Math.max(0, 8 - y) + 1;
    for (let x = 2 + inset; x < 14 - inset + 1; x++) px(ctx, x, y, y === 6 ? shade(c, 1.15) : y === 11 ? shade(c, 0.7) : c);
  }
}

function ore(color: RGB) {
  return (ctx: Ctx, rng: Rng) => {
    painters.stone(ctx, rng);
    const n = 5 + ((rng() * 3) | 0);
    for (let i = 0; i < n; i++) {
      const cx = 2 + ((rng() * 12) | 0), cy = 2 + ((rng() * 12) | 0);
      const sz = 2 + ((rng() * 2) | 0);
      for (let y = 0; y < sz; y++) for (let x = 0; x < sz; x++) if (rng() < 0.85) px(ctx, cx + x, cy + y, shade(color, 1 + (rng() - 0.5) * 0.3));
    }
  };
}
painters.coal_ore = ore([30, 30, 30]);
painters.iron_ore = ore([216, 175, 147]);
painters.gold_ore = ore([250, 215, 60]);
painters.crystal_ore = ore([90, 230, 220]);

for (let s = 0; s < 8; s++) {
  painters[`crack_${s}`] = (ctx, rng) => {
    for (let l = 0; l <= s; l++) {
      let x = (rng() * 16) | 0, y = (rng() * 16) | 0;
      for (let k = 0; k < 6 + s; k++) {
        px(ctx, x, y, [20, 20, 20], 0.85);
        x += ((rng() * 3) | 0) - 1; y += ((rng() * 3) | 0) - 1;
      }
    }
  };
}

const PICKAXE = [
  '................', '.....HHHHHH.....', '...HHHHHHHHHH...', '..HHH..SS..HHH..', '..HH...SS...HH..',
  '.......SS.......', '.......SS.......', '.......SS.......', '.......SS.......', '.......SS.......',
  '.......SS.......', '.......SS.......', '.......SS.......', '.......SS.......', '................', '................',
];
const AXE = [
  '................', '...HHHHSS.......', '..HHHHHSS.......', '..HHHHHSS.......', '..HHHHHSS.......',
  '...HHHHSS.......', '.......SS.......', '.......SS.......', '.......SS.......', '.......SS.......',
  '.......SS.......', '.......SS.......', '.......SS.......', '.......SS.......', '................', '................',
];
const SHOVEL = [
  '................', '......HHHH......', '.....HHHHHH.....', '.....HHHHHH.....', '.....HHHHHH.....',
  '......HHHH......', '.......SS.......', '.......SS.......', '.......SS.......', '.......SS.......',
  '.......SS.......', '.......SS.......', '.......SS.......', '......SSSS......', '................', '................',
];
const SWORD = [
  '................', '.......HH.......', '......HDDH......', '......HDDH......', '......HDDH......',
  '......HDDH......', '......HDDH......', '......HDDH......', '......HDDH......', '......HDDH......',
  '....SSSSSSSS....', '.......SS.......', '.......SS.......', '.......SS.......', '......SSSS......', '................',
];
const TOOL_MASKS: Record<string, string[]> = { pickaxe: PICKAXE, axe: AXE, shovel: SHOVEL, sword: SWORD };
const TIER_COLORS: Record<string, RGB> = { wood: [160, 125, 75], stone: [130, 130, 130], iron: [220, 220, 220], crystal: [90, 230, 220] };
for (const [tier, col] of Object.entries(TIER_COLORS)) {
  for (const [kind, m] of Object.entries(TOOL_MASKS)) {
    painters[`${tier}_${kind}`] = (ctx) => mask(ctx, m, { H: col, D: shade(col, 0.75), S: [120, 85, 50] });
  }
}

let atlasCanvas: HTMLCanvasElement | null = null;
let atlasTexture: THREE.CanvasTexture | null = null;

export function getAtlasCanvas(): HTMLCanvasElement {
  if (atlasCanvas) return atlasCanvas;
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  for (const name of TILE_NAMES) {
    const i = tileIndex(name);
    ox = (i & 15) * 16; oy = (i >> 4) * 16;
    const p = painters[name];
    if (!p) throw new Error(`No painter for tile ${name}`);
    p(ctx, mulberry32(i * 7919));
  }
  atlasCanvas = canvas;
  return canvas;
}

export function getAtlasTexture(): THREE.CanvasTexture {
  if (atlasTexture) return atlasTexture;
  const t = new THREE.CanvasTexture(getAtlasCanvas());
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  atlasTexture = t;
  return t;
}

let atlasPixels: Uint8ClampedArray | null = null;

/** Average colour of a tile (for particles). Reads the atlas pixels once. */
export function tileAverageColor(name: string): RGB {
  if (!atlasPixels) atlasPixels = getAtlasCanvas().getContext('2d')!.getImageData(0, 0, 256, 256).data;
  const d = atlasPixels;
  const i = tileIndex(name);
  const x0 = (i & 15) * 16, y0 = (i >> 4) * 16;
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = y0; y < y0 + 16; y++) for (let x = x0; x < x0 + 16; x++) {
    const k = (y * 256 + x) * 4;
    if (d[k + 3] > 128) { r += d[k]; g += d[k + 1]; b += d[k + 2]; n++; }
  }
  return n ? [r / n, g / n, b / n] : [128, 128, 128];
}
