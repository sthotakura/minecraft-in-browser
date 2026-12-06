import { BLOCKS } from '../world/blocks';
import { ITEMS } from '../world/items';
import { getAtlasCanvas } from '../render/textures';
import { tileIndex } from '../render/atlasLayout';

const cache = new Map<number, string>();

function drawTile(ctx: CanvasRenderingContext2D, atlas: HTMLCanvasElement, name: string): void {
  const i = tileIndex(name);
  ctx.drawImage(atlas, (i & 15) * 16, (i >> 4) * 16, 16, 16, 0, 0, 16, 16);
}

/** 32×32 icon data-URL for an item id (cached). */
export function getIcon(id: number): string {
  const hit = cache.get(id);
  if (hit) return hit;
  const atlas = getAtlasCanvas();
  const c = document.createElement('canvas');
  c.width = 32; c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const item = ITEMS[id];
  const block = item?.blockId !== undefined ? BLOCKS[item.blockId] : undefined;
  if (block && (block.render === 'opaque' || block.render === 'cutout' || block.render === 'translucent')) {
    ctx.setTransform(1, 0.5, -1, 0.5, 16, 0);
    drawTile(ctx, atlas, block.tex.top);
    ctx.setTransform(1, 0.5, 0, 1, 0, 8);
    drawTile(ctx, atlas, block.tex.side);
    ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(0, 0, 16, 16);
    ctx.setTransform(1, -0.5, 0, 1, 16, 16);
    drawTile(ctx, atlas, block.tex.front ?? block.tex.side);
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(0, 0, 16, 16);
  } else if (item) {
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    drawTile(ctx, atlas, block ? block.tex.side : item.icon);
  }
  const url = c.toDataURL();
  cache.set(id, url);
  return url;
}
