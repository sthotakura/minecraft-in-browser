import * as THREE from 'three';

export class SelectionBox {
  private lines: THREE.LineSegments;
  private crack: THREE.Mesh;

  constructor(scene: THREE.Scene) {
    const g = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6 }));
    this.lines.visible = false;
    this.crack = new THREE.Mesh(new THREE.BoxGeometry(1.004, 1.004, 1.004),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false }));
    this.crack.visible = false;
    scene.add(this.lines, this.crack);
  }

  update(target: { x: number; y: number; z: number } | null, progress: number): void {
    if (!target) { this.lines.visible = false; this.crack.visible = false; return; }
    this.lines.visible = true;
    this.lines.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);
    if (progress > 0) {
      this.crack.visible = true;
      this.crack.position.copy(this.lines.position);
      (this.crack.material as THREE.MeshBasicMaterial).opacity = Math.min(1, progress) * 0.55;
    } else this.crack.visible = false;
  }

  dispose(): void {
    for (const o of [this.lines, this.crack]) {
      o.parent?.remove(o); o.geometry.dispose(); (o.material as THREE.Material).dispose();
    }
  }
}
