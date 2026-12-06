import * as THREE from 'three';
import type { Game } from '../Game';
import { maxStackOf } from '../world/items';
import { B } from '../world/ids';
import { SOLID } from '../world/blocks';
import { ChunkState } from '../world/Chunk';
import { rayAABB } from '../player/raycast';
import { Entity } from './Entity';
import { ItemEntity, disposeItemGeometries } from './ItemEntity';
import { Grazer, Lurker, Mob } from './Mob';

const MOB_CAP = 8;

export class EntityManager {
  readonly entities: Entity[] = [];
  readonly group = new THREE.Group();
  private mergeTimer = 0;
  private grazerTimer = 0;
  private lurkerTimer = 0;
  spawningEnabled = true;

  constructor(private game: Game) {
    game.renderer.scene.add(this.group);
  }

  add<T extends Entity>(e: T): T {
    this.entities.push(e);
    this.group.add(e.object);
    return e;
  }

  spawnItem(id: number, count: number, x: number, y: number, z: number,
            vel?: [number, number, number], durability?: number, pickupDelay = 0.5): ItemEntity {
    const e = new ItemEntity(id, count, x, y, z, durability, pickupDelay);
    if (vel) { e.body.vel[0] = vel[0]; e.body.vel[1] = vel[1]; e.body.vel[2] = vel[2]; }
    else {
      e.body.vel[0] = (Math.random() - 0.5) * 3;
      e.body.vel[1] = 3 + Math.random() * 2;
      e.body.vel[2] = (Math.random() - 0.5) * 3;
    }
    return this.add(e);
  }

  /** Spawn a batch of drops at a block centre. */
  dropAt(x: number, y: number, z: number, drops: { id: number; count: number; durability?: number }[]): void {
    for (const d of drops) if (d.count > 0) this.spawnItem(d.id, d.count, x, y, z, undefined, d.durability);
  }

  fixedUpdate(dt: number): void {
    const g = this.game;
    for (const e of this.entities) {
      const b = e.body;
      if (!g.world.getChunk(Math.floor(b.pos[0]) >> 4, Math.floor(b.pos[2]) >> 4)) { e.dead = true; continue; }
      e.update(dt, g);
    }
    this.removeDead();
  }

  tick(): void {
    const g = this.game, p = g.player;
    if (!p.dead) {
      const px = p.pos[0], py = p.pos[1] + 0.9, pz = p.pos[2];
      for (const e of this.entities) {
        if (!(e instanceof ItemEntity) || e.dead || e.age < e.pickupDelay) continue;
        const dx = e.body.pos[0] - px, dy = e.body.pos[1] + 0.125 - py, dz = e.body.pos[2] - pz;
        if (dx * dx + dy * dy + dz * dz > 1.5 * 1.5) continue;
        const left = p.inventory.add(e.id, e.count, e.durability);
        if (left < e.count) g.onPickup();
        e.count = left;
        if (left <= 0) e.dead = true;
      }
    }
    this.mergeTimer += 0.05;
    if (this.mergeTimer >= 1) { this.mergeTimer = 0; this.mergeItems(); }
    this.despawnFar();
    if (this.spawningEnabled) {
      this.grazerTimer += 0.05;
      if (this.grazerTimer >= 2) { this.grazerTimer = 0; this.trySpawnGrazer(); }
      this.lurkerTimer += 0.05;
      if (this.lurkerTimer >= 1) { this.lurkerTimer = 0; this.trySpawnLurker(); }
    }
    this.removeDead();
  }

  mobs(): Mob[] {
    return this.entities.filter((e): e is Mob => e instanceof Mob);
  }

  private despawnFar(): void {
    const p = this.game.player.pos;
    for (const e of this.entities) {
      if (!(e instanceof Mob)) continue;
      const d = Math.hypot(e.body.pos[0] - p[0], e.body.pos[2] - p[2]);
      if (d > (e.hostile ? 64 : 96)) e.dead = true;
    }
  }

  /** Random column 24–48 blocks from the player in a meshed chunk; returns [x, z] or null. */
  private randomColumn(): [number, number] | null {
    const p = this.game.player.pos;
    const a = Math.random() * Math.PI * 2, d = 24 + Math.random() * 24;
    const x = Math.floor(p[0] + Math.cos(a) * d), z = Math.floor(p[2] + Math.sin(a) * d);
    const c = this.game.world.getChunk(x >> 4, z >> 4);
    if (!c || c.state !== ChunkState.Meshed) return null;
    return [x, z];
  }

  private surfaceY(x: number, z: number): number {
    const c = this.game.world.getChunk(x >> 4, z >> 4)!;
    return c.heightMap[((z & 15) << 4) | (x & 15)];
  }

