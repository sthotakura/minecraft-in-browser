import { AUTOSAVE_SECONDS, DAY_LENGTH_SECONDS, MAX_AIR, MAX_HEALTH, MAX_HUNGER } from './config';
import type { Renderer } from './engine/Renderer';
import type { Input } from './engine/Input';
import { Loop } from './engine/Loop';
import { World } from './world/World';
import { ChunkRenderer } from './render/ChunkRenderer';
import { getAtlasTexture } from './render/textures';
import { Sky } from './render/Sky';
import { SelectionBox } from './render/SelectionBox';
import { Player } from './player/Player';
import { PlayerController } from './player/PlayerController';
import { Hud } from './ui/Hud';
import { InventoryScreen } from './ui/InventoryScreen';
import type { Settings } from './settings';
import type { WorldMeta } from './save/types';
import { B } from './world/ids';
import { BLOCKS, BlockDef } from './world/blocks';
import { ITEMS, Slot, attackDamage } from './world/items';
import type { Mob } from './entities/Mob';
import { sound } from './audio/Sound';
import { Particles } from './render/Particles';
import { tileAverageColor } from './render/textures';
import { DebugOverlay } from './ui/DebugOverlay';
import { EntityManager } from './entities/EntityManager';
import { breakTime, canHarvest } from './gameplay/mining';
import { SurvivalTimers, applyDamage, eatFood, tickSurvival } from './gameplay/survival';
import { FurnaceState, newFurnace, tickFurnace } from './gameplay/smelting';

export const CREATIVE_HOTBAR = [B.STONE, B.DIRT, B.PLANKS, B.LOG, B.GLASS, B.SAND, B.COBBLESTONE, B.TORCH, B.LAMP];

export interface GameCallbacks {
  onReady?(): void;
  onProgress?(fraction: number): void;
  onAutosave?(): void;
  onDeath?(): void;
  /** Release pointer lock on purpose (opening a screen), without triggering the pause menu. */
  releasePointer?(): void;
}

export class Game {
  readonly world: World;
  readonly chunkRenderer: ChunkRenderer;
  readonly sky: Sky;
  readonly loop: Loop;
  readonly player: Player;
  readonly controller: PlayerController;
  readonly selection: SelectionBox;
  readonly hud: Hud;
  readonly entities: EntityManager;
  readonly screen: InventoryScreen;
  readonly particles: Particles;
  readonly debug: DebugOverlay;
  private lastStep = 0;
  timeOfDay: number;
  paused = false;
  loading = true;
  underWater = false;
  hudVisible = true;
  private survival = new SurvivalTimers();
  private autosaveTimer = 0;
  private fovCurrent: number;

  constructor(readonly renderer: Renderer, readonly input: Input, readonly settings: Settings,
              readonly uiRoot: HTMLElement, readonly meta: WorldMeta, private cb: GameCallbacks = {}) {
    this.chunkRenderer = new ChunkRenderer(renderer.scene, getAtlasTexture());
    this.world = new World(meta.seed, settings.renderDistance, this.chunkRenderer);
    this.world.worldId = meta.id;
    this.world.onSupportBreak = (x, y, z, id) => this.onSupportBreak(x, y, z, id);
    this.world.onBlockEntityRemoved = (x, y, z, be) => this.dropFurnaceContents(x, y, z, be);
    this.sky = new Sky(renderer.scene);
    this.selection = new SelectionBox(renderer.scene);
    this.timeOfDay = meta.timeOfDay;
    const [sx, sy, sz] = meta.spawn;
    this.player = new Player(meta.mode, sx, sy, sz);
    if (meta.player) {
      this.player.load(meta.player);
      if (meta.player.health <= 0) this.respawn();
    }
    else if (meta.mode === 'creative') CREATIVE_HOTBAR.forEach((id, i) => { this.player.inventory.slots[i] = { id, count: 64 }; });
    this.player.inventory.changed();
    this.controller = new PlayerController(this);
    this.entities = new EntityManager(this);
    this.hud = new Hud(uiRoot);
    this.screen = new InventoryScreen(this, uiRoot);
    this.particles = new Particles(renderer.scene);
    this.debug = new DebugOverlay(uiRoot);
    this.fovCurrent = settings.fov;
    input.onKeyDown = (e) => this.onKey(e);
    this.loop = new Loop({
      preFrame: (dt) => this.controller.preFrame(dt),
      fixedUpdate: (dt) => this.fixedUpdate(dt),
      tick: () => this.tick(),
      frame: (dt) => this.frame(dt),
      isPaused: () => this.paused || this.loading,
    });
  }

  start(): void { this.loop.start(); }

