import type { Settings } from '../settings';
import type { WorldMeta } from '../save/types';
import type { GameMode } from '../player/Player';
import { el } from './dom';

export type ScreenName = 'title' | 'worlds' | 'create' | 'loading' | 'pause' | 'settings' | 'death' | null;

function button(text: string, onClick: () => void, parent: HTMLElement, cls = ''): HTMLButtonElement {
  const b = el('button', `btn ${cls}`.trim(), text, parent);
  b.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
  return b;
}

function timeAgo(t: number): string {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString();
}

export class Menus {
  readonly root: HTMLDivElement;
  current: ScreenName = null;
  private progressFill: HTMLDivElement | null = null;
  private progressText: HTMLDivElement | null = null;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'menus', undefined, parent);
  }

  private screen(name: ScreenName, cls: string): HTMLDivElement {
    this.root.innerHTML = '';
    this.current = name;
    return el('div', `screen ${cls}`, undefined, this.root);
  }

  hide(): void {
    this.root.innerHTML = '';
    this.current = null;
  }

  showTitle(h: { onSingleplayer(): void; onSettings(): void }): void {
    const s = this.screen('title', 'title-bg');
    el('div', 'title', 'BLOCKHAVEN', s);
    el('div', 'subtitle', 'Dig. Build. Survive the night.', s);
    const p = el('div', 'panel', undefined, s);
    p.style.background = 'transparent'; p.style.border = 'none'; p.style.boxShadow = 'none';
    button('Singleplayer', h.onSingleplayer, p);
    button('Settings', h.onSettings, p);
  }

  showWorldList(worlds: WorldMeta[], h: { onPlay(id: string): void; onDelete(w: WorldMeta): void; onCreate(): void; onBack(): void }): void {
    const s = this.screen('worlds', 'title-bg');
    el('div', 'heading', 'Select World', s);
    const p = el('div', 'panel', undefined, s);
    const list = el('div', 'world-list', undefined, p);
    if (worlds.length === 0) el('div', 'empty-note', 'No worlds yet. Create one!', list);
    for (const w of worlds) {
      const item = el('div', 'world-item', undefined, list);
      const info = el('div', '', undefined, item);
      el('div', 'name', w.name, info);
      el('div', 'meta', `${w.mode === 'creative' ? 'Creative' : 'Survival'} · last played ${timeAgo(w.lastPlayed)}`, info);
      const btns = el('div', 'row', undefined, item);
      button('Play', () => h.onPlay(w.id), btns, 'small');
      button('Delete', () => h.onDelete(w), btns, 'small danger');
    }
    button('Create New World', h.onCreate, p);
    button('Back', h.onBack, p);
  }

  showCreate(h: { onCreate(name: string, seed: string, mode: GameMode): void; onBack(): void }): void {
    const s = this.screen('create', 'title-bg');
    el('div', 'heading', 'Create New World', s);
    const p = el('div', 'panel', undefined, s);
    const f1 = el('div', 'field', undefined, p);
    el('label', '', 'World name', f1);
    const name = el('input', 'input', undefined, f1);
    name.value = 'New World'; name.maxLength = 40;
    const f2 = el('div', 'field', undefined, p);
    el('label', '', 'Seed (leave blank for random)', f2);
    const seed = el('input', 'input', undefined, f2);
    seed.maxLength = 60;
    let mode: GameMode = 'survival';
    const modeBtn = button('Game Mode: Survival', () => {
      mode = mode === 'survival' ? 'creative' : 'survival';
      modeBtn.textContent = `Game Mode: ${mode === 'survival' ? 'Survival' : 'Creative'}`;
    }, p);
    const create = button('Create World', () => { create.disabled = true; h.onCreate(name.value, seed.value, mode); }, p);
    button('Cancel', h.onBack, p);
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') create.click(); });
    seed.addEventListener('keydown', (e) => { if (e.key === 'Enter') create.click(); });
    setTimeout(() => name.select(), 0);
  }

  showLoading(text: string): void {
    const s = this.screen('loading', 'title-bg');
    this.progressText = el('div', 'heading', text, s);
    const bar = el('div', 'loading-bar', undefined, s);
    this.progressFill = el('div', 'loading-fill', undefined, bar);
  }

  setProgress(f: number): void {
    if (this.current !== 'loading') return;
    const pct = Math.floor(f * 100);
    if (this.progressText) this.progressText.textContent = `Generating world… ${pct}%`;
    if (this.progressFill) this.progressFill.style.width = `${pct}%`;
  }

  showPause(h: { onResume(): void; onSettings(): void; onQuit(): void }): void {
    const s = this.screen('pause', 'dim');
    el('div', 'heading', 'Game Paused', s);
    const p = el('div', 'panel', undefined, s);
    button('Back to Game', h.onResume, p);
    button('Settings', h.onSettings, p);
    button('Save & Quit to Title', h.onQuit, p);
  }

  showDeath(h: { onRespawn(): void; onQuit(): void }): void {
    const s = this.screen('death', 'death');
    el('div', 'title', 'You died!', s).style.fontSize = '56px';
    const p = el('div', 'panel', undefined, s);
    p.style.background = 'transparent'; p.style.border = 'none'; p.style.boxShadow = 'none';
    button('Respawn', h.onRespawn, p);
    button('Save & Quit to Title', h.onQuit, p);
  }

  showSettings(st: Settings, h: { onChange(): void; onBack(): void }, inGame: boolean): void {
    const s = this.screen('settings', inGame ? 'dim' : 'title-bg');
    el('div', 'heading', 'Settings', s);
    const p = el('div', 'panel', undefined, s);
    const slider = (label: string, min: number, max: number, step: number, get: () => number, set: (v: number) => void, fmt: (v: number) => string) => {
      const f = el('div', 'field', undefined, p);
      const l = el('label', '', `${label}: ${fmt(get())}`, f);
      const inp = el('input', 'slider', undefined, f);
      inp.type = 'range'; inp.min = String(min); inp.max = String(max); inp.step = String(step); inp.value = String(get());
      inp.addEventListener('input', () => { set(+inp.value); l.textContent = `${label}: ${fmt(get())}`; h.onChange(); });
    };
    slider('Render distance', 2, 12, 1, () => st.renderDistance, (v) => { st.renderDistance = v; }, (v) => `${v} chunks`);
    slider('Field of view', 50, 110, 1, () => st.fov, (v) => { st.fov = v; }, (v) => `${v}°`);
    slider('Mouse sensitivity', 10, 300, 5, () => st.sensitivity, (v) => { st.sensitivity = v; }, (v) => `${v}%`);
    slider('Volume', 0, 100, 5, () => Math.round(st.volume * 100), (v) => { st.volume = v / 100; }, (v) => `${v}%`);
    const toggle = (label: string, get: () => boolean, set: (v: boolean) => void) => {
      const b = button(`${label}: ${get() ? 'ON' : 'OFF'}`, () => { set(!get()); b.textContent = `${label}: ${get() ? 'ON' : 'OFF'}`; h.onChange(); }, p);
    };
    toggle('Invert mouse Y', () => st.invertY, (v) => { st.invertY = v; });
    toggle('Show FPS', () => st.showFps, (v) => { st.showFps = v; });
    button('Done', h.onBack, p);
  }
}