  private trySpawnGrazer(): void {
    const g = this.game;
    if (g.sky.daylight < 0.5) return;
    if (this.mobs().filter((m) => !m.hostile).length >= MOB_CAP) return;
    const col = this.randomColumn();
    if (!col) return;
    const [x, z] = col, w = g.world;
    const y = this.surfaceY(x, z);
    if (w.getBlock(x, y, z) !== B.GRASS) return;
    if (w.getBlock(x, y + 1, z) !== B.AIR || w.getBlock(x, y + 2, z) !== B.AIR) return;
    if ((w.getLight(x, y + 1, z) >> 4) < 10) return;
    const n = Math.random() < 0.4 ? 2 : 1;
    for (let i = 0; i < n; i++) this.add(new Grazer(x + 0.5 + i * 0.3, y + 1, z + 0.5));
  }

  private trySpawnLurker(): void {
    const g = this.game, w = g.world, p = g.player;
    if (p.creative) return;
    if (this.mobs().filter((m) => m.hostile).length >= MOB_CAP) return;
    const col = this.randomColumn();
    if (!col) return;
    const [x, z] = col;
    let y: number;
    if (Math.random() < 0.5) y = this.surfaceY(x, z) + 1;
    else {
      // a random air cell with a solid floor within ±16 y of the player (caves)
      y = Math.floor(p.pos[1]) + Math.floor(Math.random() * 33) - 16;
      let found = false;
      for (let k = 0; k < 16 && y > 1; k++, y--) {
        if (w.getBlock(x, y, z) === B.AIR && SOLID[w.getBlock(x, y - 1, z)]) { found = true; break; }
      }
      if (!found) return;
    }
    if (y < 1 || y > 124) return;
    if (!SOLID[w.getBlock(x, y - 1, z)]) return;
    for (let k = 0; k < 3; k++) if (w.getBlock(x, y + k, z) !== B.AIR) return;
    const l = w.getLight(x, y, z);
    if ((l & 15) > 4) return;
    if (!((l >> 4) <= 4 || g.sky.daylight < 0.35)) return;
    const dx = x + 0.5 - p.pos[0], dz = z + 0.5 - p.pos[2], dy = y - p.pos[1];
    if (dx * dx + dy * dy + dz * dz < 24 * 24) return;
    this.add(new Lurker(x + 0.5, y, z + 0.5));
  }

  /** Nearest living mob hit by a ray within maxDist. */
  raycastMob(o: number[], d: number[], maxDist: number): { mob: Mob; dist: number } | null {
    let best: { mob: Mob; dist: number } | null = null;
    for (const e of this.entities) {
      if (!(e instanceof Mob) || !e.alive) continue;
      const b = e.body;
      const t = rayAABB(o, d, [b.pos[0] - b.halfW, b.pos[1], b.pos[2] - b.halfW], [b.pos[0] + b.halfW, b.pos[1] + b.height, b.pos[2] + b.halfW]);
      if (t !== null && t <= maxDist && (!best || t < best.dist)) best = { mob: e, dist: t };
    }
    return best;
  }

  /** Does any living mob overlap the block cell? */
  mobInBlock(x: number, y: number, z: number): boolean {
    for (const e of this.entities) {
      if (!(e instanceof Mob) || !e.alive) continue;
      const b = e.body;
      if (b.pos[0] - b.halfW < x + 1 && b.pos[0] + b.halfW > x && b.pos[1] < y + 1 && b.pos[1] + b.height > y &&
          b.pos[2] - b.halfW < z + 1 && b.pos[2] + b.halfW > z) return true;
    }
    return false;
  }

  private mergeItems(): void {
    const items = this.entities.filter((e): e is ItemEntity => e instanceof ItemEntity && !e.dead && e.durability === undefined);
    for (let i = 0; i < items.length; i++) {
      const a = items[i];
      if (a.dead) continue;
      const max = maxStackOf(a.id);
      for (let j = i + 1; j < items.length; j++) {
        const b = items[j];
        if (b.dead || b.id !== a.id || a.count >= max) continue;
        const dx = a.body.pos[0] - b.body.pos[0], dy = a.body.pos[1] - b.body.pos[1], dz = a.body.pos[2] - b.body.pos[2];
        if (dx * dx + dy * dy + dz * dz > 0.25) continue;
        const n = Math.min(max - a.count, b.count);
        a.count += n; b.count -= n;
        if (b.count <= 0) b.dead = true;
      }
    }
  }

  render(dt: number): void {
    for (const e of this.entities) e.render(dt, this.game);
  }

  private removeDead(): void {
    for (let i = this.entities.length - 1; i >= 0; i--) {
      const e = this.entities[i];
      if (e.dead) { this.group.remove(e.object); e.dispose(); this.entities.splice(i, 1); }
    }
  }

  get count(): number { return this.entities.length; }

  dispose(): void {
    for (const e of this.entities) { this.group.remove(e.object); e.dispose(); }
    this.entities.length = 0;
    this.group.parent?.remove(this.group);
    disposeItemGeometries();
  }
}
