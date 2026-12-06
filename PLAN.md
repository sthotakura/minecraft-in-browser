# Blockhaven: Implementation Plan for a Single-Player Browser Voxel Sandbox Game

> **Who this is for:** a coding agent that will build the whole game from this document in one go.
> **Read the whole document before writing any code.** Every design decision has already been made.
> Do not stop to ask questions. When something is not specified, pick the simplest option that works and
> write it down in `NOTES.md`.

---

## 0. Ground rules for the implementing agent

1. **Originality (required).** This is an *original* game in the open-world block-building survival genre.
   - The game is called **Blockhaven**. Never use the name "Minecraft", its logo, fonts, textures, sounds,
     mob names or mob designs (no creepers, endermen, etc.).
   - All textures are **generated in code at runtime** (Section 8). There are no downloaded image or audio assets.
   - Generic genre ideas are fine: blocks, mining, crafting grids, day/night, ores, health and hunger.
2. **Build in milestones (Section 17), in order.** After each milestone:
   - `npm run build` must succeed with zero TypeScript errors.
   - `npm test` must pass.
   - Commit to git with the message `Milestone N: <title>`. Run `git init` first if needed.
3. **Never leave the game broken between milestones.** Each milestone must give a playable build.
4. **Keep it single-threaded.** Do not use Web Workers, apart from the optional stretch goal. Budget work per frame instead.
5. **Dependencies:** only `three`, `simplex-noise`, and the dev tools listed in Section 2. Do not add more.
   Do not add a UI framework: the UI is plain DOM and CSS.
6. Expose the running game as `window.game` so it can be inspected from the console.

---

## 1. Game summary (what "done" looks like)

A player opens `index.html`, which is served by Vite, and sees a title screen. They create a world with a name,
an optional seed and a mode (Survival or Creative). They then spawn in an infinite, procedurally generated
world of blocks. The world has plains, forests, deserts, snowy areas, mountains, oceans, beaches, caves, ores and trees.

The player can:
- Walk, sprint, sneak, jump and swim. In Creative they can also fly. They collide with blocks.
- Look around with the mouse (pointer lock), and break and place blocks with the mouse buttons.
- Use a 9-slot hotbar and a 36-slot inventory, and craft in a 2×2 grid or at a 3×3 crafting table.
- Smelt in a furnace, and mine with tools whose tiers affect speed and drops.
- Survive: health, hunger, fall damage, drowning, death and respawn.
- Experience a day/night cycle with sky light and torch light, and smooth ambient occlusion.
- Meet passive and hostile mobs, and fight them with melee combat.
- Save automatically to IndexedDB, then quit and resume later. Multiple worlds are supported.
- Use a pause menu and settings (render distance, FOV, mouse sensitivity), plus an F3 debug overlay.

Target: 60 FPS at render distance 6 on a mid-range laptop in Chrome or Firefox.

**Non-goals:** multiplayer, mods, redstone-like logic, the nether or other dimensions, villages or structures,
boats or minecarts, enchanting, mobile or touch controls.

---

## 2. Tech stack and project setup

- **Language:** TypeScript in strict mode.
- **Bundler and dev server:** Vite.
- **3D:** three.js (WebGL2). Use a custom `ShaderMaterial` for chunks.
- **Noise:** `simplex-noise` v4 (`createNoise2D`, `createNoise3D`) with our own seeded PRNG.
- **Tests:** Vitest, running in a Node environment, for pure-logic modules only.
- **Persistence:** IndexedDB through a tiny hand-written promise wrapper. Settings go in localStorage.

### 2.1 `package.json` (create it exactly like this; do not use `npm create`, which is interactive)

```json
{
  "name": "blockhaven",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview",
    "test": "vitest run"
  },
  "dependencies": {
    "simplex-noise": "^4.0.3",
    "three": "^0.170.0"
  },
  "devDependencies": {
    "@types/three": "^0.170.0",
    "typescript": "^5.6.0",
    "vite": "^5.4.0",
    "vitest": "^2.1.0"
  }
}
```

### 2.2 `tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "isolatedModules": true,
    "noUnusedLocals": false,
    "types": ["vite/client"]
  },
  "include": ["src", "tests"]
}
```

### 2.3 `vite.config.ts`

```ts
import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
} as any);
```

### 2.4 `index.html`

A full-viewport `<canvas id="game">` plus a `<div id="ui">` overlay root, loading `/src/main.ts` as a module.
Set the body to `margin:0; overflow:hidden; background:#000; user-select:none;`. Add
`oncontextmenu="return false"` on `<body>` so that right-click does not open a menu.

---

## 3. File layout

```
index.html
package.json  tsconfig.json  vite.config.ts  NOTES.md
src/
  main.ts                     bootstrap: settings, menus, start/stop Game
  config.ts                   all tunable constants (Section 4)
  Game.ts                     owns World, Player, renderer, loop, UI; update order
  util/
    math.ts                   mod(), clamp(), lerp(), Vec3 helpers, AABB type
    rng.ts                    mulberry32, hashString, hash2/hash3, chunkRng
    noise.ts                  seeded noise fields + fbm helpers
  engine/
    Renderer.ts               three.js WebGLRenderer, scene, camera, resize
    Input.ts                  keyboard/mouse state, pointer lock, double-tap detection
    Loop.ts                   requestAnimationFrame + fixed-step accumulator
  world/
    blocks.ts                 Block registry (Section 5)
    items.ts                  Item registry (blocks + non-block items)
    Chunk.ts                  Chunk storage + state
    World.ts                  chunk map, get/setBlock, streaming, edits, block entities
    lighting.ts               sky/block light flood-fill (Section 10)
    generation/
      TerrainGenerator.ts     height/biome/caves/surface (Section 7)
      features.ts             trees, cacti, plants, ores
  render/
    textures.ts               procedural texture atlas + item icon canvases (Section 8)
    chunkMaterial.ts          ShaderMaterial for chunks (Section 9.4)
    ChunkMesher.ts            builds BufferGeometry for a chunk (Section 9)
    Sky.ts                    sky color, sun, moon, fog, day/night
    SelectionBox.ts           outline of targeted block + break progress overlay
    HeldItem.ts               (optional) item in hand in bottom-right
  player/
    physics.ts                AABB vs voxel collision (Section 11)
    raycast.ts                voxel DDA + ray/AABB (Section 12)
    Player.ts                 state: pos, vel, yaw/pitch, health, hunger, inventory, mode
    PlayerController.ts       input → movement, breaking, placing, attacking
  entities/
    Entity.ts                 base: body, health, update, mesh
    ItemEntity.ts             dropped items
    Mob.ts                    Grazer (passive), Lurker (hostile)
    mobModels.ts              box-model meshes
    EntityManager.ts          spawn, update, despawn, raycast
  gameplay/
    Inventory.ts              slots, add/remove/merge (pure logic)
    recipes.ts                recipe data
    crafting.ts               recipe matching (pure logic)
    smelting.ts               furnace recipes and fuel values + furnace tick
    mining.ts                 break time / harvest rules (pure logic)
    survival.ts               hunger, regen, damage, drowning
  ui/
    styles.css
    Menus.ts                  title, world list, create world, pause, settings, death, loading
    Hud.ts                    crosshair, hotbar, hearts, hunger, air bubbles, toasts
    InventoryScreen.ts        player inventory / crafting table / furnace / creative palette
    DebugOverlay.ts           F3
    icons.ts                  item icon data-URLs
  audio/
    Sound.ts                  procedural WebAudio sound effects
  save/
    db.ts                     IndexedDB wrapper
    SaveManager.ts            world list, load/save world meta + modified chunks
tests/
  math.test.ts  raycast.test.ts  physics.test.ts  crafting.test.ts
  inventory.test.ts  mining.test.ts  worldgen.test.ts  chunk.test.ts
```

**Rule:** files in `util/`, `gameplay/` (except UI glue), `player/physics.ts`, `player/raycast.ts`,
`world/Chunk.ts` and `world/generation/*` must **not** touch the DOM. That keeps them testable in Node.

---

## 4. Constants (`src/config.ts`)

```ts
export const CHUNK_SIZE = 16;          // x and z
export const WORLD_HEIGHT = 128;       // y in [0, 127]
export const SEA_LEVEL = 48;
export const CHUNK_VOLUME = CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT; // 32768

export const DEFAULT_RENDER_DISTANCE = 6; // chunks (radius); settings range 2..12
export const GEN_BUDGET_MS = 6;           // per frame for terrain generation + lighting
export const MESH_BUDGET_MS = 6;          // per frame for meshing
export const MAX_GEN_PER_FRAME = 4;

export const PHYSICS_HZ = 60;             // fixed step
export const TICKS_PER_SECOND = 20;       // game logic tick (every 3rd physics step)

export const PLAYER_WIDTH = 0.6;
export const PLAYER_HEIGHT = 1.8;
export const PLAYER_EYE = 1.62;
export const PLAYER_SNEAK_HEIGHT = 1.5;   // eye drops to 1.32 while sneaking
export const GRAVITY = 32;                // blocks/s^2
export const JUMP_VELOCITY = 9.0;         // ~1.25 block jump
export const TERMINAL_VELOCITY = 60;
export const WALK_SPEED = 4.3;
export const SPRINT_SPEED = 5.6;
export const SNEAK_SPEED = 1.3;
export const FLY_SPEED = 10.9;
export const FLY_SPRINT_SPEED = 21.6;
export const SWIM_SPEED = 2.2;
export const REACH = 5;                   // blocks

export const DAY_LENGTH_SECONDS = 1200;   // full cycle, 20 minutes
export const MAX_HEALTH = 20;             // 10 hearts
export const MAX_HUNGER = 20;
export const MAX_AIR = 10;                // seconds of breath
export const AUTOSAVE_SECONDS = 30;
export const MAX_STACK = 64;
```

---

## 5. Blocks

### 5.1 Block definition

```ts
export type RenderType = 'none' | 'opaque' | 'cutout' | 'translucent' | 'cross';
export type ToolType = 'pickaxe' | 'axe' | 'shovel' | 'sword' | null;

export interface BlockDef {
  id: number;            // 0..255, also its item id
  name: string;          // 'stone'
  displayName: string;   // 'Stone'
  tex: { top: string; bottom: string; side: string; front?: string }; // tile names from the atlas
  render: RenderType;
  solid: boolean;        // collides with entities
  opaque: boolean;       // hides neighbour faces, blocks light, counts for AO
  hardness: number;      // -1 = unbreakable, 0 = instant
  tool: ToolType;        // preferred tool (speeds mining)
  minTier: number;       // 0 = can harvest by hand; otherwise needs `tool` with tier >= minTier to drop
  drops: (rng: () => number) => { id: number; count: number }[]; // default: itself x1
  light: number;         // emitted block light 0..15
  lightFilter: number;   // extra light loss when light passes through (leaves 1, water 2), 0 otherwise
  replaceable: boolean;  // placing a block into it replaces it (air, water, tall grass)
  needsSupport: boolean; // breaks when the block below is removed (plants, torch)
  targetable: boolean;   // raycast can hit it (false for air and water)
}
```