  uiOpen(): boolean { return this.screen.isOpen; }

  // ---------------- input ----------------
  private onKey(e: KeyboardEvent): void {
    if (this.loading || this.paused || e.repeat) return;
    if (e.code === 'KeyE') {
      if (this.screen.isOpen) { this.screen.close(true); return; }
      if (this.player.dead || !this.input.locked) return;
      this.openScreen(this.player.creative ? 'creative' : 'inventory');
    } else if (e.code === 'Escape' && this.screen.isOpen) {
      this.screen.close(false);
    } else if (e.code === 'F1') {
      this.hudVisible = !this.hudVisible;
      this.hud.visible = this.hudVisible;
    } else if (e.code === 'F3') {
      this.debug.toggle();
    }
  }

  openScreen(mode: 'inventory' | 'table' | 'furnace' | 'creative', pos?: [number, number, number]): void {
    this.cb.releasePointer?.();
    this.screen.open(mode, pos);
    this.controller.breakProgress = 0;
  }

  onScreenClosed(relock: boolean): void {
    if (relock && !this.player.dead) void this.input.requestLock();
  }

  // ---------------- hooks used by the controller ----------------
  dropHeld(all: boolean): void {
    const p = this.player;
    const s = p.heldSlot();
    if (!s) return;
    const taken = p.inventory.removeFromSlot(p.selected, all ? s.count : 1);
    if (!taken) return;
    const [ex, ey, ez] = p.eyePos();
    const [dx, dy, dz] = p.lookDir();
    this.entities.spawnItem(taken.id, taken.count, ex + dx * 0.4, ey - 0.3 + dy * 0.4, ez + dz * 0.4,
      [dx * 5, dy * 5 + 1.5, dz * 5], taken.durability, 1.5);
  }

  dropAtFeet(stacks: NonNullable<Slot>[]): void {
    const p = this.player.pos;
    for (const s of stacks) this.entities.spawnItem(s.id, s.count, p[0], p[1] + 0.5, p[2], undefined, s.durability, 1.5);
  }

  private attackCooldown = 0;

  /** Left click: attack the nearest mob if it's closer than the targeted block. */
  tryAttack(): boolean {
    const p = this.player;
    const hit = this.entities.raycastMob(p.eyePos(), p.lookDir(), 3.5);
    if (!hit) return false;
    const blockDist = this.controller.target?.dist ?? Infinity;
    if (blockDist < hit.dist) return false;
    if (this.attackCooldown > 0) return true;
    this.attackCooldown = 0.4;
    const held = p.heldSlot();
    if (hit.mob.hurt(attackDamage(held?.id), p.pos[0], p.pos[2], this) && held && held.durability !== undefined) this.damageHeldTool();
    return true;
  }

  onMobHurt(_m: Mob): void { sound.mobHurt(); }

  heldTool(): { type: BlockDef['tool']; tier: number } | null {
    const s = this.player.heldSlot();
    const t = s ? ITEMS[s.id]?.tool : undefined;
    return t ? { type: t.type, tier: t.tier } : null;
  }

  breakTimeFor(b: BlockDef): number { return breakTime(b, this.heldTool()); }

  breakBlock(x: number, y: number, z: number, survival: boolean): void {
    const id = this.world.getBlock(x, y, z);
    const block = BLOCKS[id];
    this.world.setBlock(x, y, z, B.AIR);
    this.onBlockBroken(x, y, z, id);
    if (!survival) return;
    const tool = this.heldTool();
    if (canHarvest(block, tool)) this.entities.dropAt(x + 0.5, y + 0.3, z + 0.5, block.drops(Math.random));
    if (tool && block.hardness > 0) this.damageHeldTool();
  }

  /** Reduce held tool durability by 1; it breaks at 0. */
  damageHeldTool(): void {
    const p = this.player;
    const s = p.heldSlot();
    if (!s || s.durability === undefined) return;
    s.durability--;
    if (s.durability <= 0) { p.inventory.slots[p.selected] = null; this.onToolBroken(); }
    p.inventory.changed();
  }

  private onSupportBreak(x: number, y: number, z: number, id: number): void {
    if (this.player.creative) return;
    this.entities.dropAt(x + 0.5, y + 0.3, z + 0.5, BLOCKS[id].drops(Math.random));
  }

  private dropFurnaceContents(x: number, y: number, z: number, be: FurnaceState): void {
    const stacks = [be.input, be.fuel, be.output].filter((s): s is NonNullable<Slot> => !!s);
    this.entities.dropAt(x + 0.5, y + 0.5, z + 0.5, stacks);
    if (this.screen.mode === 'furnace' && this.screen.furnacePos?.join() === [x, y, z].join()) this.screen.close(false);
  }

