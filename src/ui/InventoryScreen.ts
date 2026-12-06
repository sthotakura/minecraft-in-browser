import type { Game } from '../Game';
import { makeStack } from '../gameplay/Inventory';
import { matchRecipe } from '../gameplay/crafting';
import { RECIPES } from '../gameplay/recipes';
import { COOK_TIME, FurnaceState, fuelValue } from '../gameplay/smelting';
import { ITEMS, Slot, allItemIds, maxStackOf } from '../world/items';
import { el } from './dom';
import { renderSlot } from './Hud';

export type ScreenMode = 'inventory' | 'table' | 'furnace' | 'creative';

interface SlotRef {
  el: HTMLDivElement;
  get(): Slot;
  set(s: Slot): void;
  kind: 'normal' | 'output' | 'palette';
  group: 'hotbar' | 'main' | 'craft' | 'furnace';
  paletteId?: number;
  /** Only these ids may be placed (furnace fuel etc.). */
  accepts?(id: number): boolean;
}

export class InventoryScreen {
  mode: ScreenMode | null = null;
  private root: HTMLDivElement | null = null;
  private refs: SlotRef[] = [];
  private outputRef: SlotRef | null = null;
  private craft: Slot[] = [];
  private craftW = 2;
  private cursorEl: HTMLDivElement;
  private tooltip: HTMLDivElement;
  private hovered: SlotRef | null = null;
  private mouse = { x: 0, y: 0 };
  /** Extra per-frame rendering for the current mode (furnace bars). */
  private onRefresh: (() => void) | null = null;
  furnacePos: [number, number, number] | null = null;

  constructor(private game: Game, private parent: HTMLElement) {
    this.cursorEl = el('div', 'slot cursor-stack', undefined, parent);
    this.cursorEl.style.display = 'none';
    this.tooltip = el('div', 'tooltip', undefined, parent);
    this.tooltip.style.display = 'none';
    window.addEventListener('mousemove', this.onMouseMove);
  }

  get isOpen(): boolean { return this.mode !== null; }

  private get inv() { return this.game.player.inventory; }

  private onMouseMove = (e: MouseEvent): void => {
    this.mouse.x = e.clientX; this.mouse.y = e.clientY;
    if (!this.isOpen) return;
    this.cursorEl.style.left = `${e.clientX}px`;
    this.cursorEl.style.top = `${e.clientY}px`;
    this.tooltip.style.left = `${e.clientX + 14}px`;
    this.tooltip.style.top = `${e.clientY - 28}px`;
  };

  open(mode: ScreenMode, furnacePos?: [number, number, number]): void {
    if (this.isOpen) this.close();
    this.mode = mode;
    this.furnacePos = furnacePos ?? null;
    this.refs = [];
    this.outputRef = null;
    this.onRefresh = null;
    this.craftW = mode === 'table' ? 3 : 2;
    this.craft = new Array(this.craftW * this.craftW).fill(null);
    const root = el('div', 'inv-screen', undefined, this.parent);
    root.addEventListener('mousedown', (e) => { if (e.target === root) this.close(true); });
    this.root = root;
    const panel = el('div', 'inv-panel', undefined, root);
    panel.addEventListener('mousedown', (e) => e.stopPropagation());

    if (mode === 'creative') this.buildCreative(panel);
    else if (mode === 'furnace') this.buildFurnace(panel);
    else this.buildCrafting(panel);

    if (mode !== 'creative') {
      el('div', 'inv-title', 'Inventory', panel);
      const main = el('div', 'inv-grid', undefined, panel);
      for (let i = 9; i < 36; i++) this.invSlot(main, i, 'main');
      el('div', 'inv-gap', undefined, panel);
    }
    const hot = el('div', 'inv-grid', undefined, panel);
    for (let i = 0; i < 9; i++) this.invSlot(hot, i, 'hotbar');
    this.cursorEl.style.left = `${this.mouse.x}px`;
    this.cursorEl.style.top = `${this.mouse.y}px`;
    this.parent.appendChild(this.cursorEl);
    this.parent.appendChild(this.tooltip);
    this.refresh();
  }

  private buildCrafting(panel: HTMLElement): void {
    el('div', 'inv-title', this.mode === 'table' ? 'Crafting Table' : 'Crafting', panel);
    const row = el('div', 'inv-row', undefined, panel);
    row.style.justifyContent = 'center';
    const grid = el('div', 'craft-grid', undefined, row);
    grid.style.gridTemplateColumns = `repeat(${this.craftW}, 40px)`;
    for (let i = 0; i < this.craft.length; i++) {
      this.addRef(grid, { get: () => this.craft[i], set: (s) => { this.craft[i] = s; }, kind: 'normal', group: 'craft' });
    }
    el('div', 'arrow', '→', row);
    this.outputRef = this.addRef(row, { get: () => this.craftResult(), set: () => {}, kind: 'output', group: 'craft' });
  }