### 5.2 Block table (ids are fixed; never renumber, because saves depend on them)

| id | name | textures (top / bottom / side) | render | solid | opaque | hardness | tool, minTier | drops | notes |
|---|---|---|---|---|---|---|---|---|---|
| 0 | air | – | none | no | no | – | – | – | replaceable, not targetable |
| 1 | stone | stone | opaque | y | y | 1.5 | pickaxe, 1 | cobblestone | |
| 2 | grass | grass_top / dirt / grass_side | opaque | y | y | 0.6 | shovel, 0 | dirt | |
| 3 | dirt | dirt | opaque | y | y | 0.5 | shovel, 0 | self | |
| 4 | cobblestone | cobblestone | opaque | y | y | 2.0 | pickaxe, 1 | self | |
| 5 | planks | planks | opaque | y | y | 2.0 | axe, 0 | self | |
| 6 | log | log_top / log_top / log_side | opaque | y | y | 2.0 | axe, 0 | self | |
| 7 | leaves | leaves | cutout | y | no | 0.2 | –, 0 | 5% apple, else nothing | lightFilter 1 |
| 8 | sand | sand | opaque | y | y | 0.5 | shovel, 0 | self | |
| 9 | gravel | gravel | opaque | y | y | 0.6 | shovel, 0 | self | |
| 10 | water | water | translucent | no | no | – | – | – | not targetable, replaceable, lightFilter 2 |
| 11 | glass | glass | cutout | y | no | 0.3 | –, 0 | nothing | |
| 12 | coal_ore | coal_ore | opaque | y | y | 3.0 | pickaxe, 1 | coal ×1 | |
| 13 | iron_ore | iron_ore | opaque | y | y | 3.0 | pickaxe, 2 | self | smelt → iron ingot |
| 14 | gold_ore | gold_ore | opaque | y | y | 3.0 | pickaxe, 3 | self | smelt → gold ingot |
| 15 | crystal_ore | crystal_ore | opaque | y | y | 3.0 | pickaxe, 3 | crystal ×1 | the "diamond-tier" gem; called **Crystal** |
| 16 | bedrock | bedrock | opaque | y | y | -1 | – | – | |
| 17 | crafting_table | table_top / planks / table_side | opaque | y | y | 2.5 | axe, 0 | self | right-click opens 3×3 crafting |
| 18 | furnace | furnace_top / furnace_top / furnace_side, front: furnace_front | opaque | y | y | 3.5 | pickaxe, 1 | self | right-click opens furnace; front faces the player when placed |
| 19 | torch | torch | cross | no | no | 0 | –, 0 | self | light 14, needsSupport |
| 20 | snow_grass | snow / dirt / snow_side | opaque | y | y | 0.6 | shovel, 0 | dirt | |
| 21 | cactus | cactus_top / cactus_top / cactus_side | opaque | y | y | 0.4 | –, 0 | self | touching it deals 1 damage per 0.5 s |
| 22 | sandstone | sandstone_top / sandstone_top / sandstone_side | opaque | y | y | 0.8 | pickaxe, 1 | self | |
| 23 | tall_grass | tall_grass | cross | no | no | 0 | – | nothing | replaceable, needsSupport |
| 24 | flower_red | flower_red | cross | no | no | 0 | – | self | needsSupport |
| 25 | flower_yellow | flower_yellow | cross | no | no | 0 | – | self | needsSupport |
| 26 | bricks | bricks | opaque | y | y | 2.0 | pickaxe, 1 | self | crafted (Section 13.6) |
| 27 | stone_bricks | stone_bricks | opaque | y | y | 1.5 | pickaxe, 1 | self | |
| 28 | wool | wool | opaque | y | y | 0.8 | –, 0 | self | dropped by Grazer (mob) |
| 29 | iron_block | iron_block | opaque | y | y | 5.0 | pickaxe, 2 | self | |
| 30 | lamp | lamp | opaque | y | y | 0.3 | –, 0 | self | light 15 |

Helper accessors over a dense array (`BLOCKS: BlockDef[]`, indexed by id), so the mesher and physics never use a Map lookup:
`isSolid(id)`, `isOpaque(id)`, `isTargetable(id)`, `lightFilter(id)`, `lightEmission(id)`.
Also build `Uint8Array` lookup tables `SOLID[256]`, `OPAQUE[256]`, `RENDER[256]` for the hot paths.

### 5.3 Items

Items and blocks share one id space. **A block's item id equals its block id (0–255).** Non-block items use ids **≥ 256**.

```ts
export interface ItemDef {
  id: number; name: string; displayName: string;
  icon: string;                  // tile or icon name (Section 8)
  maxStack: number;              // 64 by default, tools 1
  blockId?: number;              // for placeable items
  tool?: { type: ToolType; tier: number; durability: number; damage: number };
  food?: number;                 // hunger restored
  fuel?: number;                 // seconds of furnace burn
}
```

| id | item | notes |
|---|---|---|
| 256 | stick | fuel 2.5 s |
| 257 | coal | fuel 40 s |
| 258 | iron_ingot | |
| 259 | gold_ingot | |
| 260 | crystal | |
| 261 | apple | food 4 |
| 262 | raw_meat | food 3 |
| 263 | cooked_meat | food 8 |
| 270–273 | wooden pickaxe / axe / shovel / sword | tier 1, durability 64 |
| 274–277 | stone pickaxe / axe / shovel / sword | tier 2, durability 128 |
| 278–281 | iron pickaxe / axe / shovel / sword | tier 3, durability 256 |
| 282–285 | crystal pickaxe / axe / shovel / sword | tier 4, durability 1024 |

Damage: hand 1. Sword by tier: 4, 5, 6, 7. Axe: 3, 4, 5, 6. Pickaxe and shovel: 2, 3, 4, 5.
Tier mining speed: `TIER_SPEED = [1, 2, 4, 6, 8]`, indexed by tier, where 0 = hand.
Block items: planks, logs and the crafting table are fuel (planks 15 s, log 15 s, crafting table 15 s).

An inventory slot is `{ id: number; count: number; durability?: number } | null`.

---

## 6. Coordinates, chunks and the world

### 6.1 Coordinate rules
- World block coordinates are integers. Block `(x, y, z)` occupies `[x, x+1) × [y, y+1) × [z, z+1)`.
- The chunk of block x is `cx = x >> 4` (this works for negative ints). The local coordinate is `lx = x & 15`.
- For floats: `Math.floor(f)` first, then shift.
- Use `mod(n, m) = ((n % m) + m) % m` wherever a remainder may be negative.
- Chunk key: `` `${cx},${cz}` ``.
- Directions: +Y is up. A camera with yaw 0 looks toward −Z.

### 6.2 `Chunk`

```ts
export enum ChunkState { Generated = 1, Lit = 2, Meshed = 3 }
export class Chunk {
  readonly blocks = new Uint8Array(CHUNK_VOLUME);
  readonly light  = new Uint8Array(CHUNK_VOLUME);   // high nibble = sky (0..15), low nibble = block (0..15)
  state = ChunkState.Generated;
  dirtyMesh = true;          // needs (re)mesh
  modified = false;          // edited by the player, so it must be saved
  meshOpaque: THREE.Mesh | null = null;      // created by the World/renderer, not inside Chunk.ts logic
  meshTranslucent: THREE.Mesh | null = null;
  blockEntities = new Map<number, FurnaceState>(); // key = local index
  heightMap = new Uint8Array(256); // highest non-air y per column (used for spawn and mob spawning)
  constructor(public cx: number, public cz: number) {}
  static index(x: number, y: number, z: number) { return (y << 8) | (z << 4) | x; }
  get(x: number, y: number, z: number) { return this.blocks[(y << 8) | (z << 4) | x]; }
  set(x: number, y: number, z: number, id: number) { this.blocks[(y << 8) | (z << 4) | x] = id; }
}
```

Keep Chunk.ts free of three.js imports by typing the meshes as `unknown` or `any`, or by keeping the mesh references in a `Map` inside the renderer.
Either approach is fine, but the tests must not need WebGL.

### 6.3 `World`

- `chunks: Map<string, Chunk>`
- `getBlock(x, y, z)`: if `y < 0`, return BEDROCK. If `y >= 128`, return AIR. If the chunk is not loaded, return AIR.
- `setBlock(x, y, z, id, opts?)`: sets the block, marks the chunk `modified = true` and `dirtyMesh = true`,
  and also marks a neighbour chunk dirty if `lx` or `lz` is 0 or 15. Then it triggers relighting (M5+) and
  runs support checks: if the block above `needsSupport` and the new block is not solid, break the block
  above and drop it. **Remesh edited chunks in the same frame** (bypass the mesh budget for them) so that edits never flicker.
- `getLight(x, y, z)` returns the packed byte. Out-of-world or unloaded: sky 15, block 0.
- `isSolidAt(x, y, z)` for physics: **an unloaded chunk counts as solid**, so the player never falls through an unloaded world.

### 6.4 Chunk streaming (call every frame from `Game.update`)

With player chunk `(pcx, pcz)` and render distance `R`:
1. **Generate:** collect every missing chunk with Chebyshev distance `≤ R + 1`, sorted by squared distance
   (nearest first). Generate them until `GEN_BUDGET_MS` or `MAX_GEN_PER_FRAME` runs out.
   Generation = terrain + features + **column sky light** (Section 10.2). If the world save contains
   a stored copy of this chunk, use the saved blocks instead of generating, but still compute the column sky light.
   The state is then `Generated`.
2. **Light:** for chunks with distance `≤ R` and state `Generated` whose 8 neighbours all exist: run the
   flood fill (Section 10.3). The state becomes `Lit`.
3. **Mesh:** for chunks with distance `≤ R` that are `Lit` with `dirtyMesh`, and whose 4 edge neighbours exist,
   nearest first: build the mesh within `MESH_BUDGET_MS`. The state becomes `Meshed`.
4. **Unload:** chunks with distance `> R + 2`. Before dropping a `modified` chunk, copy its blocks and block
   entities into the SaveManager's pending map. Dispose the geometries
   (`geometry.dispose()`) and remove the meshes from the scene.

**Loading screen:** when a world is opened, show "Generating world… N%" and run the streaming loop with a
large budget (about 30 ms per frame) until every chunk within distance 2 of the spawn is `Meshed`. Only then start the player physics.

---

## 7. World generation (`TerrainGenerator.ts`, `features.ts`)

**Hard requirement: generation must be a pure, deterministic function of `(seed, cx, cz)`.** It must not depend on
the order in which chunks are generated or on which neighbours are loaded.

