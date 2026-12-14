// Precarga de todos los medios en la pantalla anfitrión antes de empezar.
// Los ficheros quedan en IndexedDB: si la red falla durante la fiesta, la partida sigue.
import { get, set } from 'idb-keyval';
import type { Backend } from './backend';
import { canPlay } from './media';
import type { Item } from './types';

export interface LoadedItem {
  item: Item;
  mediaUrl: string | null;
  thumbUrl: string | null;
  playable: boolean;
  error: string | null;
}

const cacheKey = (p: string) => `cache:${p}`;

async function blobFor(backend: Backend, path: string): Promise<Blob> {
  const cached = await get<Blob>(cacheKey(path));
  if (cached) return cached;
  const b = await backend.downloadMedia(path);
  await set(cacheKey(path), b);
  return b;
}

export async function preloadItems(
  backend: Backend,
  items: Item[],
  onProgress: (done: number, total: number) => void,
): Promise<Map<string, LoadedItem>> {
  const out = new Map<string, LoadedItem>();
  let done = 0;
  onProgress(0, items.length);
  const queue = items.slice();
  const worker = async () => {
    for (let it = queue.shift(); it; it = queue.shift()) {
      const li: LoadedItem = { item: it, mediaUrl: null, thumbUrl: null, playable: true, error: null };
      try {
        if (it.storage_path) li.mediaUrl = URL.createObjectURL(await blobFor(backend, it.storage_path));
        if (it.thumb_path) li.thumbUrl = URL.createObjectURL(await blobFor(backend, it.thumb_path));
        if (it.kind === 'image' && !li.thumbUrl) li.thumbUrl = li.mediaUrl;
        if ((it.kind === 'video' || it.kind === 'audio') && li.mediaUrl) {
          li.playable = await canPlay(li.mediaUrl, it.kind);
          if (!li.playable) li.error = 'No reproducible en este navegador';
        }
      } catch (e) {
        li.playable = false;
        li.error = e instanceof Error ? e.message : String(e);
      }
      out.set(it.id, li);
      onProgress(++done, items.length);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return out;
}
