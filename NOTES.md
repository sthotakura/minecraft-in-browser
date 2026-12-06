# Implementation notes

Deviations from and decisions not covered by PLAN.md, with reasons.

- **Id constants** live in `src/world/ids.ts` (`B.*` blocks, `I.*` items) so `blocks.ts` (drops reference item ids) and `items.ts` (block items) don't import each other circularly.
- **Atlas layout** (tile name → index → UV, plus a per-block per-face UV table) lives in `src/render/atlasLayout.ts`, which is DOM-free so the mesher can run in Node tests. `textures.ts` only paints.
- **Cross quad typo:** Section 9.2 lists the first diagonal quad as `(0,0,0)-(1,0,1)-(1,1,1)-(0,1,1)`, which isn't planar. The mesher uses `(0,0,0)-(1,0,1)-(1,1,1)-(0,1,0)`.
- **Mesher** copies the chunk plus a 1-block border from its 3×3 neighbours into a padded 18×18×130 volume, so every neighbour/AO lookup is a direct typed-array index.
- **Water and air have no item.** The Creative palette shows every other block and item.
