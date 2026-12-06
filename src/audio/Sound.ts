// Procedural WebAudio sound effects. No audio assets.
import { BLOCKS } from '../world/blocks';
import { B } from '../world/ids';

type Material = 'stone' | 'dirt' | 'sand' | 'wood' | 'plant' | 'glass' | 'cloth';

function materialOf(id: number): Material {
  const b = BLOCKS[id];
  if (!b) return 'stone';
  if (id === B.GLASS) return 'glass';
  if (id === B.WOOL) return 'cloth';
  if (id === B.SAND || id === B.GRAVEL) return 'sand';
  if (b.render === 'cross' || id === B.LEAVES || id === B.CACTUS) return 'plant';
  if (b.tool === 'pickaxe') return 'stone';
  if (b.tool === 'axe') return 'wood';
  if (b.tool === 'shovel') return 'dirt';
  return 'stone';
}

const FREQ: Record<Material, number> = { stone: 2400, dirt: 500, sand: 1400, wood: 900, plant: 1800, glass: 4200, cloth: 700 };

class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  volume = 0.5;

  /** Create the AudioContext; call from a user gesture. */
  unlock(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
    } catch { return; }
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  private ready(): AudioContext | null {
    if (!this.ctx || !this.master || this.volume <= 0) return null;
    this.master.gain.value = this.volume;
    return this.ctx;
  }

  private noise(dur: number, freq: number, q: number, gain: number, delay = 0, type: BiquadFilterType = 'bandpass'): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master!);
    src.start(t, Math.random() * 0.5, dur + 0.05);
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, gain: number, delay = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master!);
    o.start(t); o.stop(t + dur + 0.02);
  }

  break(id: number): void {
    const m = materialOf(id);
    this.noise(0.12, FREQ[m] * (0.9 + Math.random() * 0.2), m === 'glass' ? 8 : 1.2, 0.6);
    if (m === 'glass') this.tone('triangle', 2600, 1800, 0.12, 0.08);
  }

  place(id: number): void {
    const m = materialOf(id);
    this.noise(0.06, FREQ[m] * 0.6, 1.5, 0.5);
  }

  step(id: number): void {
    const m = materialOf(id);
    this.noise(0.04, FREQ[m] * (0.8 + Math.random() * 0.3), 1.5, 0.12);
  }

  hurt(): void { this.tone('square', 420, 140, 0.18, 0.12); }
  mobHurt(): void { this.tone('square', 300, 110, 0.15, 0.08); this.noise(0.05, 800, 1, 0.2); }
  pickup(): void { this.tone('sine', 700 + Math.random() * 200, 1500, 0.08, 0.12); }
  eat(): void { for (let i = 0; i < 3; i++) this.noise(0.05, 1100 + Math.random() * 400, 2, 0.35, i * 0.11); }
  click(): void { this.tone('triangle', 900, 600, 0.05, 0.08); }
}

export const sound = new Sound();
