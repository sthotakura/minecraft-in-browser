/** Keyboard/mouse state, pointer lock, double-tap detection. */
export class Input {
  readonly keys = new Set<string>();
  private pressed = new Set<string>();
  private doubleTapped = new Set<string>();
  private lastTap = new Map<string, number>();
  readonly mouse = [false, false, false];
  private clicks = [0, 0, 0];
  mouseDX = 0;
  mouseDY = 0;
  wheel = 0;
  locked = false;
  /** When true, game keys get preventDefault (in-game). */
  active = false;
  onLockChange: ((locked: boolean) => void) | null = null;
  onKeyDown: ((e: KeyboardEvent) => void) | null = null;
  onBlur: (() => void) | null = null;

  constructor(readonly canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => {
      if (this.active && ['Space', 'F1', 'F3', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (this.active && e.code === 'Slash') e.preventDefault();
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (!e.repeat) {
        this.pressed.add(e.code);
        const now = performance.now();
        const last = this.lastTap.get(e.code) ?? -1e9;
        if (now - last < 300) { this.doubleTapped.add(e.code); this.lastTap.set(e.code, -1e9); }
        else this.lastTap.set(e.code, now);
      }
      this.keys.add(e.code);
      this.onKeyDown?.(e);
    });
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    window.addEventListener('mousedown', (e) => {
      if (e.button === 1) e.preventDefault();
      if (!this.locked) return;
      if (e.button < 3) { this.mouse[e.button] = true; this.clicks[e.button]++; }
    });
    window.addEventListener('mouseup', (e) => { if (e.button < 3) this.mouse[e.button] = false; });
    window.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) return;
      this.mouseDX += e.movementX; this.mouseDY += e.movementY;
    });
    window.addEventListener('wheel', (e) => { if (this.locked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked) this.clearAll();
      this.onLockChange?.(this.locked);
    });
    window.addEventListener('blur', () => { this.clearAll(); this.onBlur?.(); });
  }

  /** Resolves false if the browser refused (e.g. the ~1 s cooldown after Esc). */
  requestLock(): Promise<boolean> {
    try {
      const r = this.canvas.requestPointerLock() as unknown;
      if (r && typeof (r as Promise<void>).then === 'function') return (r as Promise<void>).then(() => true, () => false);
    } catch { return Promise.resolve(false); }
    return Promise.resolve(true);
  }

  exitLock(): void {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  clearAll(): void {
    this.keys.clear(); this.pressed.clear(); this.doubleTapped.clear();
    this.mouse[0] = this.mouse[1] = this.mouse[2] = false;
    this.clicks = [0, 0, 0];
    this.mouseDX = this.mouseDY = 0; this.wheel = 0;
  }

  down(code: string): boolean { return this.keys.has(code); }

  /** True once per physical press. */
  consumePress(code: string): boolean {
    if (this.pressed.has(code)) { this.pressed.delete(code); return true; }
    return false;
  }

  consumeDoubleTap(code: string): boolean {
    if (this.doubleTapped.has(code)) { this.doubleTapped.delete(code); return true; }
    return false;
  }

  consumeClick(button: number): boolean {
    if (this.clicks[button] > 0) { this.clicks[button] = 0; return true; }
    return false;
  }

  consumeMouse(): [number, number] {
    const r: [number, number] = [this.mouseDX, this.mouseDY];
    this.mouseDX = this.mouseDY = 0;
    return r;
  }

  consumeWheel(): number { const w = this.wheel; this.wheel = 0; return w; }

  /** Drop stale one-shot events (call at end of each frame). */
  endFrame(): void {
    this.pressed.clear();
    this.doubleTapped.clear();
  }
}
