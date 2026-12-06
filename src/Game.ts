import { AUTOSAVE_SECONDS, DAY_LENGTH_SECONDS } from './config';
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
import type { Settings } from './settings';
import type { WorldMeta } from './save/types';
import { B } from './world/ids';
import { BlockDef } from './world/blocks';

export const CREATIVE_HOTBAR = [B.STONE, B.DIRT, B.PLANKS, B.LOG, B.GLASS, B.SAND, B.COBBLESTONE, B.TORCH, B.LAMP];

export interface GameCallbacks {
  onReady?(): void;
  onProgress?(fraction: number): void;
  onAutosave?(): void;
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
  timeOfDay: number;
  paused = false;
  loading = true;
  underWater = false;
  private autosaveTimer = 0;
  private fovCurrent: number;
  private bob = 0;

  constructor(readonly renderer: Renderer, readonly input: Input, readonly settings: Settings,
              readonly uiRoot: HTMLElement, readonly meta: WorldMeta, private cb: GameCallbacks = {}) {
    this.chunkRenderer = new ChunkRenderer(renderer.scene, getAtlasTexture());
    this.world = new World(meta.seed, settings.renderDistance, this.chunkRenderer);
    this.world.worldId = meta.id;
    this.sky = new Sky(renderer.scene);
    this.selection = new SelectionBox(renderer.scene);
    this.timeOfDay = meta.timeOfDay;
    const [sx, sy, sz] = meta.spawn;
    this.player = new Player(meta.mode, sx, sy, sz);
    if (meta.player) this.player.load(meta.player);
    else if (meta.mode === 'creative') CREATIVE_HOTBAR.forEach((id, i) => { this.player.inventory.slots[i] = { id, count: 64 }; });
    this.player.inventory.changed();
    this.controller = new PlayerController(this);
    this.hud = new Hud(uiRoot);
    this.fovCurrent = settings.fov;
    this.loop = new Loop({
      preFrame: (dt) => this.preFrame(dt),
      fixedUpdate: (dt) => this.fixedUpdate(dt),
      tick: () => this.tick(),
      frame: (dt) => this.frame(dt),
      isPaused: () => this.paused || this.loading,
    });
  }

  start(): void { this.loop.start(); }

  uiOpen(): boolean { return false; }

  // ---- hooks used by the controller ----
  dropHeld(_all: boolean): void { /* M6 */ }
  tryAttack(): boolean { return false; }
  breakTimeFor(_b: BlockDef): number { return 0; }
  breakBlock(x: number, y: number, z: number, _survival: boolean): void {
    this.world.setBlock(x, y, z, B.AIR);
  }
  openBlockUI(_x: number, _y: number, _z: number, _id: number): boolean { return false; }
  eat(): void { /* M6 */ }
  entityBlocksPlacement(_x: number, _y: number, _z: number): boolean { return false; }
  onBlockPlaced(_x: number, _y: number, _z: number, _id: number): void { /* sounds (M9) */ }
  damagePlayer(_amount: number, _kind: string): void { /* M6 */ }
  onLand(_fall: number): void { /* sounds */ }

  // ---- loop ----
  private preFrame(dt: number): void {
    this.controller.preFrame(dt);
  }

  private fixedUpdate(dt: number): void {
    this.controller.fixedUpdate(dt);
  }

  private tick(): void {
    this.timeOfDay = (this.timeOfDay + 0.05 / DAY_LENGTH_SECONDS) % 1;
    this.autosaveTimer += 0.05;
    if (this.autosaveTimer >= AUTOSAVE_SECONDS) { this.autosaveTimer = 0; this.cb.onAutosave?.(); }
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
    this.selection.update(this.controller.target, this.controller.breakProgress);
    this.hud.update(p, dt, this.underWater);
    this.hud.setHint(!this.input.locked && !this.paused && !this.loading && !this.uiOpen() && !this.player.dead ? 'Click to play' : null);
    this.hud.setFps(this.settings.showFps ? `${Math.round(this.loop.fps)} FPS` : null);
    this.renderer.render();
    this.input.endFrame();
  }

  private updateCamera(dt: number): void {
    const p = this.player, cam = this.renderer.camera;
    const moving = p.body.onGround && Math.hypot(p.body.vel[0], p.body.vel[2]) > 0.5 && !p.flying;
    this.bob = moving ? p.walkDist : this.bob;
    const bobY = moving ? Math.sin(p.walkDist * Math.PI) * 0.04 : 0;
    cam.position.set(p.pos[0], p.pos[1] + p.eyeHeight + bobY, p.pos[2]);
    cam.rotation.set(p.pitch, p.yaw, 0);
    const targetFov = this.settings.fov * (p.sprinting ? 1.1 : 1);
    this.fovCurrent += (targetFov - this.fovCurrent) * Math.min(1, dt * 10);
    if (Math.abs(cam.fov - this.fovCurrent) > 0.01) { cam.fov = this.fovCurrent; cam.updateProjectionMatrix(); }
  }

  dispose(): void {
    this.loop.stop();
    this.world.dispose();
    this.chunkRenderer.dispose();
    this.sky.dispose();
    this.selection.dispose();
    this.hud.dispose();
  }
}