  private buildCreative(panel: HTMLElement): void {
    el('div', 'inv-title', 'Creative Inventory', panel);
    const pal = el('div', 'palette', undefined, panel);
    for (const id of allItemIds()) {
      const stack = makeStack(id, maxStackOf(id));
      this.addRef(pal, { get: () => stack, set: () => {}, kind: 'palette', group: 'main', paletteId: id });
    }
    el('div', 'inv-gap', undefined, panel);
  }

  private furnace(): FurnaceState | undefined {
    const p = this.furnacePos;
    return p ? this.game.world.getBlockEntity(p[0], p[1], p[2]) : undefined;
  }

  private furnaceRef(key: 'input' | 'fuel' | 'output'): Omit<SlotRef, 'el'> {
    return {
      get: () => this.furnace()?.[key] ?? null,
      set: (s) => {
        const f = this.furnace();
        if (!f) return;
        f[key] = s && s.count > 0 ? s : null;
        const p = this.furnacePos!;
        this.game.world.markUnsaved(p[0], p[2]);
      },
      kind: key === 'output' ? 'output' : 'normal',
      group: 'furnace',
      accepts: key === 'fuel' ? (id) => fuelValue(id) > 0 : key === 'output' ? () => false : undefined,
    };
  }

  private buildFurnace(panel: HTMLElement): void {
    el('div', 'inv-title', 'Furnace', panel);
    const row = el('div', 'inv-row', undefined, panel);
    row.style.justifyContent = 'center';
    const col = el('div', 'furnace-col', undefined, row);
    this.addRef(col, this.furnaceRef('input'));
    const flame = el('div', 'flame', undefined, col);
    const flameFill = el('div', 'flame-fill', undefined, flame);
    this.addRef(col, this.furnaceRef('fuel'));
    const arrow = el('div', 'progress-arrow', undefined, row);
    const arrowFill = el('div', 'progress-fill', undefined, arrow);
    this.outputRef = this.addRef(row, this.furnaceRef('output'));
    this.onRefresh = () => {
      const f = this.furnace();
      if (!f) { this.close(false); return; }
      const fl = f.burnTotal > 0 ? f.burnLeft / f.burnTotal : 0;
      flameFill.style.height = `${Math.round(fl * 100)}%`;
      arrowFill.style.width = `${Math.round((f.cook / COOK_TIME) * 100)}%`;
    };
  }

  private invSlot(parent: HTMLElement, i: number, group: 'hotbar' | 'main'): void {
    this.addRef(parent, { get: () => this.inv.slots[i], set: (s) => { this.inv.slots[i] = s; this.inv.changed(); }, kind: 'normal', group });
  }

  private addRef(parent: HTMLElement, r: Omit<SlotRef, 'el'>): SlotRef {
    const div = el('div', 'slot', undefined, parent);
    const ref: SlotRef = { ...r, el: div };
    div.addEventListener('mousedown', (e) => {
      e.preventDefault(); e.stopPropagation();
      this.click(ref, e.button, e.shiftKey);
      this.refresh();
    });
    div.addEventListener('mouseenter', () => { this.hovered = ref; this.updateTooltip(); });
    div.addEventListener('mouseleave', () => { if (this.hovered === ref) { this.hovered = null; this.updateTooltip(); } });
    this.refs.push(ref);
    return ref;
  }

  private craftResult(): Slot {
    const rec = matchRecipe(this.craft.map((s) => s?.id ?? 0), this.craftW, RECIPES);
    return rec ? makeStack(rec.result.id, rec.result.count) : null;
  }

  private consumeCraft(): void {
    for (let i = 0; i < this.craft.length; i++) {
      const s = this.craft[i];
      if (s) { s.count--; if (s.count <= 0) this.craft[i] = null; }
    }
  }

