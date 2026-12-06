import {
  MAX_AIR, MAX_HEALTH, MAX_HUNGER, PLAYER_EYE, PLAYER_HEIGHT, PLAYER_SNEAK_HEIGHT, PLAYER_WIDTH,
} from '../config';
import { Inventory } from '../gameplay/Inventory';
import type { Slot } from '../world/items';
import { Body, makeBody } from './physics';

export type GameMode = 'survival' | 'creative';

export interface PlayerSave {
  pos: [number, number, number];
  yaw: number;
  pitch: number;
  vel?: [number, number, number];
  health: number;
  hunger: number;
  air: number;
  inventory: Slot[];
  selected: number;
  flying: boolean;
}

export class Player {
  readonly body: Body;
  yaw = 0;
  pitch = 0;
  mode: GameMode;
  flying = false;
  sprinting = false;
  sneaking = false;
  inWater = false;
  headInWater = false;
  health = MAX_HEALTH;
  hunger = MAX_HUNGER;
  air = MAX_AIR;
  readonly inventory = new Inventory();
  selected = 0;
  fallStartY = 0;
  jumpCooldown = 0;
  walkDist = 0;
  eyeHeight = PLAYER_EYE;
  dead = false;
  invulnerable = 0;
  /** Seconds since last damage (for HUD flash). */
  hurtTime = 10;
  eatCooldown = 0;

  constructor(mode: GameMode, x: number, y: number, z: number) {
    this.mode = mode;
    this.body = makeBody(x, y, z, PLAYER_WIDTH / 2, PLAYER_HEIGHT);
    this.fallStartY = y;
  }

  get creative(): boolean { return this.mode === 'creative'; }

  get pos(): [number, number, number] { return this.body.pos; }

  eyePos(): [number, number, number] {
    return [this.body.pos[0], this.body.pos[1] + this.eyeHeight, this.body.pos[2]];
  }

  lookDir(): [number, number, number] {
    const cp = Math.cos(this.pitch);
    return [-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp];
  }

  heldSlot(): Slot { return this.inventory.slots[this.selected]; }

  /** Body height for the current stance. */
  stanceHeight(): number { return this.sneaking ? PLAYER_SNEAK_HEIGHT : PLAYER_HEIGHT; }

  serialize(): PlayerSave {
    const b = this.body;
    return {
      pos: [b.pos[0], b.pos[1], b.pos[2]], yaw: this.yaw, pitch: this.pitch, vel: [b.vel[0], b.vel[1], b.vel[2]],
      health: this.health, hunger: this.hunger, air: this.air,
      inventory: this.inventory.serialize(), selected: this.selected, flying: this.flying,
    };
  }

  load(s: PlayerSave): void {
    this.body.pos[0] = s.pos[0]; this.body.pos[1] = s.pos[1]; this.body.pos[2] = s.pos[2];
    this.body.vel[0] = this.body.vel[1] = this.body.vel[2] = 0;
    this.yaw = s.yaw; this.pitch = s.pitch;
    this.health = s.health; this.hunger = s.hunger; this.air = s.air;
    this.inventory.deserialize(s.inventory);
    this.selected = s.selected ?? 0;
    this.flying = !!s.flying && this.creative;
    this.fallStartY = s.pos[1];
  }
}
