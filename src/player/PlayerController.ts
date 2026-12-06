import {
  FLY_SPEED, FLY_SPRINT_SPEED, GRAVITY, JUMP_VELOCITY, PLAYER_EYE, PLAYER_HEIGHT, PLAYER_SNEAK_HEIGHT, REACH,
  SNEAK_SPEED, SPRINT_SPEED, SWIM_SPEED, TERMINAL_VELOCITY, WALK_SPEED, WORLD_HEIGHT,
} from '../config';
import type { Game } from '../Game';
import { newFurnace } from '../gameplay/smelting';
import { mouseScale } from '../settings';
import { clamp, mod } from '../util/math';
import { BLOCKS, SOLID, TARGETABLE } from '../world/blocks';
import { B } from '../world/ids';
import { ITEMS } from '../world/items';
import { bodyCollides, bodyIntersectsBlock, hasSupport, moveBody } from './physics';
import { raycastVoxels, RayHit } from './raycast';

const MAX_PITCH = (89 * Math.PI) / 180;

export class PlayerController {
  target: RayHit | null = null;
  targetId = 0;
  breakProgress = 0;
  private breakKey = '';
  private useTimer = 0;
  private breakTimer = 0;
  private wasOnGround = true;
  private waterBoostCooldown = 0;

  constructor(private game: Game) {}

  private get p() { return this.game.player; }

  /** Per rendered frame: look, discrete actions, targeting. */
  preFrame(dt: number): void {
    const g = this.game, p = this.p, input = g.input;
    if (p.dead) return;
    const [mx, my] = input.consumeMouse();
    const s = mouseScale(g.settings);
    p.yaw -= mx * s;
    p.pitch = clamp(p.pitch - my * s * (g.settings.invertY ? -1 : 1), -MAX_PITCH, MAX_PITCH);
    p.yaw = mod(p.yaw + Math.PI, Math.PI * 2) - Math.PI;

    if (!g.uiOpen()) {
      const w = input.consumeWheel();
      if (w !== 0) p.selected = mod(p.selected + w, 9);
      for (let k = 1; k <= 9; k++) if (input.consumePress(`Digit${k}`)) p.selected = k - 1;
      if (input.consumePress('KeyR')) p.sprinting = !p.sprinting;
      if (input.consumeDoubleTap('KeyW')) p.sprinting = true;
      if (p.creative && input.consumeDoubleTap('Space')) {
        p.flying = !p.flying;
        if (p.flying) p.body.vel[1] = 0;
      }
      if (input.consumePress('KeyQ')) g.dropHeld(input.down('ShiftLeft') || input.down('ShiftRight'));
    }

    this.updateTarget();

    if (!input.locked || g.uiOpen()) { this.breakProgress = 0; return; }

    // middle: pick block
    if (input.consumeClick(1) && this.target) this.pickBlock(this.targetId);

    // left: attack / break
    const leftClick = input.consumeClick(0);
    if (leftClick && g.tryAttack()) { this.breakProgress = 0; }
    else if (p.creative) {
      this.breakTimer -= dt;
      if (leftClick || (input.mouse[0] && this.breakTimer <= 0)) {
        if (this.target) this.breakTarget(false);
        this.breakTimer = 0.2;
      }
    }

    // right: use / place
    this.useTimer -= dt;
    const rightClick = input.consumeClick(2);
    if (rightClick || (input.mouse[2] && this.useTimer <= 0)) {
      this.use(rightClick);
      this.useTimer = 0.25;
    }
  }

  updateTarget(): void {
    const g = this.game, p = this.p;
    const [ex, ey, ez] = p.eyePos();
    const [dx, dy, dz] = p.lookDir();
    const w = g.world;
    this.target = raycastVoxels(ex, ey, ez, dx, dy, dz, REACH, (x, y, z) => TARGETABLE[w.getBlock(x, y, z)] === 1);
    this.targetId = this.target ? w.getBlock(this.target.x, this.target.y, this.target.z) : 0;
    const key = this.target ? `${this.target.x},${this.target.y},${this.target.z}` : '';
    if (key !== this.breakKey) { this.breakKey = key; this.breakProgress = 0; }
  }