  openBlockUI(x: number, y: number, z: number, id: number): boolean {
    if (id === B.CRAFTING_TABLE) { this.openScreen('table'); return true; }
    if (id === B.FURNACE) {
      if (!this.world.getBlockEntity(x, y, z)) this.world.setBlockEntity(x, y, z, newFurnace(5));
      this.openScreen('furnace', [x, y, z]);
      return true;
    }
    return false;
  }

  eat(): void {
    const p = this.player;
    const s = p.heldSlot();
    const food = s ? ITEMS[s.id]?.food : undefined;
    if (food === undefined || p.eatCooldown > 0) return;
    if (eatFood(p, food)) {
      p.inventory.removeFromSlot(p.selected, 1);
      p.eatCooldown = 1;
      this.onEat();
    }
  }

  entityBlocksPlacement(x: number, y: number, z: number): boolean { return this.entities.mobInBlock(x, y, z); }

  damagePlayer(amount: number, kind: string, from?: [number, number]): void {
    const p = this.player;
    const ignoreInvuln = kind === 'drown' || kind === 'void';
    if (!applyDamage(p, amount, ignoreInvuln)) return;
    if (from) {
      const dx = p.pos[0] - from[0], dz = p.pos[2] - from[1];
      const l = Math.hypot(dx, dz) || 1;
      p.body.vel[0] = (dx / l) * 5; p.body.vel[2] = (dz / l) * 5; p.body.vel[1] = 4;
    }
    p.hurtTime = 0;
    this.hud.damageFlash();
    this.onHurt();
    if (p.dead) this.die();
  }

  private die(): void {
    const p = this.player;
    p.dead = true;
    p.health = 0;
    if (this.screen.isOpen) this.screen.close(false);
    const stacks = p.inventory.slots.filter((s): s is NonNullable<Slot> => !!s);
    if (p.inventory.cursor) stacks.push(p.inventory.cursor);
    p.inventory.clear();
    for (const s of stacks) this.entities.spawnItem(s.id, s.count, p.pos[0], p.pos[1] + 1, p.pos[2], undefined, s.durability, 2);
    p.sprinting = false;
    this.cb.onDeath?.();
  }

  respawn(): void {
    const p = this.player, b = p.body;
    const [sx, sy, sz] = this.meta.spawn;
    b.pos[0] = sx; b.pos[1] = sy; b.pos[2] = sz;
    b.vel[0] = b.vel[1] = b.vel[2] = 0;
    p.health = MAX_HEALTH; p.hunger = MAX_HUNGER; p.air = MAX_AIR;
    p.dead = false; p.invulnerable = 1; p.fallStartY = sy; p.flying = false;
    this.survival = new SurvivalTimers();
  }

  // ---------------- sound / feedback ----------------
  private colorCache = new Map<number, [number, number, number]>();

  onBlockBroken(x: number, y: number, z: number, id: number): void {
    const b = BLOCKS[id];
    if (!b || b.render === 'none') return;
    sound.break(id);
    let c = this.colorCache.get(id);
    if (!c) { c = tileAverageColor(b.tex.side); this.colorCache.set(id, c); }
    const l = this.world.getLight(x, y, z);
    const br = Math.max(0.25, Math.max((l >> 4) / 15 * this.sky.daylight, (l & 15) / 15));
    this.particles.burst(x, y, z, c, br);
  }
  onBlockPlaced(_x: number, _y: number, _z: number, id: number): void { sound.place(id); }
  onLand(fall: number): void { if (fall > 1.2) sound.step(this.blockUnderFeet()); }
  onPickup(): void { sound.pickup(); }
  onCraft(): void { sound.click(); }
  onEat(): void { sound.eat(); }
  onHurt(): void { sound.hurt(); }
  onToolBroken(): void { sound.break(B.GLASS); }

  private blockUnderFeet(): number {
    const p = this.player.pos;
    return this.world.getBlock(Math.floor(p[0]), Math.floor(p[1] - 0.1), Math.floor(p[2]));
  }

  // ---------------- loop ----------------
  private fixedUpdate(dt: number): void {
    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    this.controller.fixedUpdate(dt);
    this.entities.fixedUpdate(dt);
    const p = this.player;
    if (p.walkDist - this.lastStep >= 0.45 * (p.sprinting ? 1.3 : 1)) {
      this.lastStep = p.walkDist;
      if (p.body.onGround && !p.flying) sound.step(this.blockUnderFeet());
    }
  }

