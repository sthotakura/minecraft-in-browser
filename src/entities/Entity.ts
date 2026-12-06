import * as THREE from 'three';
import type { Game } from '../Game';
import { Body } from '../player/physics';
import { lightCurve } from '../render/chunkMaterial';

export abstract class Entity {
  dead = false;
  age = 0;
  abstract readonly body: Body;
  abstract readonly object: THREE.Object3D;

  /** Fixed-step update (60 Hz). */
  abstract update(dt: number, game: Game): void;
  /** Per rendered frame: animation and visuals. */
  abstract render(dt: number, game: Game): void;
  abstract dispose(): void;

  /** Brightness at the entity's position, using the chunk shader's light curve. */
  brightness(game: Game, yOff = 0.2): number {
    const b = this.body;
    const l = game.world.getLight(Math.floor(b.pos[0]), Math.floor(b.pos[1] + yOff), Math.floor(b.pos[2]));
    const s = l >> 4, bl = l & 15;
    const sky = lightCurve(s / 15) * game.sky.daylight;
    const blk = bl > 0 ? lightCurve(bl / 15) : 0;
    return Math.max(sky, blk, 0.04);
  }

  centerY(): number { return this.body.pos[1] + this.body.height / 2; }
}
