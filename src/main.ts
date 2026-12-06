import * as THREE from 'three';
import { Renderer } from './engine/Renderer';
import { Input } from './engine/Input';
import { Chunk } from './world/Chunk';
import { B } from './world/ids';
import { BLOCK_COUNT } from './world/blocks';
import { meshChunk } from './render/ChunkMesher';
import { buildGeometry } from './render/chunkGeometry';
import { createChunkMaterial } from './render/chunkMaterial';
import { getAtlasTexture } from './render/textures';

// M1: single test chunk + free-fly debug camera
const canvas = document.getElementById('game') as HTMLCanvasElement;
const r = new Renderer(canvas);
const input = new Input(canvas);
input.active = true;
const atlas = getAtlasTexture();
const matO = createChunkMaterial(atlas, false);
const matT = createChunkMaterial(atlas, true);

const chunk = new Chunk(0, 0);
for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
  chunk.set(x, 0, z, B.BEDROCK);
  for (let y = 1; y < 6; y++) chunk.set(x, y, z, B.STONE);
  for (let y = 6; y < 9; y++) chunk.set(x, y, z, B.DIRT);
  chunk.set(x, 9, z, B.GRASS);
}
let i = 0;
for (let id = 1; id < BLOCK_COUNT; id++) {
  if (id === B.WATER) continue;
  const x = (i % 7) * 2 + 1, z = Math.floor(i / 7) * 3 + 1;
  chunk.set(x, 10, z, id);
  i++;
}
for (let x = 10; x < 15; x++) for (let z = 10; z < 15; z++) chunk.set(x, 9, z, B.WATER);
chunk.light.fill(0xf0);
chunk.computeHeightMap();
const data = meshChunk([null, null, null, null, chunk, null, null, null, null]);
r.scene.add(new THREE.Mesh(buildGeometry(data.opaque), matO));
r.scene.add(new THREE.Mesh(buildGeometry(data.translucent), matT));
matO.uniforms.uFogNear.value = matT.uniforms.uFogNear.value = 200;
matO.uniforms.uFogFar.value = matT.uniforms.uFogFar.value = 300;

r.camera.position.set(8, 14, 24);
let yaw = 0, pitch = -0.3;
canvas.addEventListener('click', () => input.requestLock());
let last = performance.now();
function frame(now: number) {
  const dt = Math.min((now - last) / 1000, 0.1); last = now;
  const [mx, my] = input.consumeMouse();
  yaw -= mx * 0.0025; pitch = Math.max(-1.55, Math.min(1.55, pitch - my * 0.0025));
  const f = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const rt = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const mv = new THREE.Vector3();
  if (input.down('KeyW')) mv.add(f); if (input.down('KeyS')) mv.sub(f);
  if (input.down('KeyD')) mv.add(rt); if (input.down('KeyA')) mv.sub(rt);
  if (input.down('Space')) mv.y += 1; if (input.down('ShiftLeft')) mv.y -= 1;
  r.camera.position.addScaledVector(mv, dt * 10);
  r.camera.rotation.set(pitch, yaw, 0);
  r.render();
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
(window as any).game = { renderer: r };
