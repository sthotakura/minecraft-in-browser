import './ui/styles.css';
import { Renderer } from './engine/Renderer';
import { Input } from './engine/Input';
import { Game } from './Game';
import { parseSeed } from './util/rng';
import { loadSettings } from './settings';
import { TerrainGenerator } from './world/generation/TerrainGenerator';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLDivElement;
const renderer = new Renderer(canvas);
const input = new Input(canvas);
input.active = true;
const settings = loadSettings();
canvas.addEventListener('click', () => input.requestLock());
const params = new URLSearchParams(location.search);
const seed = parseSeed(params.get('seed') ?? 'hello');
const spawn = new TerrainGenerator(seed).findSpawn();
const game = new Game(renderer, input, settings, ui, {
  id: 'test', name: 'Test', seed, mode: params.get('mode') === 'survival' ? 'survival' : 'creative',
  createdAt: Date.now(), lastPlayed: Date.now(), timeOfDay: 0.05, spawn, player: null,
});
game.start();
(window as any).game = game;
