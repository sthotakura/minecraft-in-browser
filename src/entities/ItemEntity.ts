import * as THREE from 'three';
import type { Game } from '../Game';
import { makeBody, moveBody, Body } from '../player/physics';
import { FACE_UV, tileUV } from '../render/atlasLayout';
import { getAtlasTexture } from '../render/textures';
import { BLOCKS } from '../world/blocks';
import { ITEMS } from '../world/items';
import { GRAVITY } from '../config';
import { Entity } from './Entity';

const geoCache = new Map<number, THREE.BufferGeometry>();

function geometryFor(id: number): { geo: THREE.BufferGeometry; cube: boolean } {
  const item = ITEMS[id];
  const block = item?.blockId !== undefined ? BLOCKS[item.blockId] : undefined;
  const cube = !!block && block.render !== 'cross';
  let geo = geoCache.get(id);
  if (!geo) {
    if (cube && block) {
      geo = new THREE.BoxGeometry(0.25, 0.25, 0.25);
      const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
      for (let f = 0; f < 6; f++) {
        const o = (block.id * 7 + f) * 4;
        const u0 = FACE_UV[o], v0 = FACE_UV[o + 1], u1 = FACE_UV[o + 2], v1 = FACE_UV[o + 3];
        for (let k = 0; k < 4; k++) {
          const i = f * 4 + k;
          uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
        }
      }
    } else {
      geo = new THREE.PlaneGeometry(0.4, 0.4);
      const t = tileUV(block ? block.tex.side : (item?.icon ?? 'stick'));
      const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, t.u0 + uv.getX(i) * (t.u1 - t.u0), t.v0 + uv.getY(i) * (t.v1 - t.v0));
    }
    geoCache.set(id, geo);
  }
  return { geo, cube };
}

export function disposeItemGeometries(): void {
  for (const g of geoCache.values()) g.dispose();
  geoCache.clear();
}

export class ItemEntity extends Entity {
  readonly body: Body;
  readonly object: THREE.Mesh;
  private material: THREE.MeshBasicMaterial;
  private cube: boolean;
  private phase = Math.random() * Math.PI * 2;
  pickupDelay: number;

  constructor(public id: number, public count: number, x: number, y: number, z: number,
              public durability: number | undefined, pickupDelay = 0.5) {
    super();
    this.body = makeBody(x, y, z, 0.125, 0.25);
    this.pickupDelay = pickupDelay;
    const { geo, cube } = geometryFor(id);
    this.cube = cube;
    this.material = new THREE.MeshBasicMaterial({ map: getAtlasTexture(), alphaTest: 0.5, side: cube ? THREE.FrontSide : THREE.DoubleSide });
    this.object = new THREE.Mesh(geo, this.material);
  }

  update(dt: number, game: Game): void {
    const b = this.body;
    this.age += dt;
    b.vel[1] = Math.max(b.vel[1] - GRAVITY * dt, -40);
    moveBody(b, dt, game.world.isSolidAt);
    if (b.onGround) { b.vel[0] *= 0.6; b.vel[2] *= 0.6; }
    else { b.vel[0] *= 0.98; b.vel[2] *= 0.98; }
    if (this.age > 300) this.dead = true;
  }

  render(_dt: number, game: Game): void {
    const b = this.body;
    const bob = Math.sin(this.age * 2.5 + this.phase) * 0.05;
    this.object.position.set(b.pos[0], b.pos[1] + (this.cube ? 0.125 : 0.2) + 0.05 + bob, b.pos[2]);
    this.object.rotation.y = this.age * 1 + this.phase;
    this.material.color.setScalar(this.brightness(game));
  }

  dispose(): void {
    this.material.dispose();
  }
}
