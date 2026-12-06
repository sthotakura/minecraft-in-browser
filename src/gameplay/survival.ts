// Hunger, regeneration, drowning and damage rules. Pure logic over a small state interface.
import { MAX_AIR, MAX_HEALTH, MAX_HUNGER } from '../config';

export interface SurvivalState {
  health: number;
  hunger: number;
  air: number;
  sprinting: boolean;
  headInWater: boolean;
  invulnerable: number;
  creative: boolean;
  dead: boolean;
}

export class SurvivalTimers {
  hunger = 0;
  regen = 0;
  starve = 0;
  drown = 0;
  void = 0;
}

export const TICK = 0.05;

/** One 20 Hz tick. Calls `damage` for drowning/void damage. */
export function tickSurvival(s: SurvivalState, t: SurvivalTimers, y: number, damage: (n: number, kind: string) => void): void {
  if (s.invulnerable > 0) s.invulnerable = Math.max(0, s.invulnerable - TICK);
  if (s.creative || s.dead) { s.air = MAX_AIR; return; }
  // hunger drains 1 point every 40 s (20 s while sprinting)
  t.hunger += TICK * (s.sprinting ? 2 : 1);
  if (t.hunger >= 40) { t.hunger -= 40; s.hunger = Math.max(0, s.hunger - 1); }
  // regen / starvation
  if (s.hunger >= 18 && s.health < MAX_HEALTH) {
    t.regen += TICK;
    if (t.regen >= 4) { t.regen = 0; s.health = Math.min(MAX_HEALTH, s.health + 1); }
  } else t.regen = 0;
  if (s.hunger === 0) {
    t.starve += TICK;
    if (t.starve >= 4) { t.starve = 0; if (s.health > 1) s.health -= 1; }
  } else t.starve = 0;
  // drowning
  if (s.headInWater) {
    s.air = Math.max(0, s.air - TICK);
    if (s.air <= 0) {
      t.drown += TICK;
      if (t.drown >= 0.5) { t.drown = 0; damage(1, 'drown'); }
    }
  } else {
    t.drown = 0;
    s.air = Math.min(MAX_AIR, s.air + 5 * TICK);
  }
  // void
  if (y < -20) {
    t.void += TICK;
    if (t.void >= 0.25) { t.void = 0; damage(1, 'void'); }
  }
}

/** Apply damage respecting invulnerability. Returns true if it landed. */
export function applyDamage(s: SurvivalState, amount: number, ignoreInvuln = false): boolean {
  if (s.creative || s.dead || amount <= 0) return false;
  if (s.invulnerable > 0 && !ignoreInvuln) return false;
  s.health = Math.max(0, s.health - amount);
  s.invulnerable = 0.5;
  if (s.health <= 0) s.dead = true;
  return true;
}

export function eatFood(s: SurvivalState, food: number): boolean {
  if (s.creative || s.hunger >= MAX_HUNGER) return false;
  s.hunger = Math.min(MAX_HUNGER, s.hunger + food);
  return true;
}
