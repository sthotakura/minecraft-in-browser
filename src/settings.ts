import { DEFAULT_RENDER_DISTANCE } from './config';

export interface Settings {
  renderDistance: number;   // 2..12
  fov: number;              // 50..110
  sensitivity: number;      // percent, 10..300
  invertY: boolean;
  showFps: boolean;
  volume: number;           // 0..1
}

const KEY = 'blockhaven.settings';

export const DEFAULT_SETTINGS: Settings = {
  renderDistance: DEFAULT_RENDER_DISTANCE, fov: 75, sensitivity: 100, invertY: false, showFps: false, volume: 0.5,
};

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(s: Settings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

/** Radians per pixel of mouse movement. */
export function mouseScale(s: Settings): number {
  return 0.0025 * (s.sensitivity / 100);
}
