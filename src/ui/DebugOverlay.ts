import type { Game } from '../Game';
import { BIOME_NAMES } from '../world/generation/TerrainGenerator';
import { BLOCKS } from '../world/blocks';
import { ChunkState } from '../world/Chunk';
import { el } from './dom';

export class DebugOverlay {
  private root: HTMLDivElement;
  private timer = 0;
  visible = false;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'debug', undefined, parent);
    this.root.style.display = 'none';
  }

  toggle(): void {
    this.visible = !this.visible;
    this.root.style.display = this.visible ? '' : 'none';
    this.timer = 1;
  }

  update(g: Game, dt: number): void {
    if (!this.visible) return;
    this.timer += dt;
    if (this.timer < 0.25) return;
    this.timer = 0;
    const p = g.player, w = g.world;
    const [x, y, z] = p.pos;
    const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
    const dx = -Math.sin(p.yaw), dz = -Math.cos(p.yaw);
    const facing = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'East (+X)' : 'West (-X)') : (dz < 0 ? 'North (-Z)' : 'South (+Z)');
    const h = w.gen.height(bx, bz);
    const biome = BIOME_NAMES[w.gen.biome(bx, bz, h)];
    const l = w.getLight(bx, Math.floor(y + 0.1), bz);
    const t = g.controller.target;
    let meshed = 0;
    for (const c of w.chunks.values()) if (c.state === ChunkState.Meshed) meshed++;
    const info = g.renderer.renderer.info;
    const tod = g.timeOfDay;
    const hours = Math.floor(((tod * 24) + 6) % 24), mins = Math.floor(((tod * 24 * 60) + 360) % 60);
    const lines = [
      `Blockhaven  ${Math.round(g.loop.fps)} fps`,
      `XYZ: ${x.toFixed(2)} / ${y.toFixed(2)} / ${z.toFixed(2)}`,
      `Block: ${bx} ${by} ${bz}`,
      `Chunk: ${bx >> 4} ${bz >> 4}  (in ${bx & 15} ${bz & 15})`,
      `Facing: ${facing}  yaw ${(p.yaw * 180 / Math.PI).toFixed(1)}  pitch ${(p.pitch * 180 / Math.PI).toFixed(1)}`,
      `Biome: ${biome}`,
      `Light: sky ${l >> 4}, block ${l & 15}`,
      `Target: ${t ? `${BLOCKS[g.controller.targetId]?.displayName ?? '?'} @ ${t.x} ${t.y} ${t.z}` : '-'}`,
      `Chunks: ${w.chunks.size} loaded, ${meshed} meshed, gen queue ${w.genQueueLength}`,
      `Draw calls: ${info.render.calls}  triangles: ${info.render.triangles}`,
      `Geometries: ${info.memory.geometries}  textures: ${info.memory.textures}`,
      `Entities: ${g.entities.count}`,
      `Time: ${tod.toFixed(3)} (${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')})  daylight ${g.sky.daylight.toFixed(2)}`,
      `Last relight: ${w.lastRelightMs.toFixed(1)} ms`,
      `Mode: ${p.mode}${p.flying ? ' (flying)' : ''}`,
      `Seed: ${g.meta.seed}`,
    ];
    this.root.innerHTML = '';
    for (const line of lines) { el('span', '', line, this.root); this.root.appendChild(document.createElement('br')); }
  }

  dispose(): void { this.root.remove(); }
}