  private tick(): void {
    const p = this.player;
    this.timeOfDay = (this.timeOfDay + 0.05 / DAY_LENGTH_SECONDS) % 1;
    if (p.eatCooldown > 0) p.eatCooldown -= 0.05;
    tickSurvival(p, this.survival, p.pos[1], (n, kind) => this.damagePlayer(n, kind));
    if (!p.creative && !p.dead && this.touchingCactus()) this.damagePlayer(1, 'cactus');
    this.entities.tick();
    this.world.tickBlockEntities((be) => tickFurnace(be));
    this.autosaveTimer += 0.05;
    if (this.autosaveTimer >= AUTOSAVE_SECONDS) { this.autosaveTimer = 0; this.cb.onAutosave?.(); }
  }

  private touchingCactus(): boolean {
    const b = this.player.body, e = 0.05;
    const x0 = Math.floor(b.pos[0] - b.halfW - e), x1 = Math.floor(b.pos[0] + b.halfW + e);
    const y0 = Math.floor(b.pos[1] - e), y1 = Math.floor(b.pos[1] + b.height + e);
    const z0 = Math.floor(b.pos[2] - b.halfW - e), z1 = Math.floor(b.pos[2] + b.halfW + e);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
      if (this.world.getBlock(x, y, z) === B.CACTUS) return true;
    }
    return false;
  }

  /** The world meta with current time and player state, ready to save. */
  buildMeta(): WorldMeta {
    return { ...this.meta, lastPlayed: Date.now(), timeOfDay: this.timeOfDay, player: this.player.serialize() };
  }

  private frame(dt: number): void {
    const p = this.player;
    if (this.loading) {
      this.world.stream(p.pos[0], p.pos[2], { genMs: 30, meshMs: 30, maxGen: 64 });
      const [ok, total] = this.world.readiness(p.pos[0], p.pos[2], 2);
      this.cb.onProgress?.(ok / total);
      if (ok === total) { this.loading = false; this.cb.onReady?.(); }
    } else {
      this.world.renderDistance = this.settings.renderDistance;
      this.world.stream(p.pos[0], p.pos[2]);
    }
    this.updateCamera(dt);
    const cam = this.renderer.camera;
    const camBlock = this.world.getBlock(Math.floor(cam.position.x), Math.floor(cam.position.y), Math.floor(cam.position.z));
    this.underWater = camBlock === B.WATER;
    const fog = this.sky.update(this.timeOfDay, cam, this.underWater);
    const R = this.world.renderDistance;
    if (this.underWater) this.chunkRenderer.setUniforms(this.sky.daylight, fog, 2, 24);
    else this.chunkRenderer.setUniforms(this.sky.daylight, fog, R * 16 * 0.55, R * 16 * 0.95);
    this.entities.render(dt);
    this.particles.update(dt);
    sound.volume = this.settings.volume;
    this.selection.update(this.uiOpen() ? null : this.controller.target, this.controller.breakProgress);
    this.hud.update(p, dt, this.underWater);
    this.hud.setHint(!this.input.locked && !this.paused && !this.loading && !this.uiOpen() && !p.dead ? 'Click to play' : null);
    this.hud.setFps(this.settings.showFps ? `${Math.round(this.loop.fps)} FPS` : null);
    if (this.screen.isOpen) this.screen.refresh();
    this.renderer.render();
    this.debug.update(this, dt);
    this.input.endFrame();
  }

  private updateCamera(dt: number): void {
    const p = this.player, cam = this.renderer.camera;
    const moving = p.body.onGround && Math.hypot(p.body.vel[0], p.body.vel[2]) > 0.5 && !p.flying;
    const bobY = moving ? Math.sin(p.walkDist * Math.PI) * 0.04 : 0;
    cam.position.set(p.pos[0], p.pos[1] + p.eyeHeight + bobY, p.pos[2]);
    cam.rotation.set(p.pitch, p.yaw, p.dead ? 0.4 : 0);
    const targetFov = this.settings.fov * (p.sprinting ? 1.1 : 1);
    this.fovCurrent += (targetFov - this.fovCurrent) * Math.min(1, dt * 10);
    if (Math.abs(cam.fov - this.fovCurrent) > 0.01) { cam.fov = this.fovCurrent; cam.updateProjectionMatrix(); }
  }

  dispose(): void {
    this.loop.stop();
    if (this.input.onKeyDown) this.input.onKeyDown = null;
    this.screen.dispose();
    this.debug.dispose();
    this.particles.dispose();
    this.entities.dispose();
    this.world.dispose();
    this.chunkRenderer.dispose();
    this.sky.dispose();
    this.selection.dispose();
    this.hud.dispose();
  }
}
