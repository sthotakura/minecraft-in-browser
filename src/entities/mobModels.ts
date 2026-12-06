import * as THREE from 'three';

export interface MobModel {
  root: THREE.Group;
  /** Inner group that tips over on death. */
  body: THREE.Group;
  head: THREE.Group;
  legs: THREE.Group[];
  arms: THREE.Group[];
  /** Lit parts: material + base colour. */
  lit: { mat: THREE.MeshBasicMaterial; base: THREE.Color }[];
  geos: THREE.BufferGeometry[];
  mats: THREE.Material[];
}

function newModel(): MobModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  return { root, body, head: new THREE.Group(), legs: [], arms: [], lit: [], geos: [], mats: [] };
}

function box(m: MobModel, parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, color: number, lit = true): THREE.Mesh {
  const g = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshBasicMaterial({ color });
  const mesh = new THREE.Mesh(g, mat);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  m.geos.push(g); m.mats.push(mat);
  if (lit) m.lit.push({ mat, base: new THREE.Color(color) });
  return mesh;
}

/** A pivot group at (x, y, z) holding a box that hangs down from it by `len`. */
function limb(m: MobModel, parent: THREE.Object3D, w: number, len: number, d: number, x: number, y: number, z: number, color: number): THREE.Group {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  parent.add(pivot);
  box(m, pivot, w, len, d, 0, -len / 2, 0, color);
  return pivot;
}

/** Grazer: boxy woolly quadruped, faces +Z. Feet at y = 0. */
export function buildGrazer(): MobModel {
  const m = newModel();
  const wool = 0xe8dcc0, dark = 0x3a3a3e, amber = 0xf0a020;
  box(m, m.body, 0.9, 0.8, 1.3, 0, 0.9, 0, wool);
  // a lighter woolly top ridge for texture
  box(m, m.body, 0.7, 0.12, 1.1, 0, 1.36, 0, 0xf4ecd8);
  m.head.position.set(0, 1.15, 0.8);
  m.body.add(m.head);
  box(m, m.head, 0.6, 0.6, 0.6, 0, 0, 0.1, dark);
  box(m, m.head, 0.66, 0.2, 0.4, 0, 0.32, 0.0, wool); // wool tuft
  box(m, m.head, 0.1, 0.1, 0.04, -0.17, 0.06, 0.41, amber);
  box(m, m.head, 0.1, 0.1, 0.04, 0.17, 0.06, 0.41, amber);
  for (const [x, z] of [[-0.3, 0.45], [0.3, 0.45], [-0.3, -0.45], [0.3, -0.45]]) m.legs.push(limb(m, m.body, 0.25, 0.5, 0.25, x, 0.5, z, dark));
  return m;
}

/** Lurker: mossy humanoid with glowing eyes, faces +Z. Feet at y = 0. */
export function buildLurker(): MobModel {
  const m = newModel();
  const moss = 0x3f5a2c, bark = 0x5a4026, mossDark = 0x2d4220, glow = 0xfff2a0;
  m.legs.push(limb(m, m.body, 0.25, 0.75, 0.25, -0.13, 0.75, 0, bark));
  m.legs.push(limb(m, m.body, 0.25, 0.75, 0.25, 0.13, 0.75, 0, bark));
  box(m, m.body, 0.5, 0.75, 0.3, 0, 1.125, 0, moss);
  box(m, m.body, 0.52, 0.18, 0.32, 0, 0.84, 0, bark); // belt of bark
  const armL = limb(m, m.body, 0.25, 0.7, 0.25, -0.375, 1.45, 0, mossDark);
  const armR = limb(m, m.body, 0.25, 0.7, 0.25, 0.375, 1.45, 0, mossDark);
  m.arms.push(armL, armR);
  m.head.position.set(0, 1.75, 0);
  m.body.add(m.head);
  box(m, m.head, 0.5, 0.5, 0.5, 0, 0, 0, moss);
  box(m, m.head, 0.54, 0.14, 0.54, 0, 0.22, 0, mossDark); // mossy cap
  box(m, m.head, 0.1, 0.07, 0.04, -0.12, 0.02, 0.26, glow, false);
  box(m, m.head, 0.1, 0.07, 0.04, 0.12, 0.02, 0.26, glow, false);
  return m;
}

export function disposeModel(m: MobModel): void {
  for (const g of m.geos) g.dispose();
  for (const mat of m.mats) mat.dispose();
}
