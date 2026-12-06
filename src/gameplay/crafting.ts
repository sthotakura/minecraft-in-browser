export type Shaped = { type: 'shaped'; pattern: string[]; key: Record<string, number>; result: { id: number; count: number } };
export type Shapeless = { type: 'shapeless'; ingredients: number[]; result: { id: number; count: number } };
export type Recipe = Shaped | Shapeless;

/** grid: item ids (0 = empty), row-major, width w (2 or 3). Returns the matching recipe or null. */
export function matchRecipe(grid: number[], w: number, recipes: Recipe[]): Recipe | null {
  const h = Math.floor(grid.length / w);
  let minR = h, maxR = -1, minC = w, maxC = -1;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    if (grid[r * w + c]) { minR = Math.min(minR, r); maxR = Math.max(maxR, r); minC = Math.min(minC, c); maxC = Math.max(maxC, c); }
  }
  if (maxR < 0) return null;
  const bh = maxR - minR + 1, bw = maxC - minC + 1;
  const nonEmpty = grid.filter((id) => id !== 0).sort((a, b) => a - b);

  for (const rec of recipes) {
    if (rec.type === 'shaped') {
      const ph = rec.pattern.length, pw = rec.pattern[0].length;
      if (ph !== bh || pw !== bw) continue;
      for (const mirror of [false, true]) {
        let ok = true;
        for (let r = 0; r < ph && ok; r++) {
          const row = mirror ? [...rec.pattern[r]].reverse().join('') : rec.pattern[r];
          for (let c = 0; c < pw; c++) {
            const ch = row[c];
            const id = grid[(minR + r) * w + (minC + c)];
            if (ch === ' ') { if (id !== 0) { ok = false; break; } }
            else if (id !== rec.key[ch]) { ok = false; break; }
          }
        }
        if (ok) return rec;
      }
    } else {
      if (rec.ingredients.length !== nonEmpty.length) continue;
      const ing = [...rec.ingredients].sort((a, b) => a - b);
      if (ing.every((v, i) => v === nonEmpty[i])) return rec;
    }
  }
  return null;
}
