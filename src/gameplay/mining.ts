import type { BlockDef, ToolType } from '../world/blocks';
import { TIER_SPEED } from '../world/items';

export type ToolInfo = { type: ToolType; tier: number };

export function canHarvest(block: BlockDef, tool?: ToolInfo | null): boolean {
  if (block.hardness < 0) return false;
  const toolMatches = !!tool && tool.type === block.tool;
  const tier = toolMatches ? tool!.tier : 0;
  return block.minTier === 0 || (toolMatches && tier >= block.minTier);
}

/** Seconds to break `block` with `tool` (Infinity = unbreakable, 0 = instant). */
export function breakTime(block: BlockDef, tool?: ToolInfo | null): number {
  if (block.hardness < 0) return Infinity;
  if (block.hardness === 0) return 0;
  const toolMatches = !!tool && tool.type === block.tool;
  const tier = toolMatches ? tool!.tier : 0;
  const harvest = block.minTier === 0 || (toolMatches && tier >= block.minTier);
  const speed = toolMatches ? TIER_SPEED[tier] : 1;
  return block.hardness * (harvest ? 1.5 : 5) / speed;
}
