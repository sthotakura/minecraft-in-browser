import * as THREE from 'three';
import { GRAVITY } from '../config';
import type { Game } from '../Game';
import { Body, makeBody, moveBody } from '../player/physics';
import { SOLID } from '../world/blocks';
import { B, I } from '../world/ids';
import { Entity } from './Entity';
import { MobModel, buildGrazer, buildLurker, disposeModel } from './mobModels';

const RED = new THREE.Color(1, 0.35, 0.35);
const ORANGE = new THREE.Color(1, 0.6, 0.25);
const tmp = new THREE.Color();

export abstract class Mob extends Entity {
  abstract readonly hostile: boolean;
  readonly body: Body;
  readonly object: THREE.Group;
  protected model: MobModel;
  health: number;
  heading = Math.random() * Math.PI * 2;
  protected walkPhase = 0;
  protected hurtTimer = 0;
  protected invuln = 0;
  protected dying = -1;
  protected burning = false;
  protected aiTimer = 0;
  protected wanderDir: number | null = null;
  protected desiredSpeed = 0;
  protected lookYaw: number | null = null;

  constructor(model: MobModel, x: number, y: number, z: number, halfW: number, height: number, health: number) {
    super();
    this.model = model;
    this.object = model.root;
    this.body = makeBody(x, y, z, halfW, height);
    this.health = health;
    this.aiTimer = 1 + Math.random() * 3;
  }

  get alive(): boolean { return this.dying < 0 && !this.dead; }

  protected abstract think(dt: number, game: Game): void;
  abstract drops(): { id: number; count: number }[];

  hurt(amount: number, fromX: number, fromZ: number, game: Game): boolean {
    if (!this.alive || this.invuln > 0) return false;
    this.health -= amount;
    this.hurtTimer = 0.3;
    this.invuln = 0.5;
    const dx = this.body.pos[0] - fromX, dz = this.body.pos[2] - fromZ;
    const l = Math.hypot(dx, dz) || 1;
    this.body.vel[0] = (dx / l) * 6;
    this.body.vel[2] = (dz / l) * 6;
    this.body.vel[1] = 4;
    this.onHurt(fromX, fromZ);
    if (this.health <= 0) this.dying = 0;
    game.onMobHurt(this);
    return true;
  }

  protected onHurt(_fromX: number, _fromZ: number): void { /* */ }

  update(dt: number, game: Game): void {
    this.age += dt;
    const b = this.body;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.hurtTimer > 0) this.hurtTimer -= dt;
    if (this.dying >= 0) {
      this.dying += dt;
      b.vel[0] *= 0.8; b.vel[2] *= 0.8;
      b.vel[1] -= GRAVITY * dt;
      moveBody(b, dt, game.world.isSolidAt);
      if (this.dying >= 0.5) {
        this.dead = true;
        game.entities.dropAt(b.pos[0], b.pos[1] + 0.5, b.pos[2], this.drops());
      }
      return;
    }
    this.think(dt, game);
    // steer horizontal velocity (knockback decays naturally because accel is limited)
    const tx = Math.sin(this.heading) * this.desiredSpeed, tz = Math.cos(this.heading) * this.desiredSpeed;
    const k = Math.min(1, (b.onGround ? 10 : 2) * dt);
    if (this.hurtTimer <= 0.15) { b.vel[0] += (tx - b.vel[0]) * k; b.vel[2] += (tz - b.vel[2]) * k; }
    const fx = Math.floor(b.pos[0]), fz = Math.floor(b.pos[2]);
    const inWater = game.world.getBlock(fx, Math.floor(b.pos[1] + 0.3), fz) === B.WATER;
    if (inWater) { b.vel[1] += (2.0 - b.vel[1]) * Math.min(1, 4 * dt); }
    else b.vel[1] = Math.max(b.vel[1] - GRAVITY * dt, -50);
    const wasWall = b.hitWall;
    moveBody(b, dt, game.world.isSolidAt);
    if ((b.hitWall || wasWall) && b.onGround && this.desiredSpeed > 0) b.vel[1] = 8.5;
    const sp = Math.hypot(b.vel[0], b.vel[2]);
    if (sp > 0.1) this.walkPhase += sp * dt * 5;
  }

  render(dt: number, game: Game): void {
    const b = this.body, m = this.model;
    this.object.position.set(b.pos[0], b.pos[1], b.pos[2]);
    // smooth turn toward heading
    let d = this.heading - this.object.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.object.rotation.y += d * Math.min(1, dt * 8);
    const moving = Math.hypot(b.vel[0], b.vel[2]) > 0.2;
    const swing = moving ? Math.sin(this.walkPhase) * 0.6 : 0;
    m.legs.forEach((l, i) => { l.rotation.x = (i % 2 === 0 ? swing : -swing) * (i >= 2 ? -1 : 1); });
    this.animateArms(swing);
    // head looks toward the target yaw, relative to the body
    if (this.lookYaw !== null) {
      let hy = this.lookYaw - this.object.rotation.y;
      hy = Math.atan2(Math.sin(hy), Math.cos(hy));
      m.head.rotation.y = Math.max(-1, Math.min(1, hy));
    } else m.head.rotation.y *= 0.9;
    if (this.dying >= 0) m.body.rotation.z = Math.min(1, this.dying / 0.3) * (Math.PI / 2);
    const br = this.brightness(game, b.height * 0.8);
    for (const p of m.lit) {
      tmp.copy(p.base).multiplyScalar(br);
      if (this.hurtTimer > 0 || this.dying >= 0) tmp.multiply(RED);
      else if (this.burning && Math.random() < 0.5) tmp.copy(ORANGE).multiplyScalar(0.6 + Math.random() * 0.4);
      p.mat.color.copy(tmp);
    }
  }

  protected animateArms(_swing: number): void { /* */ }

  /** Pick a fresh random wander direction / idle period. */
  protected wander(dt: number, speed: number): void {
    this.aiTimer -= dt;
    if (this.aiTimer <= 0) {
      if (this.wanderDir === null && Math.random() < 0.7) { this.wanderDir = Math.random() * Math.PI * 2; }
      else this.wanderDir = null;
      this.aiTimer = 2 + Math.random() * 3;
    }
    if (this.wanderDir !== null) { this.heading = this.wanderDir; this.desiredSpeed = speed; }
    else this.desiredSpeed = 0;
  }

  /** Would walking along heading step into water or off a drop greater than 3 blocks? */
  protected dangerAhead(game: Game): boolean {
    const b = this.body, w = game.world;
    const ax = Math.floor(b.pos[0] + Math.sin(this.heading) * (b.halfW + 0.6));
    const az = Math.floor(b.pos[2] + Math.cos(this.heading) * (b.halfW + 0.6));
    let y = Math.floor(b.pos[1] + 1.1); // allow a 1-block step up
    while (y > b.pos[1] - 4 && !SOLID[w.getBlock(ax, y - 1, az)]) {
      if (w.getBlock(ax, y - 1, az) === B.WATER || w.getBlock(ax, y, az) === B.WATER) return true;
      y--;
    }
    if (w.getBlock(ax, y, az) === B.WATER) return true;
    return b.pos[1] - y > 3;
  }

  dispose(): void { disposeModel(this.model); }
}

