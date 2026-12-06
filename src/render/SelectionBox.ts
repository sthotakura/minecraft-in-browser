import * as THREE from 'three';
import { tileUV } from './atlasLayout';
import { getAtlasTexture } from './textures';

/** Outline of the targeted block plus a crack overlay showing break progress. */
export class SelectionBox {
  private lines: THREE.LineSegments;
  private crack: THREE.Mesh;
  private crackGeo: THREE.BoxGeometry;
  private baseUV: Float32Array;
  private stage = -1;

  constructor(scene: THREE.Scene) {
    const g = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6 }));
    this.lines.visible = false;
    this.crackGeo = new THREE.BoxGeometry(1.004, 1.004, 1.004);
    this.baseUV = (this.crackGeo.getAttribute('uv').array as Float32Array).slice();
    this.crack = new THREE.Mesh(this.crackGeo, new THREE.MeshBasicMaterial({
      map: getAtlasTexture(), transparent: true, depthWrite: false, alphaTest: 0.01,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }));
    this.crack.visible = false;
    scene.add(this.lines, this.crack);
  }

  private setStage(s: number): void {
    if (s === this.stage) return;
    this.stage = s;
    const t = tileUV(`crack_${s}`);
    const uv = this.crackGeo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, t.u0 + this.baseUV[i * 2] * (t.u1 - t.u0), t.v0 + this.baseUV[i * 2 + 1] * (t.v1 - t.v0));
    }
    uv.needsUpdate = true;
  }

  update(target: { x: number; y: number; z: number } | null, progress: number): void {
    if (!target) { this.lines.visible = false; this.crack.visible = false; return; }
    this.lines.visible = true;
    this.lines.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);
    if (progress > 0) {
      this.crack.visible = true;
      this.crack.position.copy(this.lines.position);
      this.setStage(Math.min(7, Math.floor(progress * 8)));
    } else this.crack.visible = false;
  }

  dispose(): void {
    for (const o of [this.lines, this.crack]) {
      o.parent?.remove(o); o.geometry.dispose(); (o.material as THREE.Material).dispose();
    }
  }
}
