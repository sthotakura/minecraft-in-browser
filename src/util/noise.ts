import { createNoise2D, createNoise3D, NoiseFunction2D, NoiseFunction3D } from 'simplex-noise';
import { mulberry32 } from './rng';

export function fbm2(n: NoiseFunction2D, x: number, z: number, oct: number, gain = 0.5, lac = 2): number {
  let amp = 1, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) { sum += amp * n(x * freq, z * freq); norm += amp; amp *= gain; freq *= lac; }
  return sum / norm;
}

export function fbm3(n: NoiseFunction3D, x: number, y: number, z: number, oct: number, gain = 0.5, lac = 2): number {
  let amp = 1, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) { sum += amp * n(x * freq, y * freq, z * freq); norm += amp; amp *= gain; freq *= lac; }
  return sum / norm;
}

export class NoiseFields {
  readonly continental: NoiseFunction2D;
  readonly mountain: NoiseFunction2D;
  readonly detail: NoiseFunction2D;
  readonly temperature: NoiseFunction2D;
  readonly moisture: NoiseFunction2D;
  readonly caveA: NoiseFunction3D;
  readonly caveB: NoiseFunction3D;
  readonly cavern: NoiseFunction3D;

  constructor(seed: number) {
    const r = (k: number) => mulberry32((seed + k) >>> 0);
    this.continental = createNoise2D(r(1));
    this.mountain = createNoise2D(r(2));
    this.detail = createNoise2D(r(3));
    this.temperature = createNoise2D(r(4));
    this.moisture = createNoise2D(r(5));
    this.caveA = createNoise3D(r(6));
    this.caveB = createNoise3D(r(7));
    this.cavern = createNoise3D(r(8));
  }
}