export class Grazer extends Mob {
  readonly hostile = false;
  private fleeTimer = 0;
  private fleeFrom: [number, number] = [0, 0];

  constructor(x: number, y: number, z: number) {
    super(buildGrazer(), x, y, z, 0.45, 1.3, 8);
  }

  protected onHurt(fromX: number, fromZ: number): void {
    this.fleeTimer = 4;
    this.fleeFrom = [fromX, fromZ];
  }

  protected think(dt: number, game: Game): void {
    this.lookYaw = null;
    if (this.fleeTimer > 0) {
      this.fleeTimer -= dt;
      const p = game.player.pos;
      this.fleeFrom = [p[0], p[2]];
      this.heading = Math.atan2(this.body.pos[0] - this.fleeFrom[0], this.body.pos[2] - this.fleeFrom[1]);
      this.desiredSpeed = 3;
      if (this.dangerAhead(game)) this.heading += Math.PI / 2;
      return;
    }
    this.wander(dt, 1.4);
    if (this.desiredSpeed > 0 && this.dangerAhead(game)) { this.wanderDir = null; this.desiredSpeed = 0; this.aiTimer = 0.5 + Math.random(); }
  }

  drops() {
    const out: { id: number; count: number }[] = [{ id: I.RAW_MEAT, count: 1 + Math.floor(Math.random() * 2) }];
    const wool = Math.floor(Math.random() * 2);
    if (wool) out.push({ id: B.WOOL, count: wool });
    return out;
  }
}

export class Lurker extends Mob {
  readonly hostile = true;
  private attackCooldown = 0;
  private burnTimer = 0;
  chasing = false;

  constructor(x: number, y: number, z: number) {
    super(buildLurker(), x, y, z, 0.3, 1.95, 20);
  }

  protected think(dt: number, game: Game): void {
    const p = game.player, b = this.body;
    this.attackCooldown -= dt;
    const dx = p.pos[0] - b.pos[0], dz = p.pos[2] - b.pos[2], dy = p.pos[1] - b.pos[1];
    const dist = Math.hypot(dx, dz);
    this.chasing = !p.creative && !p.dead && dist < 16 && Math.abs(dy) < 16;
    if (this.chasing) {
      this.heading = Math.atan2(dx, dz);
      this.lookYaw = this.heading;
      this.desiredSpeed = dist > 1.0 ? 2.8 : 0;
      if (dist < 1.4 && Math.abs(dy) < 1.5 && this.attackCooldown <= 0) {
        this.attackCooldown = 1;
        game.damagePlayer(3, 'mob', [b.pos[0], b.pos[2]]);
      }
    } else {
      this.lookYaw = null;
      this.wander(dt, 1);
    }
    // burn in daylight
    const l = game.world.getLight(Math.floor(b.pos[0]), Math.floor(b.pos[1] + b.height - 0.2), Math.floor(b.pos[2]));
    this.burning = game.sky.daylight > 0.6 && (l >> 4) >= 14;
    if (this.burning) {
      this.burnTimer += dt;
      if (this.burnTimer >= 1) {
        this.burnTimer = 0;
        this.health -= 1;
        this.hurtTimer = 0.15;
        if (this.health <= 0 && this.dying < 0) this.dying = 0;
      }
    } else this.burnTimer = 0;
  }

  protected animateArms(swing: number): void {
    const m = this.model;
    m.arms[0].rotation.x = -Math.PI / 2 + swing * 0.3;
    m.arms[1].rotation.x = -Math.PI / 2 - swing * 0.3;
  }

  drops() {
    const n = Math.floor(Math.random() * 3);
    return n ? [{ id: I.COAL, count: n }] : [];
  }
}
