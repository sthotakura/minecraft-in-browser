# Implementation notes

Deviations from and decisions not covered by PLAN.md, with reasons.

- **Id constants** live in `src/world/ids.ts` (`B.*` blocks, `I.*` items) so `blocks.ts` (drops reference item ids) and `items.ts` (block items) don't import each other circularly.
- **Atlas layout** (tile name → index → UV, plus a per-block per-face UV table) lives in `src/render/atlasLayout.ts`, which is DOM-free so the mesher can run in Node tests. `textures.ts` only paints.
- **Cross quad typo:** Section 9.2 lists the first diagonal quad as `(0,0,0)-(1,0,1)-(1,1,1)-(0,1,1)`, which isn't planar. The mesher uses `(0,0,0)-(1,0,1)-(1,1,1)-(0,1,0)`.
- **Mesher** copies the chunk plus a 1-block border from its 3×3 neighbours into a padded 18×18×130 volume, so every neighbour/AO lookup is a direct typed-array index.
- **Water and air have no item.** The Creative palette shows every other block and item.
- **Tree hash salt:** `0x7ree` in Section 7.8 isn't a valid hex literal; the generator uses `0x7ee5`.
- **Tree candidates** are only height-checked when their hash is below the maximum density (0.035) and their canopy can reach the chunk. The result is identical, it just skips most `height()` calls.
- **Cave noise** is always sampled on a 4-block grid and interpolated trilinearly (the Section 7.6 optimisation). The grid points are in world coordinates, so the result stays order-independent.
- **Plants:** red flower if hash < 0.006, else yellow if < 0.012 (any grass), else tall grass if < 0.12 (plains/forest only).
- **Chunk.unsaved** flag (in addition to `modified`) tracks changes since the last DB write, so autosave only writes chunks that changed.
- **Discrete input** (clicks, key toggles, double-taps, wheel) is handled once per rendered frame in `PlayerController.preFrame`, not in the fixed step. One-shot events would otherwise be lost on frames that run 0 fixed steps (high refresh rate) or applied several times.
- **Sneaking** shrinks the player AABB to `PLAYER_SNEAK_HEIGHT` (1.5). Standing back up only happens when there's headroom.
- **Water exit boost** (`vel.y = 6` when in water, against a wall, holding Space) has a 0.5 s cooldown.
- **`window.game`** is set to `null` on startup. Without that, `window.game` resolves to the `<canvas id="game">` element (named-element global) before a world is open.
- **After loading** a world, the pointer isn't locked yet (locking needs a user gesture), so the HUD shows "Click to play" until the canvas is clicked.
- **Pause menu** "Back to Game" closes only once pointer lock actually succeeds. If the browser refuses (the cooldown after Esc), the menu stays open.
- **Saves are serialised** through a promise chain, so overlapping autosave/pause/quit saves never interleave.
- **Column sky pass** carries sky 15 straight down through *every* non-opaque block with `lightFilter 0` (glass, plants, torches), not just air. Only filtering blocks (leaves, water) stop it at `15 - 1 - filter`. This matches the BFS rule that sky light 15 travels down through non-filtering cells without loss.
- **First light** of a chunk runs two floods. The first lights the chunk itself, using its neighbours as read-only seeds. The second pushes the chunk's light into neighbours that are already lit, because they were lit before this chunk existed. Without the second pass, torch light from saved chunks would be cut off at chunk borders. Chunks whose border cells changed get their meshed neighbours remeshed.
- **Relight** after an edit (3×3 writable chunks plus a read-only ring) only scans up to the region's max height + 2, which keeps the cost at about 2–5 ms per edit.
- **Drowning and void damage** bypass the 0.5 s hit invulnerability, so their rates (2/s and 4/s) are exact.
- **Tool durability** drops by 1 when a block with hardness > 0 is broken with any tool held (not for instant-break blocks).
- **Break progress** uses the `crack_0..7` atlas tiles on a slightly larger box, not the plain dark box.
- **Creative inventory** shows the palette plus the hotbar (as specified). Clicking the palette while holding a stack deletes the held stack. Right-click takes 1, Shift+click sends a full stack to the inventory.
- **Dropped items** from Q, a closed screen's overflow, or death have a longer pickup delay (1.5–2 s) so they don't bounce straight back into the inventory.
- **Saving while dead** stores health 0; loading such a save respawns the player at the world spawn.
- **Furnace output slot** can't receive items. Left-click takes the stack (merging into a matching cursor stack), Shift+click sends it to the inventory. The fuel slot only accepts items with a fuel value.
- **Furnaces placed before a block entity existed** (or picked in Creative) get a fresh block entity when they're first opened.
- **Grazers** sometimes spawn in pairs (40%), still under the cap of 8 passives.
- **Lurker spawn cell** must be air with 2 more air cells above it (3 tall, as written) and a solid floor.
- **Mob knockback** temporarily overrides AI steering (for 0.15 s) so the hit is visible. Mobs float upward in water. They jump when blocked while walking on the ground.
- **Attacking:** clicking a mob during the 0.4 s attack cooldown is swallowed, so it doesn't break the block behind the mob.
