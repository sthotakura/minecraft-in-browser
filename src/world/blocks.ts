import { B, I } from './ids';

export type RenderType = 'none' | 'opaque' | 'cutout' | 'translucent' | 'cross';
export type ToolType = 'pickaxe' | 'axe' | 'shovel' | 'sword' | null;

export interface BlockDef {
  id: number;
  name: string;
  displayName: string;
  tex: { top: string; bottom: string; side: string; front?: string };
  render: RenderType;
  solid: boolean;
  opaque: boolean;
  hardness: number;
  tool: ToolType;
  minTier: number;
  drops: (rng: () => number) => { id: number; count: number }[];
  light: number;
  lightFilter: number;
  replaceable: boolean;
  needsSupport: boolean;
  targetable: boolean;
}

type Opts = Partial<Omit<BlockDef, 'id' | 'name' | 'displayName' | 'tex'>> & {
  tex?: string | BlockDef['tex'];
};

export const BLOCKS: BlockDef[] = [];

function def(id: number, name: string, displayName: string, o: Opts = {}): void {
  const t = o.tex ?? name;
  const tex = typeof t === 'string' ? { top: t, bottom: t, side: t } : t;
  const render = o.render ?? 'opaque';
  const self = [{ id, count: 1 }];
  BLOCKS[id] = {
    id, name, displayName, tex, render,
    solid: o.solid ?? true,
    opaque: o.opaque ?? render === 'opaque',
    hardness: o.hardness ?? 1,
    tool: o.tool ?? null,
    minTier: o.minTier ?? 0,
    drops: o.drops ?? (() => self),
    light: o.light ?? 0,
    lightFilter: o.lightFilter ?? 0,
    replaceable: o.replaceable ?? false,
    needsSupport: o.needsSupport ?? false,
    targetable: o.targetable ?? true,
  };
}

const nothing = () => [];
const one = (id: number) => { const r = [{ id, count: 1 }]; return () => r; };

