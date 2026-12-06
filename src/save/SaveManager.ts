import { tx, req } from './db';
import type { WorldMeta } from './types';
import type { SavedChunk } from '../world/World';
import { parseSeed } from '../util/rng';
import { TerrainGenerator } from '../world/generation/TerrainGenerator';
import type { GameMode } from '../player/Player';

export class SaveManager {
  async listWorlds(): Promise<WorldMeta[]> {
    const all = await tx('worlds', 'readonly', (t) => req(t.objectStore('worlds').getAll() as IDBRequest<WorldMeta[]>));
    return all.sort((a, b) => b.lastPlayed - a.lastPlayed);
  }

  async createWorld(name: string, seedText: string, mode: GameMode): Promise<WorldMeta> {
    const seed = parseSeed(seedText);
    const spawn = new TerrainGenerator(seed).findSpawn();
    const now = Date.now();
    const meta: WorldMeta = {
      id: crypto.randomUUID(), name: name.trim() || 'New World', seed, mode,
      createdAt: now, lastPlayed: now, timeOfDay: 0.05, spawn, player: null,
    };
    await tx('worlds', 'readwrite', (t) => { t.objectStore('worlds').put(meta); });
    return meta;
  }

  /** Loads the meta and all of the world's saved chunks, keyed by `${cx},${cz}`. */
  async loadWorld(id: string): Promise<{ meta: WorldMeta; chunks: Map<string, SavedChunk> }> {
    return tx(['worlds', 'chunks'], 'readonly', async (t) => {
      const metaReq = req(t.objectStore('worlds').get(id) as IDBRequest<WorldMeta | undefined>);
      const chunksReq = req(t.objectStore('chunks').index('worldId').getAll(id) as IDBRequest<SavedChunk[]>);
      const [meta, list] = await Promise.all([metaReq, chunksReq]);
      if (!meta) throw new Error(`World ${id} not found`);
      const chunks = new Map<string, SavedChunk>();
      for (const c of list) chunks.set(`${c.cx},${c.cz}`, c);
      return { meta, chunks };
    });
  }

  /** Writes the meta plus the given chunks in one transaction. */
  async saveWorld(meta: WorldMeta, chunks: SavedChunk[]): Promise<void> {
    await tx(['worlds', 'chunks'], 'readwrite', (t) => {
      t.objectStore('worlds').put(meta);
      const cs = t.objectStore('chunks');
      for (const c of chunks) cs.put(c);
    });
  }

  async deleteWorld(id: string): Promise<void> {
    await tx(['worlds', 'chunks'], 'readwrite', (t) => {
      t.objectStore('worlds').delete(id);
      const cur = t.objectStore('chunks').index('worldId').openKeyCursor(IDBKeyRange.only(id));
      cur.onsuccess = () => {
        const c = cur.result;
        if (c) { t.objectStore('chunks').delete(c.primaryKey); c.continue(); }
      };
    });
  }
}