  /** Survival mining progress (fixed step). */
  private updateMining(dt: number): void {
    const g = this.game, p = this.p;
    if (p.creative || !g.input.locked || g.uiOpen() || !g.input.mouse[0] || !this.target) { this.breakProgress = 0; return; }
    const block = BLOCKS[this.targetId];
    if (!block || block.hardness < 0) { this.breakProgress = 0; return; }
    const t = g.breakTimeFor(block);
    this.breakProgress += t <= 0 ? 1 : dt / t;
    if (this.breakProgress >= 1) {
      this.breakTarget(true);
      this.breakProgress = 0;
    }
  }

  private breakTarget(survival: boolean): void {
    const t = this.target;
    if (!t) return;
    const id = this.game.world.getBlock(t.x, t.y, t.z);
    const block = BLOCKS[id];
    if (!block || !block.targetable) return;
    if (block.hardness < 0 && !this.p.creative) return;
    this.game.breakBlock(t.x, t.y, t.z, survival);
    this.updateTarget();
  }

  private use(fresh: boolean): void {
    const g = this.game, p = this.p, t = this.target;
    const sneaking = g.input.down('ShiftLeft') || g.input.down('ShiftRight');
    if (t && fresh && !sneaking) {
      const id = this.targetId;
      if ((id === B.CRAFTING_TABLE || id === B.FURNACE) && g.openBlockUI(t.x, t.y, t.z, id)) return;
    }
    const held = p.heldSlot();
    if (!held) return;
    const item = ITEMS[held.id];
    if (!item) return;
    if (item.food !== undefined) { if (fresh) g.eat(); return; }
    if (item.blockId === undefined || !t) return;
    this.place(item.blockId, t);
  }

  private place(blockId: number, t: RayHit): void {
    const g = this.game, w = g.world, p = this.p;
    const hitId = w.getBlock(t.x, t.y, t.z);
    let tx = t.x + t.nx, ty = t.y + t.ny, tz = t.z + t.nz;
    if (BLOCKS[hitId].replaceable) { tx = t.x; ty = t.y; tz = t.z; }
    if (ty < 0 || ty >= WORLD_HEIGHT) return;
    if (!w.getChunk(tx >> 4, tz >> 4)) return;
    const cur = w.getBlock(tx, ty, tz);
    if (!BLOCKS[cur].replaceable) return;
    if (cur === blockId) return;
    const block = BLOCKS[blockId];
    if (block.solid) {
      if (bodyIntersectsBlock(p.body, tx, ty, tz)) return;
      if (g.entityBlocksPlacement(tx, ty, tz)) return;
    }
    if (block.needsSupport && !SOLID[w.getBlock(tx, ty - 1, tz)]) return;
    w.setBlock(tx, ty, tz, blockId);
    if (blockId === B.FURNACE) w.setBlockEntity(tx, ty, tz, newFurnace(this.facingForPlacement()));
    g.onBlockPlaced(tx, ty, tz, blockId);
    if (!p.creative) p.inventory.removeFromSlot(p.selected, 1);
  }

  /** Horizontal face closest to the reverse of the look direction (face indices from FACES). */
  facingForPlacement(): number {
    const [lx, , lz] = this.p.lookDir();
    if (Math.abs(lx) > Math.abs(lz)) return -lx > 0 ? 0 : 1;
    return -lz > 0 ? 4 : 5;
  }

  private pickBlock(id: number): void {
    const p = this.p, inv = p.inventory;
    if (!ITEMS[id]) return;
    for (let i = 0; i < 9; i++) if (inv.slots[i]?.id === id) { p.selected = i; return; }
    if (!p.creative) return;
    let slot = p.selected;
    if (inv.slots[slot]) { const empty = inv.slots.findIndex((s, i) => i < 9 && !s); if (empty >= 0) slot = empty; }
    inv.slots[slot] = { id, count: ITEMS[id]!.maxStack };
    inv.changed();
    p.selected = slot;
  }