def(B.AIR, 'air', 'Air', { render: 'none', solid: false, opaque: false, hardness: 0, drops: nothing, replaceable: true, targetable: false, tex: 'stone' });
def(B.STONE, 'stone', 'Stone', { hardness: 1.5, tool: 'pickaxe', minTier: 1, drops: one(B.COBBLESTONE) });
def(B.GRASS, 'grass', 'Grass Block', { tex: { top: 'grass_top', bottom: 'dirt', side: 'grass_side' }, hardness: 0.6, tool: 'shovel', drops: one(B.DIRT) });
def(B.DIRT, 'dirt', 'Dirt', { hardness: 0.5, tool: 'shovel' });
def(B.COBBLESTONE, 'cobblestone', 'Cobblestone', { hardness: 2.0, tool: 'pickaxe', minTier: 1 });
def(B.PLANKS, 'planks', 'Planks', { hardness: 2.0, tool: 'axe' });
def(B.LOG, 'log', 'Log', { tex: { top: 'log_top', bottom: 'log_top', side: 'log_side' }, hardness: 2.0, tool: 'axe' });
def(B.LEAVES, 'leaves', 'Leaves', {
  render: 'cutout', opaque: false, hardness: 0.2, lightFilter: 1,
  drops: (rng) => (rng() < 0.05 ? [{ id: I.APPLE, count: 1 }] : []),
});
def(B.SAND, 'sand', 'Sand', { hardness: 0.5, tool: 'shovel' });
def(B.GRAVEL, 'gravel', 'Gravel', { hardness: 0.6, tool: 'shovel' });
def(B.WATER, 'water', 'Water', { render: 'translucent', solid: false, opaque: false, hardness: -1, drops: nothing, targetable: false, replaceable: true, lightFilter: 2 });
def(B.GLASS, 'glass', 'Glass', { render: 'cutout', opaque: false, hardness: 0.3, drops: nothing });
def(B.COAL_ORE, 'coal_ore', 'Coal Ore', { hardness: 3.0, tool: 'pickaxe', minTier: 1, drops: one(I.COAL) });
def(B.IRON_ORE, 'iron_ore', 'Iron Ore', { hardness: 3.0, tool: 'pickaxe', minTier: 2 });
def(B.GOLD_ORE, 'gold_ore', 'Gold Ore', { hardness: 3.0, tool: 'pickaxe', minTier: 3 });
def(B.CRYSTAL_ORE, 'crystal_ore', 'Crystal Ore', { hardness: 3.0, tool: 'pickaxe', minTier: 3, drops: one(I.CRYSTAL) });
def(B.BEDROCK, 'bedrock', 'Bedrock', { hardness: -1, drops: nothing });
def(B.CRAFTING_TABLE, 'crafting_table', 'Crafting Table', { tex: { top: 'table_top', bottom: 'planks', side: 'table_side' }, hardness: 2.5, tool: 'axe' });
def(B.FURNACE, 'furnace', 'Furnace', { tex: { top: 'furnace_top', bottom: 'furnace_top', side: 'furnace_side', front: 'furnace_front' }, hardness: 3.5, tool: 'pickaxe', minTier: 1 });
def(B.TORCH, 'torch', 'Torch', { render: 'cross', solid: false, opaque: false, hardness: 0, light: 14, needsSupport: true });
def(B.SNOW_GRASS, 'snow_grass', 'Snowy Grass', { tex: { top: 'snow', bottom: 'dirt', side: 'snow_side' }, hardness: 0.6, tool: 'shovel', drops: one(B.DIRT) });
def(B.CACTUS, 'cactus', 'Cactus', { tex: { top: 'cactus_top', bottom: 'cactus_top', side: 'cactus_side' }, hardness: 0.4 });
def(B.SANDSTONE, 'sandstone', 'Sandstone', { tex: { top: 'sandstone_top', bottom: 'sandstone_top', side: 'sandstone_side' }, hardness: 0.8, tool: 'pickaxe', minTier: 1 });
def(B.TALL_GRASS, 'tall_grass', 'Tall Grass', { render: 'cross', solid: false, opaque: false, hardness: 0, drops: nothing, replaceable: true, needsSupport: true });
def(B.FLOWER_RED, 'flower_red', 'Red Flower', { render: 'cross', solid: false, opaque: false, hardness: 0, needsSupport: true });
def(B.FLOWER_YELLOW, 'flower_yellow', 'Yellow Flower', { render: 'cross', solid: false, opaque: false, hardness: 0, needsSupport: true });
def(B.BRICKS, 'bricks', 'Bricks', { hardness: 2.0, tool: 'pickaxe', minTier: 1 });
def(B.STONE_BRICKS, 'stone_bricks', 'Stone Bricks', { hardness: 1.5, tool: 'pickaxe', minTier: 1 });
def(B.WOOL, 'wool', 'Wool', { hardness: 0.8 });
def(B.IRON_BLOCK, 'iron_block', 'Block of Iron', { hardness: 5.0, tool: 'pickaxe', minTier: 2 });
def(B.LAMP, 'lamp', 'Lamp', { hardness: 0.3, light: 15 });

export const BLOCK_COUNT = BLOCKS.length;

export const SOLID = new Uint8Array(256);
export const OPAQUE = new Uint8Array(256);
export const LIGHT_FILTER = new Uint8Array(256);
export const LIGHT_EMIT = new Uint8Array(256);
export const TARGETABLE = new Uint8Array(256);
/** 0 none, 1 opaque, 2 cutout, 3 translucent, 4 cross */
export const RENDER = new Uint8Array(256);
export const RENDER_CODE: Record<RenderType, number> = { none: 0, opaque: 1, cutout: 2, translucent: 3, cross: 4 };

for (const b of BLOCKS) {
  SOLID[b.id] = b.solid ? 1 : 0;
  OPAQUE[b.id] = b.opaque ? 1 : 0;
  LIGHT_FILTER[b.id] = b.lightFilter;
  LIGHT_EMIT[b.id] = b.light;
  TARGETABLE[b.id] = b.targetable ? 1 : 0;
  RENDER[b.id] = RENDER_CODE[b.render];
}

export const isSolid = (id: number) => SOLID[id] === 1;
export const isOpaque = (id: number) => OPAQUE[id] === 1;
export const isTargetable = (id: number) => TARGETABLE[id] === 1;
export const lightFilter = (id: number) => LIGHT_FILTER[id];
export const lightEmission = (id: number) => LIGHT_EMIT[id];
export const getBlock = (id: number): BlockDef => BLOCKS[id] ?? BLOCKS[0];
