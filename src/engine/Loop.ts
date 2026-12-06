import { PHYSICS_HZ, TICKS_PER_SECOND } from '../config';

export interface LoopHandlers {
  /** Called once per rendered frame before fixed steps (discrete input handling). */
  preFrame(dt: number): void;
  fixedUpdate(dt: number): void;
  tick(): void;
  frame(dt: number): void;
  isPaused(): boolean;
}

const STEP = 1 / PHYSICS_HZ;
const STEPS_PER_TICK = PHYSICS_HZ / TICKS_PER_SECOND;

export class Loop {
  private last = 0;
  private acc = 0;
  private fixedCount = 0;
  private raf = 0;
  running = false;
  /** Last frame times for FPS. */
  fps = 0;
  private fpsFrames = 0;
  private fpsTime = 0;

  constructor(private h: LoopHandlers) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  private frame = (now: number): void => {
    if (!this.running) return;
    const rawDt = (now - this.last) / 1000;
    const dt = Math.min(Math.max(rawDt, 0), 0.1);
    this.last = now;
    this.fpsFrames++; this.fpsTime += rawDt;
    if (this.fpsTime >= 1) { this.fps = this.fpsFrames / this.fpsTime; this.fpsFrames = 0; this.fpsTime = 0; }
    if (!this.h.isPaused()) {
      this.h.preFrame(dt);
      this.acc += dt;
      let steps = 0;
      while (this.acc >= STEP && steps < 5) {
        this.h.fixedUpdate(STEP);
        this.fixedCount++;
        if (this.fixedCount % STEPS_PER_TICK === 0) this.h.tick();
        this.acc -= STEP; steps++;
      }
      if (steps === 5) this.acc = 0;
    } else {
      this.acc = 0;
    }
    this.h.frame(dt);
    this.raf = requestAnimationFrame(this.frame);
  };
}
