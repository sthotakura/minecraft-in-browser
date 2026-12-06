import * as THREE from 'three';

const MAX = 256;
const dummy = new THREE.Object3D();
const col = new THREE.Color();

/** Tiny coloured cubes for block-break debris (one InstancedMesh). */
export class Particles {
  private mesh: THREE.InstancedMesh;
  private pos = new Float32Array(MAX * 3);
  private vel = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private next = 0;

  constructor(scene: THREE.Scene) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = MAX;
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    for (let i = 0; i < MAX; i++) { this.mesh.setMatrixAt(i, dummy.matrix); this.mesh.setColorAt(i, col.setRGB(1, 1, 1)); }
    scene.add(this.mesh);
  }

  burst(x: number, y: number, z: number, rgb: [number, number, number], brightness: number): void {
    const n = 6 + Math.floor(Math.random() * 5);
    col.setRGB(rgb[0] / 255 * brightness, rgb[1] / 255 * brightness, rgb[2] / 255 * brightness);
    for (let k = 0; k < n; k++) {
      const i = this.next; this.next = (this.next + 1) % MAX;
      this.pos[i * 3] = x + 0.2 + Math.random() * 0.6;
      this.pos[i * 3 + 1] = y + 0.2 + Math.random() * 0.6;
      this.pos[i * 3 + 2] = z + 0.2 + Math.random() * 0.6;
      this.vel[i * 3] = (Math.random() - 0.5) * 3;
      this.vel[i * 3 + 1] = 1 + Math.random() * 3;
      this.vel[i * 3 + 2] = (Math.random() - 0.5) * 3;
      this.life[i] = 0.5;
      this.mesh.setColorAt(i, col);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number): void {
    let any = false;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= 20 * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      dummy.position.set(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
      dummy.scale.setScalar(this.life[i] > 0 ? 0.6 + this.life[i] : 0);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    }
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.parent?.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
