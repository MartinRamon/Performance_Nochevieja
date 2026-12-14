// Backend de demostración: todo se guarda en IndexedDB de este navegador.
// Sirve para probar la aplicación sin configurar Supabase (un único dispositivo).
import { get, set, del } from 'idb-keyval';
import { randomCode } from '../rng';
import { CELLS } from '../cards';
import { DEFAULT_SETTINGS, type BingoEvent, type CardRow, type Category, type Item, type NewItem } from '../types';
import { BackendError, type Backend } from './types';

interface Db {
  events: BingoEvent[];
  categories: Category[];
  items: Item[];
  cards: (CardRow & { event_id: string })[];
}

const DB_KEY = 'demo:db';
const blobKey = (p: string) => `demo:blob:${p}`;
const urlCache = new Map<string, string>();

async function load(): Promise<Db> {
  return (await get<Db>(DB_KEY)) ?? { events: [], categories: [], items: [], cards: [] };
}
async function save(db: Db) {
  // Copia JSON: evita DataCloneError con objetos reactivos (Proxy) de Svelte.
  await set(DB_KEY, JSON.parse(JSON.stringify(db)));
}
async function mutate<T>(fn: (db: Db) => T): Promise<T> {
  const db = await load();
  const r = fn(db);
  await save(db);
  return r;
}
function eventBySlug(db: Db, slug: string): BingoEvent {
  const e = db.events.find((x) => x.slug === slug);
  if (!e) throw new BackendError('Evento no encontrado');
  return e;
}
function checkCode(e: BingoEvent, code: string) {
  if (e.upload_code.toUpperCase() !== code.toUpperCase()) throw new BackendError('Evento o código incorrecto');
}
const now = () => new Date().toISOString();