### 7.1 Seeded randomness (`util/rng.ts`)

```ts
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashString(s: string): number {           // FNV-1a, for text seeds
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
export function hash2(seed: number, x: number, z: number): number { // deterministic 0..1
  let h = (seed ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(z | 0, 0x165667b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export function chunkRng(seed: number, cx: number, cz: number, salt: number) {
  return mulberry32(Math.floor(hash2(seed ^ salt, cx, cz) * 4294967296));
}
```

Seed input: an empty field gives a random 32-bit int. A purely numeric string uses `parseInt`. Anything else uses `hashString`.

### 7.2 Noise fields (`util/noise.ts`)

Create each field with its own PRNG: `createNoise2D(mulberry32(seed + k))`, with k = 1, 2, 3, … per field.

```ts
export function fbm2(n: (x: number, y: number) => number, x: number, z: number, oct: number, gain = 0.5, lac = 2) {
  let amp = 1, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) { sum += amp * n(x * freq, z * freq); norm += amp; amp *= gain; freq *= lac; }
  return sum / norm; // roughly -1..1
}
```

Fields:
| field | type | scale (multiply x and z by) | octaves |
|---|---|---|---|
| continental | 2D | 1/700 | 4 |
| mountain | 2D | 1/350 | 4 |
| detail | 2D | 1/60 | 3 |
| temperature | 2D | 1/500 | 2 |
| moisture | 2D | 1/450 | 2 |
| cave A, cave B | 3D | 1/48 (y scaled 1/32) | 1 |
| cavern | 3D | 1/80 | 2 |

### 7.3 Height function (pure; also used by tree placement and spawn search)

```ts
height(x, z):
  c = fbm2(continental, x/700, z/700, 4)            // -1..1
  m = max(0, fbm2(mountain, x/350, z/350, 4))       // 0..1
  d = fbm2(detail, x/60, z/60, 3)
  h = SEA_LEVEL + 2 + c * 22 + (m * m) * 55 * smoothstep(-0.1, 0.4, c) + d * 4
  return clamp(floor(h), 4, WORLD_HEIGHT - 8)
```

### 7.4 Biome (pure function of x, z, height)

```
t = temperature fbm, w = moisture fbm
if h < SEA_LEVEL - 2                          → OCEAN
else if h <= SEA_LEVEL + 1                    → BEACH
else if h > 88                                → MOUNTAIN (snow on top if h > 96)
else if t > 0.35 && w < 0.0                   → DESERT
else if t < -0.4                              → SNOWY
else if w > 0.15                              → FOREST
else                                          → PLAINS
```

### 7.5 Filling a column (for each local x, z in the chunk)

```
h = height(wx, wz); biome = biome(wx, wz, h)
for y in 0..WORLD_HEIGHT-1:
  if y == 0 → BEDROCK; if y <= 2 and rng() < 0.5 → BEDROCK
  else if y <= h:
     depth = h - y
     surface block per biome:
       PLAINS/FOREST:   depth 0 → GRASS, 1..3 → DIRT, deeper → STONE
       SNOWY:           depth 0 → SNOW_GRASS, 1..3 → DIRT, deeper → STONE
       DESERT:          depth 0..3 → SAND, 4..6 → SANDSTONE, deeper → STONE
       BEACH:           depth 0..3 → SAND, deeper → STONE
       OCEAN:           depth 0..2 → (h < SEA_LEVEL-10 ? GRAVEL : SAND), deeper → STONE
       MOUNTAIN:        STONE everywhere (depth 0 → SNOW_GRASS if h > 96, GRASS if h < 80)
       If the surface would be GRASS but y < SEA_LEVEL (underwater), use DIRT instead.
  else if y <= SEA_LEVEL → WATER
  else → AIR
```

### 7.6 Caves (after filling, before features)

For each `y` in `[3, h - 4]` (never carve the top 4 blocks, so the surface stays intact and spawn is safe),
and **skip columns where `h < SEA_LEVEL + 2`**, so no underwater carving happens near water:

```
a = caveA(wx/48, y/32, wz/48); b = caveB(wx/48, y/32, wz/48)
spaghetti = abs(a) < 0.07 && abs(b) < 0.07
cavern = y < 40 && fbm3(cavern, wx/80, y/80, wz/80) > 0.62
if spaghetti || cavern → AIR (unless the block is BEDROCK)
```

Optimization if generation is slow (> 8 ms per chunk): sample the 3D noise every 4 blocks on each axis and interpolate trilinearly.

### 7.7 Ores (chunk-local, `chunkRng(seed, cx, cz, 0x0e5)`)

| ore | veins per chunk | y range | vein size |
|---|---|---|---|
| coal | 18 | 5–100 | 6–12 |
| iron | 10 | 5–64 | 4–8 |
| gold | 3 | 5–32 | 4–7 |
| crystal | 1 | 5–16 | 2–5 |

Vein: start at a random local position. Repeat `size` times: if the block is STONE, set the ore. Then step by
one random axis ±1, clamped to the chunk (keep veins inside the chunk to stay deterministic).

### 7.8 Trees and plants: cross-chunk features (important)

Trees can overhang chunk borders. To stay deterministic, **when generating chunk (cx, cz), iterate over
candidate tree positions in the 3×3 block of chunks around it**. Write only the blocks that fall inside the current chunk.

```
for ncx in cx-1..cx+1, ncz in cz-1..cz+1:
  for lx in 0..15, lz in 0..15:
    wx = ncx*16+lx; wz = ncz*16+lz
    r = hash2(seed ^ 0x7ree, wx, wz)
    h = height(wx, wz); b = biome(wx, wz, h)
    density = FOREST 0.035 | PLAINS 0.003 | SNOWY 0.01 | MOUNTAIN(h<80) 0.005 | else 0
    if r < density and h > SEA_LEVEL and the surface would be grass/snow_grass:
       trunk = 4 + floor(hash2(seed ^ 0x7a11, wx, wz) * 3)        // 4..6
       place LOG at (wx, h+1 .. h+trunk, wz)
       leaves: for dy in trunk-2 .. trunk+1, radius = (dy >= trunk) ? 1 : 2
               for each dx, dz in [-radius, radius]: skip the four corners when radius==2 and a hash < 0.5
               put LEAVES if the target is AIR
    DESERT: r < 0.006 → CACTUS column of 1..3 at h+1 (only on sand)
```

Use a helper `putIfInChunk(chunk, wx, y, wz, id, onlyIfAir)`.
**Tree placement uses `height()`, not the chunk's blocks.** Caves never carve the top 4 blocks, so the
surface height is always the true surface.

Plants (current chunk only): on GRASS with nothing above, `hash2(seed^0x9a55, wx, wz)` decides: < 0.12 TALL_GRASS
in plains and forest; < 0.006 FLOWER_RED; < 0.012 FLOWER_YELLOW.

Afterwards, fill `chunk.heightMap`.

### 7.9 Spawn point

Spiral outward from (0, 0) in 8-block steps. Take the first column whose biome is not OCEAN or BEACH and whose `height > SEA_LEVEL`.
Spawn at `(x + 0.5, height + 1, z + 0.5)`. Store it in the world meta.

---

## 8. Procedural textures (`render/textures.ts`)

- The atlas is a single 256×256 `<canvas>` of 16×16 tiles: 16 columns × 16 rows, so up to 256 tiles.
- Every tile is painted at startup by a deterministic painter using `mulberry32(tileIndex * 7919)`.
- three.js texture: `new THREE.CanvasTexture(canvas)` with `magFilter = minFilter = THREE.NearestFilter`,
  `generateMipmaps = false`, and `colorSpace` left at its default (see Section 9.4 on color management).
- `tileUV(name)` returns `{u0, v0, u1, v1}`. With column `c` and row `r` (row 0 = top of the canvas), and `flipY = true`, the default:
  `u0 = c/16 + e, u1 = (c+1)/16 - e, v1 = 1 - r/16 - e, v0 = 1 - (r+1)/16 + e`, where `e = 0.0005` (inset against bleeding).

### 8.1 Painter helpers
```ts
type RGB = [number, number, number];
function px(ctx, x, y, c: RGB, a = 1) { ctx.fillStyle = `rgba(${c[0]|0},${c[1]|0},${c[2]|0},${a})`; ctx.fillRect(x, y, 1, 1); }
function noisy(ctx, ox, oy, base: RGB, variance: number, rng) // fill a 16x16 with base * (1 + (rng()-0.5)*variance) per pixel
function shade(c: RGB, f: number): RGB
```

### 8.2 Tile recipes (colors are suggestions; aim for a coherent, slightly muted palette)

| tile | how to paint |
|---|---|
| stone | noisy grey (125,125,125) variance 0.25, plus ~10 darker 2×1 specks |
| cobblestone | grey base; draw 5–7 irregular "stones" as filled blobs of random grey shades, outlined 1 px darker |
| dirt | brown (134,96,67) variance 0.3, a few darker pixels |
| grass_top | green (95,159,53) variance 0.25 |
| grass_side | dirt tile, then the top 3 rows green, with row 3 partly green (random per pixel) for a ragged edge |
| snow | white (240,245,250) variance 0.06 |
| snow_side | dirt with the top 4 rows snow, ragged |
| sand | (219,207,163) variance 0.12 |
| sandstone_side | sand colour, horizontal darker lines at rows 4, 10 and 15 |
| sandstone_top | sand colour, slightly lighter, 1 px darker border |
| gravel | mix of 3 greys/browns in 2×2 clumps |
| log_side | vertical bark: columns alternate between brown shades (102,81,50)/(80,62,38), with noise |
| log_top | concentric rings: colour by `floor(dist(center)) % 2`, with a bark-coloured outer ring |
| planks | (162,130,78); 4 horizontal boards (rows 0–3, 4–7, …) with a dark line at the bottom row of each and a staggered vertical seam per board |
| leaves | green (60,140,40) noisy; ~25% of pixels **fully transparent** (alpha 0), used with alphaTest |
| glass | fully transparent interior; 1 px light-blue-white border (alpha 1); 2 diagonal highlight pixels |
| water | blue (50,90,200) variance 0.1. The material supplies the opacity, so paint it opaque |
| bedrock | very dark greys, high variance |
| *_ore | stone tile + 5–7 small blobs (2–3 px) of the ore colour: coal (30,30,30), iron (216,175,147), gold (250,215,60), crystal (90,230,220) |
| table_top | planks with a darker 1 px grid splitting the top into 4 squares |
| table_side | planks with a small saw/tool silhouette in dark brown |
| furnace_side/top | cobblestone, lighter |
| furnace_front | furnace_side with a dark 8×5 opening in the lower middle |
| torch | transparent tile; a 2 px wide stick (brown) in columns 7–8 from rows 6–15, and a 2×3 yellow/orange flame at rows 3–5 |
| cactus_side | green (80,140,60) with darker vertical stripes and a few light "spine" pixels |
| cactus_top | lighter green with a darker 1 px border |
| tall_grass | transparent; 6–8 vertical green blades of random height 6–14 px |
| flower_red / flower_yellow | transparent; green stem in columns 7–8, rows 8–15; 4×4 coloured blossom with a darker centre |
| bricks | red-brown (150,75,60); mortar lines (light grey) every 4 rows, staggered vertical joints |
| stone_bricks | stone colour; 2 rows of bricks with darker grooves |
| wool | off-white (230,230,225) with a soft knitted pattern (alternating slightly darker diagonal pixels) |
| iron_block | light grey (220,220,220), lighter top-left bevel, darker bottom-right bevel |
| lamp | warm yellow (240,200,110) with a darker frame and a lighter centre |
| crack_0..crack_7 | (optional) transparent; increasing numbers of dark random-walk crack lines (stage n has n+1 lines) |

