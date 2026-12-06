import { Renderer } from './engine/Renderer';
import { Input } from './engine/Input';
import { Game } from './Game';
import { hashString } from './util/rng';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const renderer = new Renderer(canvas);
const input = new Input(canvas);
input.active = true;
canvas.addEventListener('click', () => input.requestLock());
const params = new URLSearchParams(location.search);
const game = new Game(renderer, input, hashString(params.get('seed') ?? 'hello') | 0);
game.start();
(window as any).game = game;
