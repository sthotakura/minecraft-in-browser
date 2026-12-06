import type { GameMode, PlayerSave } from '../player/Player';

export interface WorldMeta {
  id: string;
  name: string;
  seed: number;
  mode: GameMode;
  createdAt: number;
  lastPlayed: number;
  timeOfDay: number;
  spawn: [number, number, number];
  player: PlayerSave | null;
}