### 8.3 Item icons (non-block)

Paint these as 16×16 pixel masks in the same atlas (they are never put on blocks). Each mask is 16 strings of
16 chars: `.` = transparent, `H` = head colour (tool tier), `S` = stick colour (brown (120,85,50)), `D` = darker head colour.
Tier head colours: wood (160,125,75), stone (130,130,130), iron (220,220,220), crystal (90,230,220).

```ts
const PICKAXE = [
  "................",
  ".....HHHHHH.....",
  "...HHHHHHHHHH...",
  "..HHH..SS..HHH..",
  "..HH...SS...HH..",
  ".......SS.......",
  ".......SS.......",
  ".......SS.......",
  ".......SS.......",
  ".......SS.......",
  ".......SS.......",
  ".......SS.......",
  ".......SS.......",
  ".......SS.......",
  "................",
  "................",
];
const AXE = [
  "................",
  "...HHHHSS.......",
  "..HHHHHSS.......",
  "..HHHHHSS.......",
  "..HHHHHSS.......",
  "...HHHHSS.......",
  ".......SS.......",
  ".......SS.......",
  ".......SS.......",
  ".......SS.......",
  ".......SS.......",
  ".......SS.......",
  ".......SS.......",
  ".......SS.......",
  "................",
  "................",
];
const SHOVEL = [
  "................",
  "......HHHH......",
  ".....HHHHHH.....",
  ".....HHHHHH.....",
  ".....HHHHHH.....",
  "......HHHH......",
  ".......SS.......",
  ".......SS.......",
  ".......SS.......",
  ".......SS.......",
  ".......SS.......",
  ".......SS.......",
  ".......SS.......",
  "......SSSS......",
  "................",
  "................",
];
const SWORD = [
  "................",
  ".......HH.......",
  "......HDDH......",
  "......HDDH......",
  "......HDDH......",
  "......HDDH......",
  "......HDDH......",
  "......HDDH......",
  "......HDDH......",
  "......HDDH......",
  "....SSSSSSSS....",
  ".......SS.......",
  ".......SS.......",
  ".......SS.......",
  "......SSSS......",
  "................",
];
```

Other icons: stick (a diagonal brown line), coal (a black lumpy blob), iron_ingot and gold_ingot (a trapezoid bar with a lighter top edge),
crystal (a cyan diamond shape with a white highlight), apple (a red circle, brown stem, green leaf), raw_meat (pink-red blob
with white marbling), cooked_meat (brown blob with darker marbling). Write each as a mask or a few `fillRect` calls.

### 8.4 Icons for the UI (`ui/icons.ts`)

Produce a 32×32 data-URL per item once at startup, and cache them:
- **Cube-shaped blocks:** draw an isometric cube from the atlas. Set `ctx.imageSmoothingEnabled = false`. For each face use
  `ctx.setTransform(...)` and `ctx.drawImage(atlas, sx, sy, 16, 16, 0, 0, 16, 16)`:
  - top: `setTransform(1, 0.5, -1, 0.5, 16, 0)` (top texture)
  - left: `setTransform(1, 0.5, 0, 1, 0, 8)` (side texture), then `fillRect(0,0,16,16)` with `rgba(0,0,0,0.2)`
  - right: `setTransform(1, -0.5, 0, 1, 16, 16)` (side/front texture), then darken with `rgba(0,0,0,0.4)`
- **Cross blocks and items:** draw the tile scaled ×2 (16→32) with smoothing off.

---

## 9. Chunk meshing and rendering

### 9.1 Face table (CCW winding when seen from outside; UV corners (0,0), (1,0), (1,1), (0,1))

```ts
export const FACES = [
  { dir: [ 1, 0, 0], corners: [[1,0,1],[1,0,0],[1,1,0],[1,1,1]], shade: 0.80, tex: 'side'   }, // +X east
  { dir: [-1, 0, 0], corners: [[0,0,0],[0,0,1],[0,1,1],[0,1,0]], shade: 0.80, tex: 'side'   }, // -X west
  { dir: [ 0, 1, 0], corners: [[0,1,1],[1,1,1],[1,1,0],[0,1,0]], shade: 1.00, tex: 'top'    }, // +Y up
  { dir: [ 0,-1, 0], corners: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]], shade: 0.50, tex: 'bottom' }, // -Y down
  { dir: [ 0, 0, 1], corners: [[0,0,1],[1,0,1],[1,1,1],[0,1,1]], shade: 0.90, tex: 'side'   }, // +Z south
  { dir: [ 0, 0,-1], corners: [[1,0,0],[0,0,0],[0,1,0],[1,1,0]], shade: 0.90, tex: 'side'   }, // -Z north
] as const;
```

Corner UVs `[u0,v0], [u1,v0], [u1,v1], [u0,v1]` put the texture upright on the side faces.
Furnace `front` texture: the facing (a face index 0, 1, 4 or 5) is stored in the furnace's block entity (`FurnaceState.facing`).
When meshing a furnace, use `tex.front` for that face and `tex.side` for the other side faces. Without a block entity, default to −Z.

### 9.2 Face culling rules

For a block `b` at `(x, y, z)` with render type not `none` / `cross`, for each face with neighbour `n` at `p + dir`:
- `opaque` / `cutout` block: emit the face if `!OPAQUE[n]`, **except** when `b` is glass and `n` is glass.
  Leaves next to leaves: emit (it looks fuller).
- `translucent` (water): emit only if `n` is not water and `!OPAQUE[n]`. If the block above is not water, emit
  the top face at height `y + 0.875` (a slightly lowered surface), and lower the top edge of the side faces to match.
- `cross` (plants, torch): emit two diagonal quads through the block: `(0,0,0)-(1,0,1)-(1,1,1)-(0,1,1)` and
  `(1,0,0)-(0,0,1)-(0,1,1)-(1,1,0)`. **Emit each quad twice, once per winding**, so both sides render with back-face culling on.
  Shade 1.0, no AO. Use the light of the block's own cell.
- Neighbour lookups at chunk edges go to the neighbour chunk. Read through a fast `getBlockForMesh(lx, y, lz)` that
  checks bounds and picks the right neighbour from the 4 edge neighbours, plus 4 diagonal neighbours for AO.
  Pass these in as an array of 9 chunks (3×3) to avoid map lookups per voxel.
  `y < 0` → opaque, `y > 127` → air.

### 9.3 Vertex data

Each geometry gets these attributes:
- `position` (Float32, 3): chunk-local coordinates. The mesh's `position.set(cx*16, 0, cz*16)`.
- `uv` (Float32, 2): atlas UVs.
- `aSky` (Float32, 1): sky light 0..1 (= level/15).
- `aBlock` (Float32, 1): block light 0..1.
- `aShade` (Float32, 1): `faceShade * AO_CURVE[ao]`.
- `index` (Uint32 or Uint16 when the vertex count < 65536).

Light for a face is the light value of the neighbour cell in front of the face (`p + dir`). Smooth lighting is optional (stretch).

