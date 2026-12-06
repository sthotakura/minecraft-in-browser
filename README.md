# Blockhaven

A single-player voxel sandbox survival game that runs in the browser. It's built with TypeScript, three.js and Vite.
All textures and sounds are generated in code at runtime, so there are no image or audio assets.

## Running it

```bash
npm install
npm run dev       # start the dev server, then open the printed URL
npm run build     # type-check and build a production bundle into dist/
npm run preview   # serve the production build
npm test          # run the unit tests (Vitest, Node)
```

Click **Singleplayer → Create New World**. Pick a name, an optional seed and a mode (Survival or Creative).
Once the world has loaded, click the game view to capture the mouse.

## Controls

| Input | Action |
|---|---|
| Mouse | Look around |
| W A S D | Move |
| Space | Jump / swim up / fly up. Double-tap toggles flight (Creative) |
| Shift | Sneak (you won't walk off edges) / fly down |
| R or double-tap W | Sprint |
| Left mouse (hold) | Break the targeted block / attack a mob |
| Right mouse | Use (crafting table, furnace, eat food), otherwise place a block. Hold to repeat. Shift+right-click always places |
| Middle mouse | Pick block |
| Mouse wheel / 1–9 | Select a hotbar slot |
| E | Open/close the inventory |
| Q / Shift+Q | Drop one item / drop the whole stack |
| F1 | Hide/show the HUD |
| F3 | Debug overlay |
| Esc | Release the mouse and open the pause menu |

**Inventory screen:** left-click picks up, places, merges or swaps a stack. Right-click picks up half a stack or places one item.
Shift+click quick-moves a stack. Shift+clicking the crafting output crafts as many as possible.

## Features

- **An infinite world from a seed.** It has plains, forests, deserts, snowy areas, mountains with snow caps, oceans and beaches.
  There are also caves, large caverns, ore veins (coal, iron, gold, crystal), trees that cross chunk borders, cacti, tall grass and flowers.
  The same seed always gives the same terrain.
- **Survival and Creative modes.** Survival has health, hunger, regeneration, starvation, fall damage, drowning, cactus damage,
  death (your items drop where you died) and respawn. Creative has flight, an infinite palette of every block and item, and no damage.
- **Mining with tool tiers.** Wood, stone, iron and crystal pickaxes, axes, shovels and swords. Each has its own speed and durability,
  and some blocks only drop items with the right tool.
- **Crafting** in a 2×2 grid in the inventory or a 3×3 grid at a crafting table. Supports shaped, mirrored and shapeless recipes.
- **Furnaces** that keep smelting while closed. They smelt sand, ores, meat, cobblestone and logs, and burn coal, wood or sticks.
- **Lighting:** sky light and torch/lamp light with a warm falloff, smooth ambient occlusion, and a 20-minute day/night cycle
  with a sun, moon, stars and sunset colours. There's also an underwater fog effect.
- **Mobs:** Grazers (passive woolly quadrupeds that flee when hit and drop meat and wool) and Lurkers (hostile mossy creatures that
  come out at night and in dark caves, chase you, and burn in daylight). Both are fought with melee combat and knockback.
- **Saving:** worlds save to IndexedDB automatically every 30 seconds, when you pause, and when you switch tabs.
  You can have several worlds. Only chunks you edited are stored; everything else is regenerated from the seed.
- **Settings:** render distance (2–12 chunks), FOV, mouse sensitivity, invert Y, show FPS and volume. They apply immediately and persist.
- **Polish:** procedural sound effects, block-break particles, crack overlay while mining, sprint FOV, view bobbing,
  held-item name toast and a damage flash.

## Project layout

```
src/
  config.ts            tunable constants
  Game.ts              owns the world, player, renderer, loop and UI for one open world
  main.ts              app bootstrap: menus, saving, pointer lock
  engine/              renderer, input, fixed-step loop
  world/               blocks, items, chunks, world streaming, lighting, generation/
  render/              procedural texture atlas, chunk mesher and shader, sky, selection box, particles
  player/              physics (AABB vs voxels), raycasting, player state, controller
  entities/            item entities, mobs and their box models, entity manager
  gameplay/            inventory, crafting and recipes, smelting, mining rules, survival rules
  ui/                  HUD, menus, inventory screens, debug overlay
  audio/               procedural WebAudio sound effects
  save/                IndexedDB wrapper and save manager
tests/                 unit tests for the pure modules
```

`NOTES.md` lists the implementation decisions that weren't fixed by the original design.
