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
