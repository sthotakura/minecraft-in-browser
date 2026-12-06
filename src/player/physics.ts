// AABB vs voxel collision. Pure, DOM-free.
export const EPS = 1e-6;

export type SolidFn = (x: number, y: number, z: number) => boolean;

export interface Body {
  pos: [number, number, number];   // feet centre
  vel: [number, number, number];
  halfW: number;
  height: number;
  onGround: boolean;
  hitWall: boolean;
}

export function makeBody(x: number, y: number, z: number, halfW: number, height: number): Body {
  return { pos: [x, y, z], vel: [0, 0, 0], halfW, height, onGround: false, hitWall: false };
}

function range(min: number, max: number): [number, number] {
  return [Math.floor(min + EPS), Math.floor(max - EPS)];
}

/** Move along one axis; check only the leading face layer of blocks. Returns true on collision. */
function sweepAxis(b: Body, axis: 0 | 1 | 2, delta: number, solid: SolidFn): boolean {
  if (delta === 0) return false;
  b.pos[axis] += delta;
  let [x0, x1] = range(b.pos[0] - b.halfW, b.pos[0] + b.halfW);
  let [y0, y1] = range(b.pos[1], b.pos[1] + b.height);
  let [z0, z1] = range(b.pos[2] - b.halfW, b.pos[2] + b.halfW);
  if (axis === 0) { if (delta > 0) x0 = x1; else x1 = x0; }
  if (axis === 1) { if (delta > 0) y0 = y1; else y1 = y0; }
  if (axis === 2) { if (delta > 0) z0 = z1; else z1 = z0; }
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
    if (!solid(x, y, z)) continue;
    if (axis === 0) b.pos[0] = delta > 0 ? x - b.halfW : x + 1 + b.halfW;
    if (axis === 1) b.pos[1] = delta > 0 ? y - b.height : y + 1;
    if (axis === 2) b.pos[2] = delta > 0 ? z - b.halfW : z + 1 + b.halfW;
    return true;
  }
  return false;
}

export function moveBody(b: Body, dt: number, solid: SolidFn): void {
  const maxD = Math.max(Math.abs(b.vel[0]), Math.abs(b.vel[1]), Math.abs(b.vel[2])) * dt;
  const steps = Math.max(1, Math.ceil(maxD / 0.4));
  const sdt = dt / steps;
  b.onGround = false; b.hitWall = false;
  for (let i = 0; i < steps; i++) {
    if (sweepAxis(b, 1, b.vel[1] * sdt, solid)) { if (b.vel[1] < 0) b.onGround = true; b.vel[1] = 0; }
    if (sweepAxis(b, 0, b.vel[0] * sdt, solid)) { b.vel[0] = 0; b.hitWall = true; }
    if (sweepAxis(b, 2, b.vel[2] * sdt, solid)) { b.vel[2] = 0; b.hitWall = true; }
  }
}

/** Does the body overlap any solid block? */
export function bodyCollides(b: Body, solid: SolidFn, heightOverride?: number): boolean {
  const h = heightOverride ?? b.height;
  const [x0, x1] = range(b.pos[0] - b.halfW, b.pos[0] + b.halfW);
  const [y0, y1] = range(b.pos[1], b.pos[1] + h);
  const [z0, z1] = range(b.pos[2] - b.halfW, b.pos[2] + b.halfW);
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) if (solid(x, y, z)) return true;
  return false;
}

/** Is there a solid block under any of the 4 bottom corners at (x, y - 0.05, z)? */
export function hasSupport(x: number, y: number, z: number, halfW: number, solid: SolidFn): boolean {
  const yy = Math.floor(y - 0.05);
  const w = halfW - 0.001;
  return solid(Math.floor(x - w), yy, Math.floor(z - w)) || solid(Math.floor(x + w), yy, Math.floor(z - w)) ||
         solid(Math.floor(x - w), yy, Math.floor(z + w)) || solid(Math.floor(x + w), yy, Math.floor(z + w));
}

export function bodyIntersectsBlock(b: Body, bx: number, by: number, bz: number): boolean {
  return b.pos[0] - b.halfW < bx + 1 && b.pos[0] + b.halfW > bx &&
         b.pos[1] < by + 1 && b.pos[1] + b.height > by &&
         b.pos[2] - b.halfW < bz + 1 && b.pos[2] + b.halfW > bz;
}
