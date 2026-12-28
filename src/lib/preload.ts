// Precarga de todos los medios en la pantalla anfitrión antes de empezar.
// Los ficheros quedan en IndexedDB: si la red falla durante la fiesta, la partida sigue.
// Las canciones de Deezer no se pueden guardar: aquí solo se comprueba que existen y la
// pantalla pide un enlace reciente antes de cada una.
import { get, set } from 'idb-keyval';
import type { Backend } from './backend';
import { cancion, SinConexion, type Cancion } from './deezer';
import { canPlay } from './media';
import type { Item } from './types';

export interface LoadedItem {
  item: Item;
  mediaUrl: string | null;
  thumbUrl: string | null;
  playable: boolean;
  /** Datos de la canción si el elemento es de Deezer y se ha podido consultar. */
  cancion: Cancion | null;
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

/** Completa un elemento con los datos de Deezer (null: la canción ya no existe). */
export function ponerCancion(li: LoadedItem, c: Cancion | null) {
  li.cancion = c;
  li.playable = !!c?.fragmento;
  li.error = !c ? 'La canción ya no está en Deezer' : c.fragmento ? null : 'Deezer no ofrece un fragmento de esta canción aquí';
  if (c) li.thumbUrl = c.portadaGrande ?? c.portada;
}

/** Libera las URLs `blob:` creadas durante la precarga. */
export function releaseLoadedItems(loaded: ReadonlyMap<string, LoadedItem>) {
  const seen = new Set<string>();
  for (const li of loaded.values()) {
    for (const u of [li.mediaUrl, li.thumbUrl]) {
      if (u && u.startsWith('blob:') && !seen.has(u)) {
        seen.add(u);
        URL.revokeObjectURL(u);
      }
    }
  }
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
  let fallosDeezer = 0;
  const worker = async () => {
    for (let it = queue.shift(); it; it = queue.shift()) {
      const li: LoadedItem = { item: it, mediaUrl: null, thumbUrl: null, playable: true, cancion: null, error: null };
      try {
        if (it.deezer_id != null) {
          // Tras dos fallos seguidos no se espera por las demás: se volverá a intentar al sonar cada una.
          if (fallosDeezer >= 2) throw new SinConexion('Sin conexión con Deezer');
          ponerCancion(li, await cancion(it.deezer_id));
          fallosDeezer = 0;
        }
        if (it.storage_path) li.mediaUrl = URL.createObjectURL(await blobFor(backend, it.storage_path));
        if (it.thumb_path) li.thumbUrl = URL.createObjectURL(await blobFor(backend, it.thumb_path));
        if (it.kind === 'image' && !li.thumbUrl) li.thumbUrl = li.mediaUrl;
        if ((it.kind === 'video' || it.kind === 'audio') && li.mediaUrl) {
          li.playable = await canPlay(li.mediaUrl, it.kind);
          if (!li.playable) li.error = 'No reproducible en este navegador';
        }
      } catch (e) {
        if (e instanceof SinConexion) fallosDeezer++;
        else li.playable = false;
        li.error = e instanceof Error ? e.message : String(e);
      }
      out.set(it.id, li);
      onProgress(++done, items.length);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return out;
}
