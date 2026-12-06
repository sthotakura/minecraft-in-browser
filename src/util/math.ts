export type Vec3 = [number, number, number];

export interface AABB {
  minX: number; minY: number; minZ: number;
  maxX: number; maxY: number; maxZ: number;
}

export function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function vec3(x = 0, y = 0, z = 0): Vec3 {
  return [x, y, z];
}

export function v3len(v: Vec3): number {
  return Math.hypot(v[0], v[1], v[2]);
}

export function v3normalize(v: Vec3): Vec3 {
  const l = v3len(v);
  if (l > 0) { v[0] /= l; v[1] /= l; v[2] /= l; }
  return v;
}

export function aabbIntersects(a: AABB, b: AABB): boolean {
  return a.minX < b.maxX && a.maxX > b.minX &&
         a.minY < b.maxY && a.maxY > b.minY &&
         a.minZ < b.maxZ && a.maxZ > b.minZ;
}

export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}