export function createDemoBackend(): Backend {
  return {
    mode: 'demo',
    async adminSession() { return { email: 'demo' }; },
    async adminSignIn() {},
    async adminSignOut() {},
    async listEvents() { return (await load()).events.slice().reverse(); },
    async createEvent(name, slug) {
      return mutate((db) => {
        if (!/^[a-z0-9-]{3,40}$/.test(slug)) throw new BackendError('Identificador no válido');
        if (db.events.some((e) => e.slug === slug)) throw new BackendError('Ya existe un evento con ese identificador');
        const e: BingoEvent = {
          id: crypto.randomUUID(), slug, name, upload_code: randomCode(6), uploads_open: true,
          frozen: false, card_seed: null, num_cards: 0, card_categories: null,
          settings: { ...DEFAULT_SETTINGS }, created_at: now(),
        };
        db.events.push(e);
        return e;
      });
    },
    async getEvent(slug) {
      const e = eventBySlug(await load(), slug);
      return { ...e, settings: { ...DEFAULT_SETTINGS, ...e.settings } };
    },
    async updateEvent(id, patch) {
      await mutate((db) => Object.assign(db.events.find((e) => e.id === id)!, patch));
    },
    async listCategories(eventId) {
      return (await load()).categories.filter((c) => c.event_id === eventId)
        .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
    },
    async addCategory(eventId, name) {
      await mutate((db) => {
        const cats = db.categories.filter((c) => c.event_id === eventId);
        if (cats.some((c) => c.name === name)) throw new BackendError('Ya existe esa categoría');
        db.categories.push({ id: crypto.randomUUID(), event_id: eventId, name, sort: cats.length + 1 });
      });
    },
    async renameCategory(id, name) {
      await mutate((db) => { db.categories.find((c) => c.id === id)!.name = name; });
    },
    async deleteCategory(id) {
      await mutate((db) => {
        if (db.items.some((i) => i.category_id === id)) {
          throw new BackendError('La categoría tiene contenido asociado: muévelo o bórralo antes.');
        }
        db.categories = db.categories.filter((c) => c.id !== id);
      });
    },
    async listItems(eventId) { return (await load()).items.filter((i) => i.event_id === eventId); },
    async updateItem(id, patch) {
      await mutate((db) => Object.assign(db.items.find((i) => i.id === id)!, patch));
    },
    async deleteItem(id) {
      const item = await mutate((db) => {
        const it = db.items.find((i) => i.id === id);
        db.items = db.items.filter((i) => i.id !== id);
        return it;
      });
      for (const p of [item?.storage_path, item?.thumb_path]) if (p) await del(blobKey(p));
    },
    async mediaUrl(path) {
      if (!urlCache.has(path)) {
        const b = await get<Blob>(blobKey(path));
        if (!b) throw new BackendError('Fichero no encontrado');
        urlCache.set(path, URL.createObjectURL(b));
      }
      return urlCache.get(path)!;
    },
    async downloadMedia(path) {
      const b = await get<Blob>(blobKey(path));
      if (!b) throw new BackendError('Fichero no encontrado');
      return b;
    },
    async freezeEvent(eventId, numCards) {
      await mutate((db) => {
        if (numCards < 1 || numCards > 999) throw new BackendError('Número de cartones no válido');
        const approved = new Set(db.items.filter((i) => i.event_id === eventId && i.status === 'approved').map((i) => i.category_id));
        const cats = db.categories.filter((c) => c.event_id === eventId && approved.has(c.id))
          .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
        if (cats.length < CELLS) {
          throw new BackendError(`Se necesitan al menos ${CELLS} categorías con contenido aprobado (hay ${cats.length})`);
        }
        const e = db.events.find((x) => x.id === eventId)!;
        Object.assign(e, {
          frozen: true, uploads_open: false, num_cards: numCards, card_seed: crypto.randomUUID(),
          card_categories: cats.map((c) => ({ id: c.id, name: c.name })),
        });
        db.cards = db.cards.filter((c) => c.event_id !== eventId);
        for (let n = 1; n <= numCards; n++) {
          db.cards.push({ event_id: eventId, number: n, player_name: null, channel: null, claimed_at: null });
        }
      });
    },
    async unfreezeEvent(eventId) {
      await mutate((db) => {
        Object.assign(db.events.find((x) => x.id === eventId)!, { frozen: false, card_categories: null, card_seed: null, num_cards: 0 });
        db.cards = db.cards.filter((c) => c.event_id !== eventId);
      });
    },
    async listCards(eventId) {
      return (await load()).cards.filter((c) => c.event_id === eventId).sort((a, b) => a.number - b.number);
    },
    async markPrinted(eventId, from, to) {
      await mutate((db) => db.cards.forEach((c) => {
        if (c.event_id === eventId && c.number >= from && c.number <= to && !c.channel) {
          c.channel = 'impreso'; c.claimed_at = now();
        }
      }));
    },
    async getPublicEvent(slug) {
      const e = eventBySlug(await load(), slug);
      return { slug: e.slug, name: e.name, frozen: e.frozen, card_seed: e.card_seed, num_cards: e.num_cards, card_categories: e.card_categories };
    },
    async getUploadContext(slug, code) {
      const db = await load();
      const e = eventBySlug(db, slug);
      checkCode(e, code);
      const categories = db.categories.filter((c) => c.event_id === e.id)
        .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name)).map((c) => ({ id: c.id, name: c.name }));
      return { event_name: e.name, uploads_open: e.uploads_open, categories, max_clip_seconds: e.settings.maxClipSeconds ?? 20 };
    },
    async uploadMedia(blob, ext) {
      const path = `demo/${crypto.randomUUID()}.${ext}`;
      await set(blobKey(path), blob);
      return path;
    },
    async submitItem(slug, code, item: NewItem) {
      await mutate((db) => {
        const e = eventBySlug(db, slug);
        checkCode(e, code);
        if (!e.uploads_open) throw new BackendError('La recogida de contenido está cerrada');
        if (!db.categories.some((c) => c.id === item.category_id && c.event_id === e.id)) throw new BackendError('Categoría no válida');
        db.items.push({ ...item, id: crypto.randomUUID(), event_id: e.id, status: 'pending', created_at: now() });
      });
    },
    async claimCard(slug, playerName) {
      return mutate((db) => {
        const e = eventBySlug(db, slug);
        if (!e.frozen) throw new BackendError('Los cartones todavía no están generados');
        const c = db.cards.filter((x) => x.event_id === e.id && !x.channel).sort((a, b) => a.number - b.number)[0];
        if (!c) throw new BackendError('No quedan cartones libres');
        Object.assign(c, { channel: 'digital', claimed_at: now(), player_name: playerName.trim().slice(0, 40) || null });
        return c.number;
      });
    },
  };
}
