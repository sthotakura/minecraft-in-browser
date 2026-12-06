import * as THREE from 'three';
import { Renderer } from './engine/Renderer';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const r = new Renderer(canvas);
const cube = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshNormalMaterial());
r.scene.add(cube);
r.camera.position.set(0, 0, 3);
function frame() {
  cube.rotation.x += 0.01; cube.rotation.y += 0.013;
  r.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
(window as any).game = { renderer: r };
