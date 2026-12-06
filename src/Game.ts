import * as THREE from 'three';
import { Renderer } from './engine/Renderer';
import { Input } from './engine/Input';
import { Loop } from './engine/Loop';
import { World } from './world/World';
import { ChunkRenderer } from './render/ChunkRenderer';
import { getAtlasTexture } from './render/textures';
import { Sky } from './render/Sky';
import { DEFAULT_RENDER_DISTANCE } from './config';

// M2: streaming world + free-fly camera
export class Game {
  readonly world: World;
  readonly chunkRenderer: ChunkRenderer;
  readonly sky: Sky;
  readonly loop: Loop;
  yaw = 0; pitch = -0.2;
  timeOfDay = 0.25;

  constructor(readonly renderer: Renderer, readonly input: Input, seed: number) {
    this.chunkRenderer = new ChunkRenderer(renderer.scene, getAtlasTexture());
    this.world = new World(seed, DEFAULT_RENDER_DISTANCE, this.chunkRenderer);
    this.sky = new Sky(renderer.scene);
    const [sx, sy, sz] = this.world.gen.findSpawn();
    renderer.camera.position.set(sx, sy + 20, sz);
    this.loop = new Loop({
      preFrame: () => {}, fixedUpdate: () => {}, tick: () => {}, isPaused: () => false,
      frame: (dt) => this.frame(dt),
    });
  }

  start(): void { this.loop.start(); }

  private frame(dt: number): void {
    const cam = this.renderer.camera;
    const [mx, my] = this.input.consumeMouse();
    this.yaw -= mx * 0.0025; this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch - my * 0.0025));
    const f = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const r = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const mv = new THREE.Vector3();
    const i = this.input;
    if (i.down('KeyW')) mv.add(f); if (i.down('KeyS')) mv.sub(f);
    if (i.down('KeyD')) mv.add(r); if (i.down('KeyA')) mv.sub(r);
    if (i.down('Space')) mv.y += 1; if (i.down('ShiftLeft')) mv.y -= 1;
    cam.position.addScaledVector(mv, dt * (i.down('KeyR') ? 60 : 20));
    cam.rotation.set(this.pitch, this.yaw, 0);
    this.world.stream(cam.position.x, cam.position.z);
    const fog = this.sky.update(this.timeOfDay, cam, false);
    const R = this.world.renderDistance;
    this.chunkRenderer.setUniforms(this.sky.daylight, fog, R * 16 * 0.55, R * 16 * 0.95);
    this.renderer.render();
    this.input.endFrame();
  }
}
