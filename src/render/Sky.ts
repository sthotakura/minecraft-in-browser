import * as THREE from 'three';
import { clamp, smoothstep } from '../util/math';

const NIGHT = new THREE.Color('#0b1026');
const DAY = new THREE.Color('#87b8ff');
const SUNSET = new THREE.Color('#f0905a');
const WATER_FOG = new THREE.Color('#1a3a7a');

export class Sky {
  readonly color = new THREE.Color();
  daylight = 1;
  private sun: THREE.Mesh;
  private moon: THREE.Mesh;
  private stars: THREE.Points;
  private group = new THREE.Group();

  constructor(private scene: THREE.Scene) {
    const mk = (color: number, size: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size),
        new THREE.MeshBasicMaterial({ color, fog: false, depthWrite: false, transparent: true }));
      m.renderOrder = -10;
      m.frustumCulled = false;
      return m;
    };
    this.sun = mk(0xfff4c8, 40);
    this.moon = mk(0xd8dce6, 28);
    const pts = new Float32Array(400 * 3);
    for (let i = 0; i < 400; i++) {
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      pts[i * 3] = r * Math.cos(th) * 350; pts[i * 3 + 1] = Math.abs(u) * 350 * (u < -0.2 ? -1 : 1); pts[i * 3 + 2] = r * Math.sin(th) * 350;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
    this.stars.renderOrder = -11;
    this.stars.frustumCulled = false;
    this.group.add(this.sun, this.moon, this.stars);
    scene.add(this.group);
  }

  /** Returns fog colour to use (may be the under-water colour). */
  update(timeOfDay: number, camera: THREE.Camera, underWater: boolean): THREE.Color {
    const a = timeOfDay * Math.PI * 2;
    const sunH = Math.sin(a);
    this.daylight = clamp(0.15 + 0.85 * smoothstep(-0.15, 0.25, sunH), 0.15, 1);
    this.color.copy(NIGHT).lerp(DAY, smoothstep(-0.2, 0.3, sunH));
    if (Math.abs(sunH) < 0.2) this.color.lerp(SUNSET, (1 - Math.abs(sunH) / 0.2) * 0.4);

    this.group.position.copy(camera.position);
    const dir = new THREE.Vector3(Math.cos(a), sunH, 0.2).normalize();
    this.sun.position.copy(dir).multiplyScalar(300);
    this.sun.lookAt(0, 0, 0);
    this.moon.position.copy(dir).multiplyScalar(-300);
    this.moon.lookAt(0, 0, 0);
    this.sun.visible = this.moon.visible = this.stars.visible = !underWater;
    (this.stars.material as THREE.PointsMaterial).opacity = clamp(1 - this.daylight * 1.3, 0, 1);
    const fog = underWater ? WATER_FOG : this.color;
    this.scene.background = fog;
    return fog;
  }

  dispose(): void {
    this.scene.remove(this.group);
    for (const o of [this.sun, this.moon]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    this.stars.geometry.dispose(); (this.stars.material as THREE.Material).dispose();
  }
}
