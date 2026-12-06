// M2 placeholder: full sky light everywhere. Replaced by the real implementation in M5.
import type { Chunk } from './Chunk';
import type { World } from './World';

export function columnSkyLight(c: Chunk): void { c.light.fill(0xf0); }
export function floodLightChunk(_w: World, _c: Chunk): void { /* M5 */ }
export function relightRegion(_w: World, _cx: number, _cz: number): void { /* M5 */ }
