import './ui/styles.css';
import { Renderer } from './engine/Renderer';
import { Input } from './engine/Input';
import { Game } from './Game';
import { loadSettings, saveSettings } from './settings';
import { Menus } from './ui/Menus';
import { SaveManager } from './save/SaveManager';
import type { WorldMeta } from './save/types';
import { sound } from './audio/Sound';

class App {
  readonly canvas = document.getElementById('game') as HTMLCanvasElement;
  readonly ui = document.getElementById('ui') as HTMLDivElement;
  readonly renderer = new Renderer(this.canvas);
  readonly input = new Input(this.canvas);
  readonly settings = loadSettings();
  readonly menus = new Menus(this.ui);
  readonly saves = new SaveManager();
  game: Game | null = null;
  /** Set when we release the pointer on purpose (inventory etc.), so the pause menu doesn't open. */
  expectingUnlock = false;
  private saveChain: Promise<void> = Promise.resolve();

  constructor() {
    this.input.onLockChange = (locked) => this.onLockChange(locked);
    const unlockAudio = () => sound.unlock();
    window.addEventListener('pointerdown', unlockAudio);
    window.addEventListener('keydown', unlockAudio);
    this.canvas.addEventListener('click', () => {
      const g = this.game;
      if (g && !g.loading && !this.menus.current && !g.uiOpen() && !g.player.dead && !this.input.locked) this.input.requestLock();
    });
    this.input.onBlur = () => { if (this.game && !this.game.loading && !this.menus.current && !this.game.uiOpen()) this.openPause(); };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && this.game) {
        this.input.clearAll();
        if (!this.menus.current && !this.game.loading && !this.game.player.dead) this.openPause();
        else void this.save();
      }
    });
    (window as unknown as { app: App }).app = this;
    // shadow the named-element global (the <canvas id="game">) until a game runs
    (window as unknown as { game: Game | null }).game = null;
    this.showTitle();
    this.renderIdle();
  }

  /** Keep the canvas cleared while no game runs. */
  private renderIdle = (): void => {
    if (!this.game) this.renderer.renderer.clear();
    requestAnimationFrame(this.renderIdle);
  };

  showTitle(): void {
    this.menus.showTitle({
      onSingleplayer: () => void this.showWorlds(),
      onSettings: () => this.showSettings(() => this.showTitle()),
    });
  }

  async showWorlds(): Promise<void> {
    let worlds: WorldMeta[] = [];
    try { worlds = await this.saves.listWorlds(); } catch (e) { console.error(e); }
    this.menus.showWorldList(worlds, {
      onPlay: (id) => void this.play(id),
      onDelete: async (w) => {
        if (!confirm(`Delete world "${w.name}"? This cannot be undone.`)) return;
        await this.saves.deleteWorld(w.id);
        void this.showWorlds();
      },
      onCreate: () => this.menus.showCreate({
        onCreate: async (name, seed, mode) => {
          const meta = await this.saves.createWorld(name, seed, mode);
          void this.play(meta.id);
        },
        onBack: () => void this.showWorlds(),
      }),
      onBack: () => this.showTitle(),
    });
  }

  showSettings(back: () => void): void {
    this.menus.showSettings(this.settings, {
      onChange: () => saveSettings(this.settings),
      onBack: back,
    }, !!this.game);
  }

  async play(id: string): Promise<void> {
    this.menus.showLoading('Generating world… 0%');
    const { meta, chunks } = await this.saves.loadWorld(id);
    const game = new Game(this.renderer, this.input, this.settings, this.ui, meta, {
      onProgress: (f) => this.menus.setProgress(f),
      onReady: () => { this.menus.hide(); },
      onAutosave: () => void this.save(),
      onDeath: () => this.showDeath(),
      releasePointer: () => { if (this.input.locked) { this.expectingUnlock = true; this.input.exitLock(); } },
    });
    game.world.savedChunks = chunks;
    this.game = game;
    this.input.active = true;
    (window as unknown as { game: Game }).game = game;
    this.ui.appendChild(this.menus.root); // keep menus above the HUD
    game.start();
  }

  private onLockChange(locked: boolean): void {
    const g = this.game;
    if (!g) return;
    if (locked) {
      if (this.menus.current === 'pause') { this.menus.hide(); g.paused = false; }
      return;
    }
    if (this.expectingUnlock) { this.expectingUnlock = false; return; }
    if (!g.loading && !this.menus.current && !g.player.dead && !g.uiOpen()) this.openPause();
  }

  openPause(): void {
    const g = this.game;
    if (!g) return;
    g.paused = true;
    this.input.exitLock();
    this.menus.showPause({
      onResume: () => { void this.input.requestLock().then((ok) => { if (ok && this.menus.current === 'pause' && this.input.locked) { this.menus.hide(); g.paused = false; } }); },
      onSettings: () => this.showSettings(() => this.openPause()),
      onQuit: () => void this.quit(),
    });
    void this.save();
  }

  showDeath(): void {
    const g = this.game;
    if (!g) return;
    g.paused = true;
    if (this.input.locked) { this.expectingUnlock = true; this.input.exitLock(); }
    this.menus.showDeath({
      onRespawn: () => { g.respawn(); this.menus.hide(); g.paused = false; void this.input.requestLock(); },
      onQuit: () => void this.quit(),
    });
  }

  save(): Promise<void> {
    const g = this.game;
    if (!g || g.loading) return this.saveChain;
    const meta = g.buildMeta();
    const chunks = g.world.collectUnsaved();
    g.hud.setSaving(true);
    const started = performance.now();
    this.saveChain = this.saveChain.then(() => this.saves.saveWorld(meta, chunks)).catch((e) => console.error('Save failed', e)).then(() => {
      setTimeout(() => g.hud.setSaving(false), Math.max(0, 600 - (performance.now() - started)));
    });
    return this.saveChain;
  }

  async quit(): Promise<void> {
    const g = this.game;
    if (!g) return;
    await this.save();
    g.dispose();
    this.game = null;
    (window as unknown as { game: Game | null }).game = null;
    this.input.active = false;
    this.input.exitLock();
    this.showTitle();
  }
}

new App();
