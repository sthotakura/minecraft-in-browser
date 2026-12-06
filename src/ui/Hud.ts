import { MAX_AIR } from '../config';
import type { Player } from '../player/Player';
import { ITEMS, Slot } from '../world/items';
import { el } from './dom';
import { getIcon } from './icons';

const svg = (body: string) => `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 9 9' shape-rendering='crispEdges'>${body}</svg>`)}")`;
const HEART_PATH = 'M1 1h3v1h1V1h3v1h1v3H8v1H7v1H6v1H3V7H2V6H1V5H0V2h1z';
const HEART_LEFT = 'M1 1h3v1h0.5v6H3V7H2V6H1V5H0V2h1z';
const HUNGER_PATH = 'M3 0h3v1h1v3H6v1H5v2h1v1H5v1H3V7H2V5H1V4H0V2h1V1h2z';
const HUNGER_LEFT = 'M3 0h1.5v9H3V7H2V5H1V4H0V2h1V1h2z';
export const ICONS = {
  heartFull: svg(`<path d='${HEART_PATH}' fill='#2a0a0a'/><path d='${HEART_PATH}' fill='#d8232a' transform='translate(0.5 0.5) scale(0.89)'/>`),
  heartHalf: svg(`<path d='${HEART_PATH}' fill='#2a0a0a'/><path d='${HEART_PATH}' fill='#4a2222' transform='translate(0.5 0.5) scale(0.89)'/><path d='${HEART_LEFT}' fill='#d8232a' transform='translate(0.5 0.5) scale(0.89)'/>`),
  heartEmpty: svg(`<path d='${HEART_PATH}' fill='#2a0a0a'/><path d='${HEART_PATH}' fill='#4a2222' transform='translate(0.5 0.5) scale(0.89)'/>`),
  foodFull: svg(`<path d='${HUNGER_PATH}' fill='#2a1a08'/><path d='${HUNGER_PATH}' fill='#c08040' transform='translate(0.5 0.5) scale(0.89)'/>`),
  foodHalf: svg(`<path d='${HUNGER_PATH}' fill='#2a1a08'/><path d='${HUNGER_PATH}' fill='#4a3a2a' transform='translate(0.5 0.5) scale(0.89)'/><path d='${HUNGER_LEFT}' fill='#c08040' transform='translate(0.5 0.5) scale(0.89)'/>`),
  foodEmpty: svg(`<path d='${HUNGER_PATH}' fill='#2a1a08'/><path d='${HUNGER_PATH}' fill='#4a3a2a' transform='translate(0.5 0.5) scale(0.89)'/>`),
  bubble: svg(`<circle cx='4.5' cy='4.5' r='3.6' fill='#2a5ac0' stroke='#cfe6ff' stroke-width='0.8'/><rect x='2.6' y='2.6' width='1.2' height='1.2' fill='#fff'/>`),
};

export function renderSlot(div: HTMLElement, s: Slot): void {
  const key = s ? `${s.id}:${s.count}:${s.durability ?? ''}` : '';
  if (div.dataset.key === key) return;
  div.dataset.key = key;
  div.innerHTML = '';
  if (!s) return;
  const img = el('img', 'icon', undefined, div);
  img.src = getIcon(s.id);
  img.draggable = false;
  if (s.count > 1) el('span', 'count', String(s.count), div);
  const tool = ITEMS[s.id]?.tool;
  if (tool && s.durability !== undefined && s.durability < tool.durability) {
    const bar = el('div', 'dura', undefined, div);
    const f = s.durability / tool.durability;
    const fill = el('div', 'dura-fill', undefined, bar);
    fill.style.width = `${Math.max(1, f * 100)}%`;
    fill.style.background = `hsl(${f * 120}, 90%, 45%)`;
  }
}