**Ambient occlusion (per vertex):** the neighbour layer is `base = p + dir`. The two tangent axes `a` and `b` are the
axes where `dir` is 0. For corner `c` (offsets 0/1): `sa = c[a] ? +1 : -1`, `sb = c[b] ? +1 : -1`.
```
side1  = OPAQUE[block at base + sa on axis a]
side2  = OPAQUE[block at base + sb on axis b]
corner = OPAQUE[block at base + sa on a + sb on b]
ao = (side1 && side2) ? 0 : 3 - (side1 + side2 + corner)    // 0..3
AO_CURVE = [0.45, 0.65, 0.82, 1.0]
```
Triangle split (fixes anisotropy): if `ao[0] + ao[2] > ao[1] + ao[3]`, use indices `[1,2,3, 1,3,0]`, otherwise `[0,1,2, 0,2,3]` (offset by the quad's base vertex). Both are CCW.

Build into growable JS arrays, then wrap them in typed arrays. Two geometries per chunk: **opaque+cutout** and **translucent**.
Skip creating a mesh when there are 0 faces. On remesh, dispose the old geometry before replacing it.

### 9.4 Chunk material (custom shader). Color management must be off.

At startup, before anything else:
```ts
THREE.ColorManagement.enabled = false;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // no conversions anywhere: canvas colours appear exactly as painted
```

```ts
export function createChunkMaterial(atlas: THREE.Texture, translucent: boolean) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlas },
      uDaylight: { value: 1.0 },          // 0.15 (night) .. 1.0 (noon)
      uFogColor: { value: new THREE.Vector3(0.6, 0.8, 1.0) },
      uFogNear: { value: 60 }, uFogFar: { value: 90 },
      uAlphaTest: { value: translucent ? 0.0 : 0.5 },
      uOpacity: { value: translucent ? 0.72 : 1.0 },
    },
    vertexShader: /* glsl */`
      attribute float aSky; attribute float aBlock; attribute float aShade;
      uniform float uDaylight;
      varying vec2 vUv; varying float vLight; varying float vFogDepth; varying float vBlockL;
      float curve(float l) { return pow(0.8, (1.0 - l) * 15.0); }
      void main() {
        vUv = uv;
        float sky = curve(aSky) * uDaylight;
        float blk = curve(aBlock) * step(0.01, aBlock);
        vBlockL = blk;
        vLight = max(max(sky, blk), 0.04) * aShade;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vFogDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uAtlas; uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;
      uniform float uAlphaTest; uniform float uOpacity;
      varying vec2 vUv; varying float vLight; varying float vFogDepth; varying float vBlockL;
      void main() {
        vec4 tex = texture2D(uAtlas, vUv);
        if (tex.a < uAlphaTest) discard;
        vec3 warm = mix(vec3(1.0), vec3(1.0, 0.85, 0.65), clamp(vBlockL - vLight * 0.5, 0.0, 1.0) * 0.5);
        vec3 col = tex.rgb * vLight * warm;
        float f = smoothstep(uFogNear, uFogFar, vFogDepth);
        gl_FragColor = vec4(mix(col, uFogColor, f), tex.a * uOpacity);
      }`,
    transparent: translucent,
    depthWrite: !translucent,
    side: THREE.FrontSide,
  });
}
```
Use **one shared opaque material and one shared translucent material** for all chunks. Update the uniforms once per frame.
Fog: `uFogNear = R*16*0.55`, `uFogFar = R*16*0.95`. Set `scene.background` to the same sky colour as `uFogColor`.
The values match because colour management is off.

Before M5 (lighting), fill `aSky = 1` and `aBlock = 0`.

### 9.5 Other render pieces
- **Camera:** `PerspectiveCamera(fov=75, aspect, 0.05, 1000)`, `rotation.order = 'YXZ'`, `rotation.y = yaw`, `rotation.x = pitch`.
  `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`. Handle window resize.
- **Selection box:** `LineSegments(EdgesGeometry(BoxGeometry(1.002,1.002,1.002)))`, black, opacity 0.6, placed at the
  targeted block's centre. Hide it when nothing is targeted.
- **Break progress:** a slightly larger (1.004) box mesh with `MeshBasicMaterial({color: 0x000000, transparent: true,
  opacity: progress * 0.55, depthWrite: false})`. If you made the crack tiles, use those instead.
- **Entity lighting:** entities use `MeshBasicMaterial`. Each frame, set `material.color.setScalar(brightness)`, where
  brightness is computed from the light at the entity's position using the same curve as the shader.

---

## 10. Lighting (`world/lighting.ts`)

Light is stored per voxel: sky light in the high nibble and block light in the low nibble, each 0..15.
"Transparent for light" means `!OPAQUE[id]`. Moving into a cell costs `1 + lightFilter(id)`.

### 10.1 Day and night
Sky light values do **not** change with the time of day. Only the `uDaylight` uniform changes. This means time passing never needs a remesh.

### 10.2 Column pass (done at generation, and when relighting)
For each column, walk from y = 127 down. `sky = 15` while the cell is air (and every cell above was air).
At the first non-air cell: if that cell is transparent (leaves, water, glass, plants), it gets `15 - 1 - lightFilter`;
the column pass stops there either way, and cells below get 0. The BFS spreads light beyond this.
Block light at this point = `lightEmission(id)` for every cell.

### 10.3 Flood fill (BFS)
```
floodLight(targets: Chunk[], world):
  // targets: a rectangle of chunks we are allowed to WRITE (1 chunk on first light, 3x3 on edits)
  // reads may extend one chunk further (read-only seeds)
  queue = [] (preallocated Int32Array ring buffer of packed coords, 1<<20 entries)
  seed:
    every cell in targets with sky > 1 or block > 1 that has at least one transparent 6-neighbour
      whose light would increase  → push
    every cell in read-only neighbour chunks that touches a target chunk's border and has light > 1 → push
  while queue not empty:
    pop cell c (world coords), with levels S = sky(c), B = block(c)
    for each of 6 neighbours n inside a TARGET chunk, with 0 <= y < 128 and transparent:
      cost = 1 + lightFilter(n)
      ns = (dir is down && S == 15 && lightFilter(n) == 0) ? 15 : S - cost   // sky light goes straight down without loss
      nb = B - cost
      if ns > sky(n) or nb > block(n): set the max values, push n
```
- **First light (Section 6.4 step 2):** `floodLight([chunk])`. Neighbours are read-only seeds.
- **On a block edit:** `relightRegion(cx, cz)`:
  1. Let T be the 3×3 chunks around the edited chunk (all must be loaded; skip any that are not).
  2. Snapshot `light` of each chunk in T. Redo the column pass for each chunk in T.
  3. `floodLight(T)`, with the ring of chunks around T as read-only seeds.
  4. For each chunk in T whose light array changed, set `dirtyMesh = true`. Remesh the edited chunk this frame;
     remesh the others within the normal budget, but before any new chunks.
  This is simple and correct. Expect it to cost 10–40 ms per edit. If it is slower than 50 ms, reduce T to the
  edited chunk plus the 4 edge neighbours for edits more than 15 blocks from a corner.
- Light changes do not change the opaque block layout, so remeshing is enough. No other state needs updating.

---

## 11. Physics (`player/physics.ts`)

A body is an axis-aligned box: feet at `pos` (centre x/z), `halfW`, `height`, with `vel`, `onGround`, `inWater`, `hitWall`.

```ts
const EPS = 1e-6;
export interface Body { pos: [number,number,number]; vel: [number,number,number];
  halfW: number; height: number; onGround: boolean; hitWall: boolean; }

function range(min: number, max: number): [number, number] {
  return [Math.floor(min + EPS), Math.floor(max - EPS)];
}

// Move along one axis; check only the LEADING face layer of blocks. Returns true on collision.
function sweepAxis(b: Body, axis: 0|1|2, delta: number, solid: (x:number,y:number,z:number)=>boolean): boolean {
  if (delta === 0) return false;
  b.pos[axis] += delta;
  let [x0, x1] = range(b.pos[0] - b.halfW, b.pos[0] + b.halfW);
  let [y0, y1] = range(b.pos[1], b.pos[1] + b.height);
  let [z0, z1] = range(b.pos[2] - b.halfW, b.pos[2] + b.halfW);
  if (axis === 0) { if (delta > 0) x0 = x1; else x1 = x0; }
  if (axis === 1) { if (delta > 0) y0 = y1; else y1 = y0; }
  if (axis === 2) { if (delta > 0) z0 = z1; else z1 = z0; }
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
    if (!solid(x, y, z)) continue;
    if (axis === 0) b.pos[0] = delta > 0 ? x - b.halfW : x + 1 + b.halfW;
    if (axis === 1) b.pos[1] = delta > 0 ? y - b.height : y + 1;
    if (axis === 2) b.pos[2] = delta > 0 ? z - b.halfW : z + 1 + b.halfW;
    return true;
  }
  return false;
}

export function moveBody(b: Body, dt: number, solid: (x:number,y:number,z:number)=>boolean) {
  const maxD = Math.max(Math.abs(b.vel[0]), Math.abs(b.vel[1]), Math.abs(b.vel[2])) * dt;
  const steps = Math.max(1, Math.ceil(maxD / 0.4));       // never move more than 0.4 blocks per sub-step
  const sdt = dt / steps;
  b.onGround = false; b.hitWall = false;
  for (let i = 0; i < steps; i++) {
    if (sweepAxis(b, 1, b.vel[1] * sdt, solid)) { if (b.vel[1] < 0) b.onGround = true; b.vel[1] = 0; }
    if (sweepAxis(b, 0, b.vel[0] * sdt, solid)) { b.vel[0] = 0; b.hitWall = true; }
    if (sweepAxis(b, 2, b.vel[2] * sdt, solid)) { b.vel[2] = 0; b.hitWall = true; }
  }
}
```

### 11.1 Player movement (each fixed 60 Hz step, `dt = 1/60`)
```
wish = (forward * (W - S) + right * (D - A)), normalized (zero if none)
  forward = (-sin(yaw), 0, -cos(yaw)), right = (cos(yaw), 0, -sin(yaw))
speed = flying ? (sprint ? FLY_SPRINT : FLY) : inWater ? SWIM : sneaking ? SNEAK : sprinting ? SPRINT : WALK
target = wish * speed
accel = flying ? 10 : onGround ? 14 : inWater ? 6 : 2.5
vel.x += (target.x - vel.x) * min(1, accel * dt); same for z
if flying:      vel.y += ((space ? 1 : 0) - (shift ? 1 : 0)) * speed - vel.y) * min(1, 10*dt); no gravity
else if inWater: vel.y -= 10 * dt; vel.y *= 0.9 (per step); if space: vel.y = min(vel.y + 28*dt, 3.2)
else:            vel.y -= GRAVITY * dt; vel.y = max(vel.y, -TERMINAL_VELOCITY)
                 if onGround && space && jumpCooldown <= 0: vel.y = JUMP_VELOCITY; jumpCooldown = 0.25s
moveBody(player, dt, world.isSolidAt)
```
- `inWater`: the block at `floor(pos)` (feet) or `floor(pos + 0.9)` is water. `headInWater`: the block at eye height is water.
- When exiting water at a wall while holding space, give `vel.y = 6` once, so the player can climb out onto a 1-block ledge.
- **Sneak edge guard:** while sneaking on the ground, after computing the x/z delta, cancel the horizontal move on any
  axis where the new position would have no solid block under any corner of the AABB (sample 4 corners at y − 0.05).
- **Sprint:** double-tap W within 300 ms, or press **R** to toggle sprint. Sprint ends when W is released,
  when hunger ≤ 6 (Survival), or on hitting a wall. **Do not bind Ctrl**: Ctrl+W closes the browser tab and cannot be intercepted.
- **Fly (Creative only):** double-tap Space within 300 ms to toggle. Landing on the ground does not cancel flight; double-tap again.
- **Camera:** eye at `pos.y + (sneaking ? 1.32 : 1.62)`. Optional view bobbing by walk distance: ±0.04 y.
  FOV +10% while sprinting, smoothly lerped.
- **Fall damage** (Survival): track `fallStartY` = highest y since last on ground (reset in water and while flying).
  On landing: `damage = max(0, floor(fallStartY - pos.y - 3))`.

---

## 12. Raycasting (`player/raycast.ts`)

```ts
export interface RayHit { x: number; y: number; z: number; nx: number; ny: number; nz: number; dist: number; }
export function raycastVoxels(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number,
                              maxDist: number, hit: (x:number,y:number,z:number)=>boolean): RayHit | null {
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
  const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
  const tdx = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tdy = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  const tdz = dz !== 0 ? Math.abs(1 / dz) : Infinity;
  let tmx = dx > 0 ? (x + 1 - ox) * tdx : dx < 0 ? (ox - x) * tdx : Infinity;
  let tmy = dy > 0 ? (y + 1 - oy) * tdy : dy < 0 ? (oy - y) * tdy : Infinity;
  let tmz = dz > 0 ? (z + 1 - oz) * tdz : dz < 0 ? (oz - z) * tdz : Infinity;
  let nx = 0, ny = 0, nz = 0, t = 0;
  while (t <= maxDist) {
    if (hit(x, y, z)) return { x, y, z, nx, ny, nz, dist: t };
    if (tmx < tmy && tmx < tmz) { x += sx; t = tmx; tmx += tdx; nx = -sx; ny = 0; nz = 0; }
    else if (tmy < tmz)          { y += sy; t = tmy; tmy += tdy; nx = 0; ny = -sy; nz = 0; }
    else                         { z += sz; t = tmz; tmz += tdz; nx = 0; ny = 0; nz = -sz; }
  }
  return null;
}
```
The direction must be normalized. The camera direction is `(-sin(yaw)cos(pitch), sin(pitch), -cos(yaw)cos(pitch))`.
Use `isTargetable` as the predicate. Also write `rayAABB(origin, dir, min, max): number | null` (slab method) for entities.
When attacking, the nearest of (mob hit, block hit) wins.

---

## 13. Interaction and gameplay rules

### 13.1 Mouse and keys (while pointer-locked)

| input | action |
|---|---|
| Mouse move | look (sensitivity from settings; pitch clamped to ±89°) |
| W A S D | move |
| Space | jump / swim up / fly up; double-tap = toggle fly (Creative) |
| Shift | sneak / fly down |
| R or double-tap W | sprint |
| Left mouse (hold) | attack a mob, or break the targeted block |
| Right mouse | use (open crafting table or furnace, eat food), else place block; holding it repeats every 0.25 s |
| Middle mouse | pick block (Creative: put it in the hotbar; Survival: select it if it is in the hotbar) |
| Wheel / 1–9 | select hotbar slot |
| E | open/close inventory |
| Q | drop 1 of the held item (Shift+Q drops the stack) |
| F3 | toggle debug overlay |
| F1 | toggle HUD |
| Esc | release pointer, open pause menu |

### 13.2 Breaking blocks (`gameplay/mining.ts`, pure)
```ts
export function breakTime(block: BlockDef, tool?: {type: ToolType; tier: number}): number {
  if (block.hardness < 0) return Infinity;
  if (block.hardness === 0) return 0;
  const toolMatches = !!tool && tool.type === block.tool;
  const tier = toolMatches ? tool!.tier : 0;
  const canHarvest = block.minTier === 0 || (toolMatches && tier >= block.minTier);
  const speed = toolMatches ? TIER_SPEED[tier] : 1;
  return block.hardness * (canHarvest ? 1.5 : 5) / speed;
}
export function canHarvest(block, tool) { ... same rule ... }
```
- **Survival:** hold left mouse; progress `+= dt / breakTime`. Changing the target resets progress. At 1: break the block,
  spawn its drops as item entities (only if `canHarvest`), and reduce tool durability by 1 (the tool breaks at 0).
  Leaves broken by hand still drop their apple chance.
- **Creative:** a block breaks instantly on click; holding the button repeats every 0.2 s. No drops. Bedrock is breakable in Creative.
- Breaking a block under a `needsSupport` block also breaks the supported block (with drops).
- Drop chances use `Math.random` (they don't need to be deterministic).

### 13.3 Placing
- Target position = `hit + normal`. If the hit block itself is `replaceable` (tall grass), place into the hit block instead.
- Reject the placement if: the target is outside `0..127`; the target is occupied by a non-replaceable block; the block is solid and its
  cube intersects the player's AABB or any mob's AABB; or the block `needsSupport` and the block below the target is not solid.
- Survival: decrement the stack. Creative: infinite.
- Furnace: the front faces the player (pick the horizontal face closest to the reverse of the look direction).
- Right-clicking a crafting table or furnace opens its UI instead of placing (Shift+right-click still places).

### 13.4 Inventory (`gameplay/Inventory.ts`, pure logic)
- 36 slots: indices 0–8 are the hotbar, 9–35 the main inventory. Plus `cursor` (the stack held by the mouse in the UI).
- `add(id, count): number` first merges into existing stacks of the same id (hotbar first, then main), then fills empty slots.
  It returns the leftover count. Tools never stack and carry their `durability`.
- `removeFromSlot(i, n)`, `count(id)`, `serialize()`, `deserialize()`.

### 13.5 Inventory UI interactions (`ui/InventoryScreen.ts`)
- Left-click a slot: if the cursor is empty, pick up the stack. If the ids are the same, merge as much as fits. Otherwise swap.
- Right-click a slot: if the cursor is empty, pick up half (rounded up). Otherwise place 1 if the slot is empty or has the same id.
- Shift+left-click: quick-move between the hotbar and the main inventory (or out of a crafting or furnace slot into the inventory).
- The crafting output slot: clicking takes the result (when the cursor is empty or holds the same id with room) and consumes 1 of each grid ingredient.
  Shift+click crafts repeatedly until it can't.
- Closing the screen returns the crafting-grid items and the cursor stack to the inventory. Drop any overflow at the player's feet.
- Hovering a slot shows a tooltip with the display name (and durability for tools).
- The **Creative** inventory screen shows a scrollable palette of every block and item. Clicking gives a full stack to the cursor.
  The player's hotbar is still shown below it.

Layout: a centred panel (about 360 px wide). Slots are 36×36 px boxes showing the icon `<img>` and the count in the bottom-right
corner with a text shadow. The cursor stack is an absolutely positioned element that follows the mouse.

### 13.6 Crafting (`gameplay/crafting.ts`, pure)
```ts
export type Shaped = { type: 'shaped'; pattern: string[]; key: Record<string, number>; result: { id: number; count: number } };
export type Shapeless = { type: 'shapeless'; ingredients: number[]; result: { id: number; count: number } };

// grid: item ids (0 = empty), row-major, width w (2 or 3)
export function matchRecipe(grid: number[], w: number, recipes: (Shaped | Shapeless)[]) {
  // 1. bounding box of non-empty cells (minR, maxR, minC, maxC); if none → null
  // 2. shaped: pattern height == bbox h && pattern width == bbox w; compare each cell:
  //    pattern char ' ' must be empty, otherwise grid id must equal key[char].
  //    Try the pattern as-is and horizontally mirrored (reverse each row string).
  // 3. shapeless: sorted non-empty ids equal sorted ingredients.
  // A shaped recipe larger than the grid (3x3 in a 2x2 grid) can never match.
}
```

**Recipes** (`P` planks, `S` stick, `C` cobblestone, `I` iron ingot, `K` crystal, `L` log, `X` the tier material):

| result | shape |
|---|---|
| 4 planks | shapeless: 1 log |
| 4 sticks | `P` / `P` (vertical) |
| crafting table | `PP` / `PP` |
| 4 torches | `c` / `S` where `c` = coal (coal over stick) |
| furnace | `CCC` / `C C` / `CCC` |
| pickaxe (tier X) | `XXX` / ` S ` / ` S ` |
| axe | `XX` / `XS` / ` S` |
| shovel | `X` / `S` / `S` |
| sword | `X` / `X` / `S` |
| 4 stone bricks | `##` / `##` where `#` = stone |
| 4 bricks | shapeless: 2 stone + 2 sand (an invented recipe; that's fine) |
| iron block | `III` / `III` / `III` |
| 9 iron ingots | shapeless: iron block |
| lamp | ` T ` / `TGT` / ` T ` where `T` = torch, `G` = glass |

X = planks (wood tools), cobblestone (stone tools), iron ingot (iron tools), crystal (crystal tools).

### 13.7 Furnace (`gameplay/smelting.ts`)
- A block entity at the furnace position: `{ input, fuel, output: Slot; burnLeft: number; burnTotal: number; cook: number; facing: number }`.
- Smelting recipes: sand → glass, iron_ore → iron_ingot, gold_ore → gold_ingot, raw_meat → cooked_meat, cobblestone → stone, log → coal.
- Each game tick (20 Hz), for furnaces in loaded chunks: if `burnLeft <= 0` and the input is smeltable and the output has room, consume 1 fuel
  (`burnLeft = burnTotal = fuel seconds`). While `burnLeft > 0`: `burnLeft -= 0.05`. If smelting, `cook += 0.05`. At `cook >= 5 s`,
  move 1 result to the output and reset `cook`. If the input is empty, reset `cook` to 0.
- The UI shows input (top), fuel (bottom), output (right), a flame progress bar (`burnLeft/burnTotal`) and an arrow progress bar (`cook/5`).
- Breaking a furnace drops its contents and the furnace block.
- Block entities are saved with the chunk.

### 13.8 Survival (`gameplay/survival.ts`)
- **Health** 20, **hunger** 20. Game mode `'survival' | 'creative'`. Creative: no damage, no hunger, the HUD hides hearts and hunger.
- Hunger drains 1 point every 40 s (every 20 s while sprinting).
- If hunger ≥ 18 and health < 20: +1 health every 4 s. If hunger == 0: −1 health every 4 s (down to 1 health; starvation doesn't kill).
- **Eating:** right-click with food when hunger < 20. Restores `food` points and has a 1 s cooldown.
- **Drowning:** while the head is in water, air drops by 1 per second from 10; at 0, take 2 damage per second. Air refills at 5/s when the head is out of water.
  Show bubbles in the HUD only while air < 10.
- **Damage:** 0.5 s invulnerability after a hit. A red screen flash (a CSS overlay with opacity fading over 0.3 s). Knockback from mobs.
- Cactus contact (AABB expanded by 0.05 intersects a cactus): 1 damage.
- Falling below y = −20 (only possible in Creative flight past bedrock): 4 damage per second (Survival only).
- **Death:** show the death screen ("You died", "Respawn"). Drop the whole inventory as item entities at the death location.
  Respawn at the spawn point with full health and hunger.

### 13.9 Dropped items (`entities/ItemEntity.ts`)
- A spinning 0.25-size cube (block items use a `BoxGeometry` with per-face atlas UVs) or a flat 0.4 plane sprite showing the icon (other items).
  It bobs ±0.05 and rotates 1 rad/s.
- Physics: a body with `halfW=0.125, height=0.25`, gravity, and ground friction (`vel.xz *= 0.6` per step on the ground).
- Pickup: after 0.5 s, if the item is within 1.5 blocks of the player's centre and the inventory accepts it, add it and remove the entity
  (keep the remainder if the inventory is partly full). Merge nearby identical items (within 0.5 blocks) every 1 s.
- Despawn after 300 s. **Item entities are not saved** (acceptable simplification).

---

## 14. Mobs (`entities/Mob.ts`, `mobModels.ts`, `EntityManager.ts`)

Both mobs are original designs built from boxes with flat colours (`MeshBasicMaterial`, no textures needed).
They share `Body` physics with their own sizes, and they jump when `hitWall && onGround`.

### 14.1 Grazer (passive)
- A boxy quadruped: body 0.9w × 0.8h × 1.3l, head 0.6 cube at the front, 4 legs 0.25 × 0.5. It has a cream-coloured woolly body, a dark-grey head and legs,
  and two small amber eyes.
- Health 8. Walks at 1.4 m/s. AI: idle 2–5 s, then wander in a random direction for 2–5 s. When hurt, it flees from the player at 3 m/s for 4 s.
  It avoids walking into water or off drops greater than 3 blocks (check the column ahead).
- Drops: 1–2 raw_meat, 0–1 wool.
- Spawning: in daylight, on GRASS within 24–48 blocks of the player, with sky light ≥ 10 at the spawn cell. Cap 8 alive.
  Try one spawn attempt every 2 s.

### 14.2 Lurker (hostile)
- A humanoid: legs 2 × (0.25 × 0.75), torso 0.5 × 0.75 × 0.3, arms 2 × (0.25 × 0.7) held forward, head 0.5 cube.
  It is dark mossy-green and bark-brown, with glowing pale-yellow eyes. Make the eye material always bright (ignore lighting).
- Health 20. Wanders slowly (1 m/s). When the player is within 16 blocks (and Survival), it chases at 2.8 m/s by steering straight toward the player
  and jumping over 1-block steps. There is no pathfinding.
- Attack: within 1.4 blocks horizontally and 1.5 vertically, 3 damage with a 1 s cooldown. It knocks the player back (horizontal 5, vertical 4).
- Burns in daylight: if `uDaylight > 0.6` and sky light at its head is ≥ 14, it takes 1 damage per second (add a flickering orange tint).
- Drops: 0–2 coal.
- Spawning: one attempt per second. Pick a random column 24–48 blocks away and use its surface (or a random air cell with a solid floor within ±16 y
  of the player in caves). The cell must be air with 2 air cells above, have **block light ≤ 4**, and be **either** sky light ≤ 4 **or** night (`uDaylight < 0.35`).
  Cap 8 alive. Never spawn within 24 blocks of the player.

### 14.3 Common
- Despawn hostile mobs more than 64 blocks away. Despawn passives more than 96 blocks away. Never persist mobs.
- Hurt: red tint flash for 0.3 s, knockback away from the attacker (horizontal 6, vertical 4), 0.5 s invulnerability.
- Death: a quick fall-over (rotate to 90° over 0.3 s), then remove and spawn drops.
- Animation: legs and arms swing `sin(walkPhase) * 0.6 rad` when moving. The head turns toward the movement direction (or toward the player when chasing).
- Mobs only update when their chunk is loaded; if they enter an unloaded chunk, remove them.
- Player attack: left-click within REACH (3.5 for entities) with a 0.4 s attack cooldown. Damage per Section 5.3; reduce weapon durability by 1.

---

## 15. Sky, time and atmosphere (`render/Sky.ts`)
- `timeOfDay` in [0, 1): 0 = sunrise, 0.25 = noon, 0.5 = sunset, 0.75 = midnight. It advances by `dt / DAY_LENGTH_SECONDS`. New worlds start at 0.05.
- `sunHeight = sin(timeOfDay * 2π)`; `daylight = clamp(0.15 + 0.85 * smoothstep(-0.15, 0.25, sunHeight), 0.15, 1)`.
- Sky colour: lerp night `#0b1026` → day `#87b8ff` by `smoothstep(-0.2, 0.3, sunHeight)`. Near the horizon (|sunHeight| < 0.2), blend toward
  sunset orange `#f0905a`, weighted by `1 - |sunHeight|/0.2` at 40%.
- Sun: a 40×40 yellow-white square (`MeshBasicMaterial`, `fog: false`, `depthWrite: false`) placed 300 units from the camera along
  `(cos(t·2π), sin(t·2π), 0.2)`, facing the camera. The moon is a pale-grey square on the opposite side. Both follow the camera position.
- Stars (optional): `Points` with 400 random points on a sphere, opacity `1 - daylight`.
- Under water: when the camera's block is water, set the fog colour to `#1a3a7a`, `uFogNear = 2`, `uFogFar = 24`, and show a translucent blue CSS overlay.
- Clouds (stretch): a flat layer at y = 110 of 12×12 white boxes from noise, drifting slowly along +X.

---

## 16. UI, menus, saving and audio

### 16.1 Screens (`ui/Menus.ts`; plain DOM, styled in `styles.css`)
Use a blocky style: dark translucent panels, chunky buttons with a light top and dark bottom border, and the
font `"Courier New", monospace` or `system-ui`. Do not use any external font.
- **Title:** large "BLOCKHAVEN" text with a subtle CSS text-shadow, plus buttons Singleplayer and Settings. Optional: a slowly
  rotating world as a background. A plain gradient is fine.
- **World list:** the saved worlds (name, mode, last played), with Play, Delete (confirm first) and Create New World.
- **Create world:** name (default "New World"), seed (optional text), mode (Survival/Creative toggle), and a Create button.
- **Loading:** "Generating world… N%".
- **Pause (Esc):** Resume, Settings, Save & Quit to Title. Open it on `pointerlockchange` when the lock is lost **and** no other UI screen
  opened deliberately (keep an `expectingUnlock` flag set when opening the inventory).
- **Settings:** render distance slider (2–12), FOV slider (50–110), mouse sensitivity slider, invert Y, show FPS.
  Persist to `localStorage['blockhaven.settings']`. Changing the render distance takes effect immediately (streaming handles it).
- **Death screen:** described in Section 13.8.
- **HUD (`ui/Hud.ts`):** a crosshair (CSS plus sign, `mix-blend-mode: difference`); a hotbar of 9 slots at the bottom centre with the selected slot highlighted;
  10 hearts and 10 hunger icons above the hotbar (Survival); air bubbles; and a held-item name toast for 1.5 s on slot change.
  Draw hearts and hunger icons as small inline SVGs or CSS shapes (full / half / empty).
- Update the HUD DOM only when values change (cache the last values). Never rebuild the DOM every frame.

### 16.2 Debug overlay (F3)
FPS (1 s average), XYZ (2 decimals), block coordinates, chunk, facing (N/E/S/W plus yaw/pitch), biome, light (sky/block) at the feet,
the targeted block (name and coordinates), loaded / meshed chunk counts, generation queue length, draw calls (`renderer.info.render.calls`),
triangles, entity count, time of day, and seed.

### 16.3 Input handling notes (`engine/Input.ts`)
- Use `KeyboardEvent.code` (layout-independent, e.g. `KeyW`). Ignore auto-repeat keydown events (`e.repeat`) for toggles.
- Call `preventDefault()` on Space, F1, F3, Tab and the arrow keys while in game.
- Pointer lock: request it on a canvas click while in game and no screen is open. `requestPointerLock()` may return a promise that rejects
  (after Esc, browsers enforce a ~1 s cooldown). Catch the rejection and keep the pause menu open.
- `mousemove` uses `movementX/Y` only while locked. Clamp abnormal spikes (|movement| > 300 → ignore that event; this is a known Chrome bug).
- On `blur` / `visibilitychange` (hidden): clear all key states, pause, and save.

### 16.4 Game loop (`engine/Loop.ts`, `Game.ts`)
```
frame(now):
  dt = min((now - last)/1000, 0.1)
  acc += dt
  steps = 0
  while acc >= 1/60 and steps < 5:
    fixedUpdate(1/60)  // input→player movement & physics, entities physics/AI, breaking progress
    every 3rd fixed step: tick()   // 20 Hz: hunger, regen, drowning, furnace, spawning, day time, item pickup
    acc -= 1/60; steps++
  if steps == 5: acc = 0
  world.stream(player)   // generation, lighting, meshing within budgets
  updateCamera(); sky.update(); hud.update(); render()
```
Paused (pause menu, settings or death screen open): skip `fixedUpdate` and `tick` but keep rendering.
Opening the inventory does **not** pause the world.

### 16.5 Saving (`save/db.ts`, `save/SaveManager.ts`)
- IndexedDB database `blockhaven`, version 1, with object stores:
  - `worlds`, keyPath `id`: `{ id, name, seed, mode, createdAt, lastPlayed, timeOfDay, spawn: [x,y,z], player: PlayerSave }`.
  - `chunks`, keyPath `key` (`${worldId}:${cx}:${cz}`), index `worldId`: `{ key, worldId, cx, cz, blocks: Uint8Array, blockEntities: Array<{i: number, data: FurnaceState}> }`.
- `PlayerSave = { pos, yaw, pitch, vel?, health, hunger, air, inventory: Slot[], selected, flying }`.
- **Only chunks with `modified = true` are saved.** Unmodified chunks are regenerated from the seed.
- On opening a world: load the meta and **all of the world's saved chunks** into a `Map<string, SavedChunk>` in memory, using the `worldId` index with `getAll`.
  This keeps chunk generation synchronous. The generator checks this map first.
- Autosave every 30 s, on pause, on `visibilitychange` → hidden, and on Save & Quit: write the world meta plus all modified chunks (loaded ones, plus pending unloaded ones).
  Do the writes in one transaction. Show a small "Saving…" indicator.
- Delete world: delete the meta and every chunk with that `worldId` (use the index plus a cursor).
- Write a tiny wrapper: `openDB()`, `tx(store, mode, fn)` returning promises. Do not add the `idb` dependency.
- New worlds get `id = crypto.randomUUID()`.

### 16.6 Audio (`audio/Sound.ts`, procedural WebAudio, M9)
Create the `AudioContext` lazily on the first user gesture. Synthesize short sounds from filtered noise and oscillators:
- break: 120 ms noise burst through a bandpass whose frequency depends on the material (stone high, dirt low, wood mid).
- place: 60 ms lower-pitched burst.
- step: a quiet 40 ms noise tick every 0.45 blocks walked on the ground.
- hurt: a short descending square wave. Pickup: a short rising sine "blip". Eat: 3 quick noise bursts.
Add a master volume setting (default 0.5).

---

## 17. Milestones (build in this order; every milestone ends playable, building and tested)

### M0: Scaffold
- Create the package.json, tsconfig, vite config and index.html above. Run `npm install`.
- `Renderer.ts`: WebGL renderer with color management off, a scene with a sky-blue background, a camera, resize handling.
  `main.ts` renders a test cube.
- **Accept:** `npm run dev` shows the cube; `npm run build` passes; `npm test` passes (add `tests/math.test.ts` testing `mod()`).

### M1: Blocks, atlas, single chunk
- `blocks.ts`, `items.ts` (the registries), `textures.ts` (all block tiles), `Chunk.ts`, `ChunkMesher.ts` with culling, AO and `chunkMaterial.ts`.
- Fill one chunk with test layers (stone, dirt, grass, a few of each block type) and render it. Add a free-fly debug camera (WASD + mouse with pointer lock, no collision).
- **Accept:** the textures look right on every face (grass sides have green at the top), leaves and glass are see-through,
  and there are no seams. Tests: `chunk.test.ts` covers index math and get/set.

### M2: Infinite terrain
- `rng.ts`, `noise.ts`, `TerrainGenerator.ts`, `features.ts`, `World.ts` streaming, fog.
- **Accept:** flying around shows biomes, beaches, oceans, mountains, caves visible in cliffs, trees crossing chunk borders without being cut, and ores in cave walls.
  Steady about 60 FPS at R=6 after the initial load. Tests: `worldgen.test.ts`: the same seed and chunk give identical block arrays (compare a hash);
  generating chunk A before B or B before A gives identical results.

### M3: Player, physics, interaction
- `physics.ts`, `raycast.ts`, `Player.ts`, `PlayerController.ts`, `Input.ts`, `SelectionBox.ts`, `Hud.ts` (crosshair + hotbar).
- Walking, jumping, sprinting, sneaking with the edge guard, swimming, Creative flight. Break and place blocks (instant for now). Hotbar with wheel and number keys.
  The hotbar starts with the Creative defaults (stone, dirt, planks, log, glass, sand, cobblestone, torch, lamp).
- **Accept:** you can't walk through walls, can slide along walls, can jump onto a 1-block step but not a 2-block one, don't fall through the world
  while chunks load, and can place a block under yourself only when you're not inside it. Tests: `raycast.test.ts` (axis-aligned and diagonal rays hit the
  expected block and normal; negative coordinates); `physics.test.ts` (a body dropped onto a floor ends with `onGround` and `pos.y` equal to the floor top; moving into a wall stops at
  `wall - halfW`; sliding along a wall in z isn't blocked by the wall in x; a 1-block step blocks horizontal movement).

### M4: Menus and persistence
- `Menus.ts` (title, world list, create, loading, pause, settings), `db.ts`, `SaveManager.ts`, autosave.
- **Accept:** create a world, edit blocks, Save & Quit, reload the browser tab, and Play. The edits, position and time are restored. A second world is independent.
  Deleting a world removes it. The settings persist.

### M5: Lighting and day/night
- `lighting.ts` (column pass + BFS + relight on edit), `Sky.ts` (sun, moon, colours, daylight uniform), torch and lamp light, under-water fog.
- **Accept:** caves are dark, torches light caves with a warm falloff of about 14 blocks, the shade under trees is darker, a full day/night cycle works,
  and placing or removing blocks updates the light correctly (a dug shaft becomes lit from above; covering a hole darkens below). The edit cost stays below 50 ms.

### M6: Survival core
- `Inventory.ts`, `InventoryScreen.ts` (player 2×2 crafting + crafting table 3×3 + Creative palette), `crafting.ts`, `recipes.ts`, `mining.ts`,
  `ItemEntity.ts`, `survival.ts`, game modes, death and respawn, HUD hearts, hunger and air, break progress overlay.
- A new Survival world starts with an empty inventory. A Creative world starts with the default hotbar.
- **Accept:** the full early-game loop works: punch a tree → planks → crafting table → sticks → wooden pickaxe → mine stone → stone pickaxe → mine iron ore.
  Stone mined by hand drops nothing and is slow. Fall damage, drowning and starvation work. Death drops items. Tests: `crafting.test.ts` (each recipe,
  mirrored axe, a shaped recipe placed anywhere in the 3×3 matches, a 3×3 recipe never matches in 2×2, shapeless in any order);
  `inventory.test.ts` (merge, overflow returns leftover, tools don't stack); `mining.test.ts` (breakTime and canHarvest table cases).

### M7: Furnace
- The furnace block entity, its UI, tick logic, persistence, and furnace contents dropped on break.
- **Accept:** smelt iron ore with coal into ingots → craft iron tools → mine gold and crystal. The furnace keeps working while its UI is closed, and its contents survive save/load.

### M8: Mobs and combat
- `Entity.ts`, `Mob.ts`, `mobModels.ts`, `EntityManager.ts`, spawning rules, attacks, drops, cooking meat.
- **Accept:** Grazers roam in daylight and flee when hit. Lurkers appear at night and in dark caves, chase, deal damage, burn at sunrise, and can be killed by sword.
  Entities have no noticeable FPS impact.

### M9: Polish and performance
- Procedural audio, F3 overlay, F1 hide HUD, sprint FOV, view bobbing, held-item name toast, block-specific particles when breaking
  (optional: 6–10 tiny cubes using the block's texture colour, lasting 0.5 s), pick block, stars, damage flash.
- A performance pass: aim for < 6 ms per frame of script time while walking. Make sure no geometry leaks (check `renderer.info.memory.geometries` stays flat while flying in circles).
- Write `README.md`: how to run it, the controls table, and the feature list.
- **Accept:** the whole checklist in Section 19 passes.

### Stretch (only after M9 is fully done)
Falling sand and gravel; flowing water with levels; saplings that grow trees; chests; a Web Worker for generation and meshing (transferable buffers);
smooth lighting (average 4 cells per vertex); cloud layer; greedy meshing.

---

## 18. Testing strategy

- **Unit tests (Vitest, Node):** the pure modules listed in each milestone. Keep tests fast (< 5 s total). The worldgen tests may generate a few chunks.
- **Type safety:** `tsc --noEmit` runs as part of `npm run build`, with no `any` except at three.js boundaries if necessary.
- **Manual smoke test after every milestone:** run `npm run dev`, open the browser, and walk through that milestone's acceptance list.
  If you (the agent) cannot open a browser, then at least run `npm run build` and `npm run preview`, check that the server starts, and
  add a headless sanity check: a test that imports the generator and mesher, builds a chunk mesh in Node (no WebGL), and asserts that the vertex count is > 0
  and that every index is less than the vertex count. Structure `ChunkMesher` so that it returns plain typed arrays (`{positions, uvs, sky, block, shade, indices}`),
  and do the three.js `BufferGeometry` creation in a thin separate function. This makes the mesher testable.
- Add `tests/mesher.test.ts`: a single stone block surrounded by air yields exactly 6 faces (24 vertices, 36 indices); two adjacent stone blocks yield 10 faces;
  a stone block next to glass still draws the face toward the glass; a water block next to water draws no shared face.

---

## 19. Final acceptance checklist (Definition of Done)

- [ ] `npm install && npm run build && npm test` all succeed from a clean clone.
- [ ] Title → create a Survival world with seed "hello" → it loads in < 10 s → the terrain looks the same every time with seed "hello".
- [ ] Movement feels right: no jitter against walls, no falling through floors, no getting stuck on block edges, and jumping up 1-block steps works.
- [ ] Breaking and placing are accurate: the highlighted block is the one that breaks, and placement goes on the clicked face.
- [ ] The early-game progression (tree → tools → stone → iron via furnace → crystal tools) is fully possible in Survival.
- [ ] Health, hunger, air, fall damage, death drops and respawn work. Creative mode has flight and an infinite palette, and no damage.
- [ ] Day/night cycle, torches lighting caves, and dark caves all work.
- [ ] Grazers and Lurkers behave per the spec. Combat works.
- [ ] Save & Quit → refresh → resume restores the world edits, inventory, position, health, hunger, time and furnace contents.
- [ ] Settings (render distance, FOV, sensitivity) apply live and persist.
- [ ] 60 FPS at R=6 while walking on a mid-range machine. No growing memory while flying around (geometries are disposed).
- [ ] No console errors during a 10-minute play session.
- [ ] No use of the name "Minecraft" or any copied asset anywhere in the code, UI or README.

---

## 20. Known pitfalls (read before coding, and come back here when something looks wrong)

1. **Negative coordinates:** `-1 % 16 === -1` in JS. Use `& 15` for ints, `>> 4` for chunk coords, and `Math.floor` for floats. Test with negative positions.
2. **Collision epsilon:** use `floor(min + EPS)` / `floor(max - EPS)` when computing the overlapped block range. Without it, the player sticks to walls
   while sliding, because `6.3 - 0.3 = 5.999999…` counts as overlapping block 5.
3. **Large frame times:** clamp `dt` to 0.1 and sub-step physics. Otherwise a lag spike tunnels the player through the floor.
4. **Unloaded chunks:** treat them as solid for physics, and don't run the player's physics until the spawn area is meshed.
5. **Chunk-border meshing:** mesh only when the neighbours exist. After editing a border block, remesh the neighbour too.
6. **Tree determinism:** generate features from neighbouring chunks' candidate positions (Section 7.8). Never write into another chunk's data during generation.
7. **Texture bleeding and blur:** `NearestFilter`, `generateMipmaps = false`, and a UV inset of 0.0005.
8. **Colour washout or darkening:** `THREE.ColorManagement.enabled = false` and `renderer.outputColorSpace = THREE.LinearSRGBColorSpace`.
   Leave `CanvasTexture.colorSpace` at its default.
9. **Transparency:** leaves and glass use the **opaque** pass with `alphaTest`-style discard (no sorting needed). Only water is in the translucent pass,
   with `depthWrite: false`. Don't put cutout blocks in the translucent mesh.
10. **Cross plants invisible from one side:** emit both windings. Don't switch the whole material to `DoubleSide`.
11. **Ctrl+W closes the tab.** Never bind Ctrl. Also don't rely on `beforeunload` for saving, because IndexedDB writes may not finish. Save on `visibilitychange`.
12. **Pointer lock:** it can only be requested from a user gesture. Requests right after Esc can fail. Catch the promise rejection.
13. **Memory leaks:** always `geometry.dispose()` when remeshing or unloading. Share materials; never create one material per chunk.
14. **Per-frame allocations:** avoid creating `Vector3`s or arrays in hot loops (physics, meshing inner loops). Reuse scratch objects.
15. **Map lookups in the mesher are slow:** pass the 3×3 neighbour chunks as an array, and index the `Uint8Array`s directly.
16. **Raycast origin inside a block** (for example the head in leaves): the DDA's first cell is the camera's own cell, so skip it if it's not targetable. Water is never targetable.
17. **Placing a block inside yourself:** check the block AABB against the player's AABB before placing.
18. **Sky light straight down:** in the BFS, light 15 moving down into a non-filtering cell stays 15. Otherwise deep shafts and ravines are too dark.
19. **The HUD causes jank:** update the DOM only on change. Don't use `innerHTML` every frame.
20. **IndexedDB and typed arrays:** structured clone stores `Uint8Array` fine. Don't convert to plain arrays (that's 10× bigger).
21. **Index buffer size:** use a `Uint32Array` index when the vertex count is ≥ 65536 (rare with 16×16×128 chunks, but possible in leaf-heavy forests).
22. **Spawning inside terrain:** spawn at `height + 1`. Caves never carve the top 4 blocks, so the surface is reliable.
23. **Middle-click** in some browsers starts autoscroll. Call `preventDefault()` on `mousedown` for button 1.
24. **Right-click** context menu: suppressed via `oncontextmenu`.

---

## 21. Suggested order of work within a session (to avoid getting lost)

1. Section 2 setup → M0.
2. Write `config.ts`, `util/*`, `blocks.ts`, `items.ts`, and their tests first. They have no rendering dependencies.
3. Textures → mesher (testable arrays) → material → one chunk on screen (M1).
4. Generator + streaming (M2) → physics + raycast with tests → controller (M3).
5. Persistence and menus (M4). Do this before survival features so that every later feature is saved from the start.
6. Lighting (M5) → survival, inventory and crafting (M6) → furnace (M7) → mobs (M8) → polish (M9).
7. Keep `NOTES.md` updated with any deviations from this plan and the reason for each.