  /** Movement and physics (fixed 60 Hz step). */
  fixedUpdate(dt: number): void {
    const g = this.game, p = this.p, b = p.body, input = g.input, w = g.world;
    if (p.dead) return;
    const active = input.locked && !g.uiOpen();
    const key = (c: string) => active && input.down(c);
    const fwd = (key('KeyW') ? 1 : 0) - (key('KeyS') ? 1 : 0);
    const strafe = (key('KeyD') ? 1 : 0) - (key('KeyA') ? 1 : 0);
    const space = key('Space');
    const shift = key('ShiftLeft') || key('ShiftRight');
    const solid = w.isSolidAt;

    // stance
    const wantSneak = shift && !p.flying;
    if (wantSneak && !p.sneaking) { p.sneaking = true; b.height = PLAYER_SNEAK_HEIGHT; }
    else if (!wantSneak && p.sneaking && !bodyCollides(b, solid, PLAYER_HEIGHT)) { p.sneaking = false; b.height = PLAYER_HEIGHT; }

    if (p.sprinting && (fwd <= 0 || (!p.creative && p.hunger <= 6) || b.hitWall || p.sneaking)) p.sprinting = false;

    const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
    let wx = -sy * fwd + cy * strafe, wz = -cy * fwd - sy * strafe;
    const wl = Math.hypot(wx, wz);
    if (wl > 0) { wx /= wl; wz /= wl; }
    const speed = p.flying ? (p.sprinting ? FLY_SPRINT_SPEED : FLY_SPEED)
      : p.inWater ? SWIM_SPEED : p.sneaking ? SNEAK_SPEED : p.sprinting ? SPRINT_SPEED : WALK_SPEED;
    const accel = p.flying ? 10 : b.onGround ? 14 : p.inWater ? 6 : 2.5;
    const k = Math.min(1, accel * dt);
    b.vel[0] += (wx * speed - b.vel[0]) * k;
    b.vel[2] += (wz * speed - b.vel[2]) * k;

    p.jumpCooldown -= dt;
    this.waterBoostCooldown -= dt;
    if (p.flying) {
      const vy = ((space ? 1 : 0) - (shift ? 1 : 0)) * speed;
      b.vel[1] += (vy - b.vel[1]) * Math.min(1, 10 * dt);
    } else if (p.inWater) {
      b.vel[1] -= 10 * dt;
      b.vel[1] *= 0.9;
      if (space) b.vel[1] = Math.min(b.vel[1] + 28 * dt, 3.2);
      if (space && b.hitWall && this.waterBoostCooldown <= 0) { b.vel[1] = 6; this.waterBoostCooldown = 0.5; }
    } else {
      b.vel[1] -= GRAVITY * dt;
      b.vel[1] = Math.max(b.vel[1], -TERMINAL_VELOCITY);
      if (b.onGround && space && p.jumpCooldown <= 0) { b.vel[1] = JUMP_VELOCITY; p.jumpCooldown = 0.25; }
    }

    // sneak edge guard
    if (p.sneaking && b.onGround && !p.flying) {
      const nx = b.pos[0] + b.vel[0] * dt;
      if (!hasSupport(nx, b.pos[1], b.pos[2], b.halfW, solid)) b.vel[0] = 0;
      const nx2 = b.pos[0] + b.vel[0] * dt, nz = b.pos[2] + b.vel[2] * dt;
      if (!hasSupport(nx2, b.pos[1], nz, b.halfW, solid)) b.vel[2] = 0;
    }

    const ox = b.pos[0], oz = b.pos[2];
    moveBody(b, dt, solid);
    if (b.onGround) p.walkDist += Math.hypot(b.pos[0] - ox, b.pos[2] - oz);

    // water state
    const fx = Math.floor(b.pos[0]), fz = Math.floor(b.pos[2]);
    p.inWater = w.getBlock(fx, Math.floor(b.pos[1]), fz) === B.WATER || w.getBlock(fx, Math.floor(b.pos[1] + 0.9), fz) === B.WATER;
    p.headInWater = w.getBlock(fx, Math.floor(b.pos[1] + p.eyeHeight), fz) === B.WATER;

    // fall tracking
    if (p.inWater || p.flying) p.fallStartY = b.pos[1];
    else if (b.onGround) {
      if (!this.wasOnGround) {
        const dmg = Math.floor(p.fallStartY - b.pos[1] - 3);
        if (dmg > 0) g.damagePlayer(dmg, 'fall');
        g.onLand(p.fallStartY - b.pos[1]);
      }
      p.fallStartY = b.pos[1];
    } else p.fallStartY = Math.max(p.fallStartY, b.pos[1]);
    this.wasOnGround = b.onGround;

    // eye height (smooth)
    const targetEye = p.sneaking ? PLAYER_EYE - 0.3 : PLAYER_EYE;
    p.eyeHeight += (targetEye - p.eyeHeight) * Math.min(1, 20 * dt);

    this.updateMining(dt);
  }
}