export class Hud {
  readonly root: HTMLDivElement;
  private hotbarSlots: HTMLDivElement[] = [];
  private hearts: HTMLDivElement[] = [];
  private food: HTMLDivElement[] = [];
  private bubbles: HTMLDivElement[] = [];
  private statusRow: HTMLDivElement;
  private airRow: HTMLDivElement;
  private toast: HTMLDivElement;
  private flash: HTMLDivElement;
  private water: HTMLDivElement;
  private saving: HTMLDivElement;
  private fps: HTMLDivElement;
  private hint: HTMLDivElement;
  private last = { inv: -1, sel: -1, health: -1, hunger: -1, air: -1, mode: '' };
  private toastTimer = 0;
  private flashTime = 10;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'hud', undefined, parent);
    this.water = el('div', 'hud-water', undefined, this.root);
    this.flash = el('div', 'hud-flash', undefined, this.root);
    el('div', 'crosshair', undefined, this.root);
    const bottom = el('div', 'hud-bottom', undefined, this.root);
    this.toast = el('div', 'hud-toast', undefined, bottom);
    this.airRow = el('div', 'hud-air', undefined, bottom);
    for (let i = 0; i < 10; i++) this.bubbles.push(el('div', 'hud-icon', undefined, this.airRow));
    this.statusRow = el('div', 'hud-status', undefined, bottom);
    const hearts = el('div', 'hud-hearts', undefined, this.statusRow);
    const food = el('div', 'hud-food', undefined, this.statusRow);
    for (let i = 0; i < 10; i++) this.hearts.push(el('div', 'hud-icon', undefined, hearts));
    for (let i = 0; i < 10; i++) this.food.push(el('div', 'hud-icon', undefined, food));
    const hotbar = el('div', 'hotbar', undefined, bottom);
    for (let i = 0; i < 9; i++) this.hotbarSlots.push(el('div', 'slot', undefined, hotbar));
    this.saving = el('div', 'hud-saving', 'Saving…', this.root);
    this.fps = el('div', 'hud-fps', '', this.root);
    this.hint = el('div', 'hud-hint', '', this.root);
  }

  setHint(text: string | null): void {
    const t = text ?? '';
    if (this.hint.textContent !== t) this.hint.textContent = t;
    this.hint.style.display = text ? '' : 'none';
  }

  set visible(v: boolean) { this.root.style.display = v ? '' : 'none'; }

  showToast(text: string): void {
    this.toast.textContent = text;
    this.toast.style.opacity = '1';
    this.toastTimer = 1.5;
  }

  damageFlash(): void { this.flashTime = 0; }

  setSaving(on: boolean): void { this.saving.style.opacity = on ? '1' : '0'; }

  setFps(text: string | null): void {
    this.fps.style.display = text === null ? 'none' : '';
    if (text !== null && this.fps.textContent !== text) this.fps.textContent = text;
  }

  update(p: Player, dt: number, underWater: boolean): void {
    const L = this.last;
    const inv = p.inventory;
    if (L.inv !== inv.version) {
      L.inv = inv.version;
      for (let i = 0; i < 9; i++) renderSlot(this.hotbarSlots[i], inv.slots[i]);
    }
    if (L.sel !== p.selected) {
      if (L.sel >= 0) this.hotbarSlots[L.sel].classList.remove('selected');
      this.hotbarSlots[p.selected].classList.add('selected');
      if (L.sel >= 0) {
        const s = inv.slots[p.selected];
        if (s) this.showToast(ITEMS[s.id]?.displayName ?? '');
      }
      L.sel = p.selected;
    }
    if (L.mode !== p.mode) {
      L.mode = p.mode;
      this.statusRow.style.visibility = p.creative ? 'hidden' : 'visible';
      L.air = -1;
    }
    const health = Math.ceil(p.health);
    if (L.health !== health) {
      L.health = health;
      for (let i = 0; i < 10; i++) {
        const v = health - i * 2;
        this.hearts[i].style.backgroundImage = v >= 2 ? ICONS.heartFull : v === 1 ? ICONS.heartHalf : ICONS.heartEmpty;
      }
    }
    const hunger = Math.ceil(p.hunger);
    if (L.hunger !== hunger) {
      L.hunger = hunger;
      for (let i = 0; i < 10; i++) {
        const v = hunger - i * 2;
        // hunger fills right-to-left
        this.food[9 - i].style.backgroundImage = v >= 2 ? ICONS.foodFull : v === 1 ? ICONS.foodHalf : ICONS.foodEmpty;
      }
    }
    const air = p.creative ? MAX_AIR : Math.ceil(p.air);
    if (L.air !== air) {
      L.air = air;
      this.airRow.style.visibility = air < MAX_AIR ? 'visible' : 'hidden';
      for (let i = 0; i < 10; i++) this.bubbles[9 - i].style.backgroundImage = i < air ? ICONS.bubble : 'none';
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toast.style.opacity = '0';
    }
    if (this.flashTime < 0.3) {
      this.flashTime += dt;
      this.flash.style.opacity = String(Math.max(0, 0.45 * (1 - this.flashTime / 0.3)));
    } else if (this.flash.style.opacity !== '0') this.flash.style.opacity = '0';
    const wv = underWater ? '1' : '0';
    if (this.water.style.opacity !== wv) this.water.style.opacity = wv;
  }

  dispose(): void { this.root.remove(); }
}
