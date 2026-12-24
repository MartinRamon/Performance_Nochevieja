// Backend de demostración: todo se guarda en IndexedDB de este navegador.
// Sirve para probar la aplicación sin configurar Supabase (un único dispositivo).
import { get, set, del } from 'idb-keyval';
import { cryptoRng, randomCode, shuffle } from '../rng';
import { TOTAL_BALLS } from '../cards';
import { DEFAULT_SETTINGS, TOTEM_ID_RE, type BingoEvent, type CardRow, type Item, type NewItem } from '../types';
import type { LiveLink, LiveStatus } from '../live';
import { BackendError, type Backend } from './types';

interface Db {
  events: BingoEvent[];
  items: Item[];
  cards: (CardRow & { event_id: string; player_token?: string | null })[];
}

const DB_KEY = 'demo:db';
const blobKey = (p: string) => `demo:blob:${p}`;
const urlCache = new Map<string, string>();

async function load(): Promise<Db> {
  return (await get<Db>(DB_KEY)) ?? { events: [], items: [], cards: [] };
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

// Mismas reglas que el disparador y las funciones SQL de supabase/schema.sql.
function freeBalls(db: Db, eventId: string): number[] {
  const used = new Set(db.items.filter((i) => i.event_id === eventId && i.ball_number != null).map((i) => i.ball_number));
  return Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1).filter((n) => !used.has(n));
}
function applyBallRules(db: Db, it: Item, wasApproved: boolean) {
  if (it.status !== 'approved') { it.ball_number = null; return; }
  const ev = db.events.find((e) => e.id === it.event_id);
  if (it.ball_number == null && !wasApproved && ev?.frozen) {
    const free = freeBalls(db, it.event_id);
    if (!free.length) throw new BackendError(`Ya hay ${TOTAL_BALLS} elementos con número de bola: rechaza alguno antes.`);
    it.ball_number = free[Math.floor(Math.random() * free.length)];
  }
}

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
          frozen: false, card_seed: null, num_cards: 0,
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
    async listItems(eventId) { return (await load()).items.filter((i) => i.event_id === eventId); },
    async updateItem(id, patch) {
      await mutate((db) => {
        const it = db.items.find((i) => i.id === id)!;
        const before = { ...it };
        Object.assign(it, patch);
        try { applyBallRules(db, it, before.status === 'approved'); } catch (e) { Object.assign(it, before); throw e; }
      });
    },
    async setBallNumber(itemId, ball) {
      await mutate((db) => {
        if (!Number.isInteger(ball) || ball < 1 || ball > TOTAL_BALLS) throw new BackendError('Número de bola no válido');
        const it = db.items.find((i) => i.id === itemId);
        if (!it || it.status !== 'approved') throw new BackendError('Solo se puede numerar contenido aprobado');
        const other = db.items.find((i) => i.event_id === it.event_id && i.ball_number === ball && i.id !== it.id);
        if (other) other.ball_number = it.ball_number;
        it.ball_number = ball;
      });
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
        const evItems = db.items.filter((i) => i.event_id === eventId);
        const approved = evItems.filter((i) => i.status === 'approved');
        if (approved.length > TOTAL_BALLS) {
          throw new BackendError(`Hay ${approved.length} elementos aprobados y solo ${TOTAL_BALLS} bolas: rechaza ${approved.length - TOTAL_BALLS}.`);
        }
        const balls = shuffle(Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1), cryptoRng());
        for (const i of evItems) i.ball_number = null;
        shuffle(approved, cryptoRng()).forEach((i, k) => (i.ball_number = balls[k]));
        const e = db.events.find((x) => x.id === eventId)!;
        Object.assign(e, { frozen: true, num_cards: numCards, card_seed: crypto.randomUUID() });
        db.cards = db.cards.filter((c) => c.event_id !== eventId);
        for (let n = 1; n <= numCards; n++) {
          db.cards.push({ event_id: eventId, number: n, player_name: null, channel: null, claimed_at: null, totem: null, player_token: null });
        }
      });
    },
    async unfreezeEvent(eventId) {
      await mutate((db) => {
        Object.assign(db.events.find((x) => x.id === eventId)!, { frozen: false, card_seed: null, num_cards: 0 });
        for (const i of db.items) if (i.event_id === eventId) i.ball_number = null;
        db.cards = db.cards.filter((c) => c.event_id !== eventId);
      });
    },
    async listCards(eventId) {
      return (await load()).cards.filter((c) => c.event_id === eventId).sort((a, b) => a.number - b.number)
        .map(({ number, player_name, channel, claimed_at, totem }) => ({ number, player_name, channel, claimed_at, totem: totem ?? null }));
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
      return { slug: e.slug, name: e.name, frozen: e.frozen, card_seed: e.card_seed, num_cards: e.num_cards };
    },
    async getUploadContext(slug, code) {
      const db = await load();
      const e = eventBySlug(db, slug);
      checkCode(e, code);
      return { event_name: e.name, uploads_open: e.uploads_open, max_clip_seconds: e.settings.maxClipSeconds ?? 20, songs: true };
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
        db.items.push({ ...item, id: crypto.randomUUID(), event_id: e.id, status: 'pending', ball_number: null, created_at: now() });
      });
    },
    async claimCard(slug, playerName, totem = null) {
      if (totem != null && !TOTEM_ID_RE.test(totem)) throw new BackendError('Tótem no válido');
      return mutate((db) => {
        const e = eventBySlug(db, slug);
        if (!e.frozen) throw new BackendError('Los cartones todavía no están generados');
        const c = db.cards.filter((x) => x.event_id === e.id && !x.channel).sort((a, b) => a.number - b.number)[0];
        if (!c) throw new BackendError('No quedan cartones libres');
        const token = crypto.randomUUID();
        Object.assign(c, { channel: 'digital', claimed_at: now(), player_name: playerName.trim().slice(0, 40) || null, totem, player_token: token });
        return { number: c.number, token };
      });
    },
    async setCardTotem(slug, card, token, totem) {
      if (totem != null && !TOTEM_ID_RE.test(totem)) throw new BackendError('Tótem no válido');
      await mutate((db) => {
        const e = eventBySlug(db, slug);
        const c = db.cards.find((x) => x.event_id === e.id && x.number === card);
        if (!c) throw new BackendError('Cartón no encontrado');
        // En demo el organizador es quien usa el navegador: token null equivale a organizador.
        if (token != null && c.player_token !== token) throw new BackendError('No autorizado');
        c.totem = totem;
      });
    },

    // En demo todo ocurre en un navegador: BroadcastChannel comunica sus pestañas
    // (bombo en una, cartón en otra) con la misma semántica de canales que Supabase.
    openLive(slug, role): LiveLink {
      const listen = new BroadcastChannel(`bingo-live:${role === 'host' ? 'sala' : 'bombo'}:${slug}`);
      const out = new BroadcastChannel(`bingo-live:${role === 'host' ? 'bombo' : 'sala'}:${slug}`);
      const msgCbs: ((event: string, payload: unknown) => void)[] = [];
      listen.onmessage = (m) => {
        const d = m.data as { event?: unknown; payload?: unknown };
        if (typeof d?.event === 'string') msgCbs.forEach((cb) => cb(d.event as string, d.payload));
      };
      let closed = false;
      return {
        onMessage(cb) { msgCbs.push(cb); },
        // Asíncrono, como en Supabase: quien se registra recibe el estado tras su constructor.
        onStatus(cb: (s: LiveStatus) => void) { queueMicrotask(() => { if (!closed) cb('online'); }); },
        async send(event, payload) {
          if (closed) return false;
          out.postMessage({ event, payload: JSON.parse(JSON.stringify(payload)) });
          return true;
        },
        close() { closed = true; listen.close(); out.close(); },
      };
    },
  };
}
