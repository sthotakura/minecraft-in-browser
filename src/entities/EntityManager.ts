import * as THREE from 'three';
import type { Game } from '../Game';
import { maxStackOf } from '../world/items';
import { Entity } from './Entity';
import { ItemEntity, disposeItemGeometries } from './ItemEntity';

export class EntityManager {
  readonly entities: Entity[] = [];
  readonly group = new THREE.Group();
  private mergeTimer = 0;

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
    this.removeDead();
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