  private click(ref: SlotRef, button: number, shift: boolean): void {
    const inv = this.inv;
    if (button !== 0 && button !== 2) return;

    if (ref.kind === 'palette') {
      const id = ref.paletteId!;
      if (inv.cursor) { inv.cursor = null; return; }
      if (shift) { inv.add(id, maxStackOf(id)); return; }
      inv.cursor = makeStack(id, button === 2 ? 1 : maxStackOf(id));
      return;
    }

    if (ref.kind === 'output') {
      if (this.mode === 'furnace') { this.takeFurnaceOutput(ref, shift); return; }
      const res = this.craftResult();
      if (!res) return;
      if (shift) {
        for (let n = 0; n < 64; n++) {
          const r = this.craftResult();
          if (!r || inv.canFit(r.id, r.count) < r.count) break;
          inv.add(r.id, r.count, r.durability);
          this.consumeCraft();
        }
        this.game.onCraft();
        return;
      }
      const c = inv.cursor;
      if (!c) { inv.cursor = res; this.consumeCraft(); this.game.onCraft(); }
      else if (c.id === res.id && c.count + res.count <= maxStackOf(c.id)) { c.count += res.count; this.consumeCraft(); this.game.onCraft(); }
      return;
    }

    const s = ref.get();
    if (shift && button === 0) {
      if (!s) return;
      if (ref.group === 'craft' || ref.group === 'furnace') {
        const left = inv.add(s.id, s.count, s.durability);
        ref.set(left > 0 ? { ...s, count: left } : null);
      } else {
        // hotbar <-> main
        const targets = ref.group === 'hotbar' ? range(9, 36) : range(0, 9);
        ref.set(null);
        const left = this.moveInto(s, targets);
        if (left) ref.set(left);
      }
      return;
    }

    const c = inv.cursor;
    if (c && ref.accepts && !ref.accepts(c.id)) return;
    if (button === 0) {
      if (!c) { if (s) { inv.cursor = s; ref.set(null); } return; }
      if (s && s.id === c.id && maxStackOf(c.id) > 1) {
        const n = Math.min(maxStackOf(c.id) - s.count, c.count);
        s.count += n; c.count -= n;
        ref.set(s);
        if (c.count <= 0) inv.cursor = null;
        return;
      }
      ref.set(c); inv.cursor = s;
      return;
    }
    // right click
    if (!c) {
      if (!s) return;
      const half = Math.ceil(s.count / 2);
      inv.cursor = { ...s, count: half };
      const rest = s.count - half;
      ref.set(rest > 0 ? { ...s, count: rest } : null);
      return;
    }
    if (!s) { ref.set({ ...c, count: 1 }); c.count--; }
    else if (s.id === c.id && s.count < maxStackOf(s.id)) { s.count++; c.count--; ref.set(s); }
    else return;
    if (c.count <= 0) inv.cursor = null;
  }

  /** Merge then fill empty slots among `targets`. Returns what didn't fit. */
  private moveInto(s: NonNullable<Slot>, targets: number[]): Slot {
    const inv = this.inv, max = maxStackOf(s.id);
    let left = s.count;
    if (max > 1) for (const i of targets) {
      const t = inv.slots[i];
      if (t && t.id === s.id && t.count < max) { const n = Math.min(max - t.count, left); t.count += n; left -= n; if (!left) break; }
    }
    for (const i of targets) {
      if (!left) break;
      if (!inv.slots[i]) { inv.slots[i] = { ...s, count: left }; left = 0; }
    }
    inv.changed();
    return left ? { ...s, count: left } : null;
  }

  private takeFurnaceOutput(ref: SlotRef, shift: boolean): void {
    const s = ref.get();
    if (!s) return;
    const inv = this.inv;
    if (shift) {
      const left = inv.add(s.id, s.count);
      ref.set(left > 0 ? { ...s, count: left } : null);
      return;
    }
    const c = inv.cursor;
    if (!c) { inv.cursor = { ...s }; ref.set(null); return; }
    if (c.id !== s.id) return;
    const n = Math.min(maxStackOf(c.id) - c.count, s.count);
    c.count += n;
    ref.set(s.count - n > 0 ? { ...s, count: s.count - n } : null);
  }

  /** Re-render slot contents (cheap: each slot caches its last key). */
  refresh(): void {
    if (!this.isOpen) return;
    for (const r of this.refs) renderSlot(r.el, r.get());
    const c = this.inv.cursor;
    renderSlot(this.cursorEl, c);
    this.cursorEl.style.display = c ? '' : 'none';
    this.onRefresh?.();
    this.updateTooltip();
  }

  private updateTooltip(): void {
    const s = this.hovered?.get();
    if (!s || this.inv.cursor) { this.tooltip.style.display = 'none'; return; }
    const item = ITEMS[s.id];
    if (!item) return;
    const key = `${s.id}:${s.durability ?? ''}`;
    if (this.tooltip.dataset.key !== key) {
      this.tooltip.dataset.key = key;
      this.tooltip.innerHTML = '';
      el('div', '', item.displayName, this.tooltip);
      if (item.tool && s.durability !== undefined) el('div', 'sub', `Durability: ${s.durability} / ${item.tool.durability}`, this.tooltip);
    }
    this.tooltip.style.display = '';
  }

  /** Close, returning grid items and the cursor stack to the inventory (overflow is dropped). */
  close(relock = false): void {
    if (!this.isOpen) return;
    const leftovers: NonNullable<Slot>[] = [];
    const give = (s: Slot) => {
      if (!s) return;
      const left = this.inv.add(s.id, s.count, s.durability);
      if (left > 0) leftovers.push({ ...s, count: left });
    };
    for (const s of this.craft) give(s);
    this.craft = [];
    give(this.inv.cursor);
    this.inv.cursor = null;
    if (leftovers.length) this.game.dropAtFeet(leftovers);
    this.root?.remove();
    this.root = null;
    this.mode = null;
    this.refs = [];
    this.hovered = null;
    this.onRefresh = null;
    this.cursorEl.style.display = 'none';
    this.tooltip.style.display = 'none';
    this.game.onScreenClosed(relock);
  }

  dispose(): void {
    this.close();
    window.removeEventListener('mousemove', this.onMouseMove);
    this.cursorEl.remove();
    this.tooltip.remove();
  }
}

function range(a: number, b: number): number[] {
  const r: number[] = [];
  for (let i = a; i < b; i++) r.push(i);
  return r;
}
