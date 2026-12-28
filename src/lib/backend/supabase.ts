import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { LiveLink, LiveStatus } from '../live';
import { randomCode } from '../rng';
import { DEFAULT_SETTINGS, type BingoEvent, type CardRow, type ClaimedCard, type EventPatch, type Item, type ItemPatch, type NewItem, type PublicEvent, type UploadContext } from '../types';
import { BackendError, type Backend } from './types';
import { withRetry } from './retry';

const BUCKET = 'media';

function fail(error: { message: string; status?: number; statusCode?: string | number } | null): void {
  if (error) {
    const err = new BackendError(error.message) as BackendError & { status?: number };
    const code = typeof error.status === 'number' ? error.status : Number(error.statusCode);
    if (Number.isFinite(code)) err.status = code;
    throw err;
  }
}

function normalizeEvent(row: any): BingoEvent {
  return { ...row, settings: { ...DEFAULT_SETTINGS, ...(row.settings ?? {}) } };
}

export function createSupabaseBackend(url: string, key: string): Backend {
  const sb: SupabaseClient = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });

  let sessionPromise: Promise<string> | null = null;
  async function ensureSession(): Promise<string> {
    const { data } = await sb.auth.getSession();
    if (data.session) return data.session.user.id;
    if (!sessionPromise) {
      // Requiere "Allow anonymous sign-ins" activado en Supabase > Authentication.
      sessionPromise = sb.auth.signInAnonymously()
        .then((res) => { fail(res.error); return res.data.user!.id; })
        .finally(() => { sessionPromise = null; });
    }
    return sessionPromise;
  }

  return {
    mode: 'supabase',

    async adminSession() {
      const { data } = await sb.auth.getSession();
      const user = data.session?.user;
      if (!user || user.is_anonymous || !user.email) return null;
      return { email: user.email };
    },
    async adminSignIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      fail(error);
      const res = await sb.rpc('is_admin');
      if (res.error || res.data !== true) {
        await sb.auth.signOut();
        throw new BackendError('Este usuario no figura como administrador (tabla public.admins).');
      }
    },
    async adminSignOut() {
      await sb.auth.signOut();
    },
    async listEvents() {
      const { data, error } = await sb.from('events').select('*').order('created_at', { ascending: false });
      fail(error);
      return (data ?? []).map(normalizeEvent);
    },
    async createEvent(name, slug) {
      const { data, error } = await sb.from('events')
        .insert({ name, slug, upload_code: randomCode(6), settings: DEFAULT_SETTINGS })
        .select().single();
      fail(error);
      return normalizeEvent(data);
    },
    async getEvent(slug) {
      const { data, error } = await sb.from('events').select('*').eq('slug', slug).maybeSingle();
      fail(error);
      if (!data) throw new BackendError('Evento no encontrado');
      return normalizeEvent(data);
    },
    async updateEvent(id, patch: EventPatch) {
      const { error } = await sb.from('events').update(patch).eq('id', id);
      fail(error);
    },
    async listItems(eventId) {
      const { data, error } = await sb.from('items').select('*').eq('event_id', eventId)
        .order('created_at');
      fail(error);
      return (data ?? []) as Item[];
    },
    async updateItem(id, patch: ItemPatch) {
      const { error } = await sb.from('items').update(patch).eq('id', id);
      fail(error);
    },
    async setBallNumber(itemId, ball) {
      fail((await sb.rpc('set_ball_number', { p_item_id: itemId, p_ball: ball })).error);
    },
    async deleteItem(id) {
      const { data, error } = await sb.from('items').select('storage_path, thumb_path').eq('id', id).single();
      fail(error);
      const paths = [data?.storage_path, data?.thumb_path].filter(Boolean) as string[];
      if (paths.length) fail((await sb.storage.from(BUCKET).remove(paths)).error);
      fail((await sb.from('items').delete().eq('id', id)).error);
    },
    async mediaUrl(path) {
      const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(path, 60 * 60 * 6);
      fail(error);
      return data!.signedUrl;
    },
    async downloadMedia(path) {
      const { data, error } = await sb.storage.from(BUCKET).download(path);
      fail(error);
      return data!;
    },
    async freezeEvent(eventId, numCards) {
      fail((await sb.rpc('freeze_event', { p_event_id: eventId, p_num_cards: numCards })).error);
    },
    async unfreezeEvent(eventId) {
      fail((await sb.rpc('unfreeze_event', { p_event_id: eventId })).error);
    },
    async listCards(eventId) {
      const { data, error } = await sb.from('cards').select('number, player_name, channel, claimed_at, totem')
        .eq('event_id', eventId).order('number');
      fail(error);
      return (data ?? []) as CardRow[];
    },
    async markPrinted(eventId, from, to) {
      fail((await sb.rpc('mark_printed', { p_event_id: eventId, p_from: from, p_to: to })).error);
    },

    async getPublicEvent(slug) {
      const { data, error } = await sb.rpc('get_public_event', { p_slug: slug });
      fail(error);
      return data as PublicEvent;
    },
    async getUploadContext(slug, code) {
      const { data, error } = await sb.rpc('get_upload_context', { p_slug: slug, p_code: code });
      fail(error);
      return data as UploadContext;
    },
    async uploadMedia(blob, ext, contentType) {
      const uid = await ensureSession();
      return withRetry(async () => {
        const path = `${uid}/${crypto.randomUUID()}.${ext}`;
        const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType, upsert: false });
        fail(error);
        return path;
      });
    },
    async submitItem(slug, code, item: NewItem) {
      await ensureSession();
      await withRetry(async () => {
        fail((await sb.rpc('submit_item', { p_slug: slug, p_code: code, p_item: item })).error);
      });
    },
    async claimCard(slug, playerName, totem = null) {
      const { data, error } = await sb.rpc('claim_card', { p_slug: slug, p_name: playerName, p_totem: totem });
      fail(error);
      return data as ClaimedCard;
    },
    async setCardTotem(slug, card, token, totem) {
      fail((await sb.rpc('set_card_totem', { p_slug: slug, p_number: card, p_token: token, p_totem: totem })).error);
    },

    // Canales privados de Supabase Realtime (Broadcast); permisos por RLS sobre
    // realtime.messages (supabase/schema.sql). El móvil abre una sesión anónima porque
    // sin sesión el cliente se identifica con la clave pública, que no es un JWT.
    openLive(slug, role): LiveLink {
      const msgCbs: ((event: string, payload: unknown) => void)[] = [];
      const statusCbs: ((s: LiveStatus) => void)[] = [];
      let status: LiveStatus = 'connecting';
      let closed = false;
      let listen: RealtimeChannel | null = null;
      let out: RealtimeChannel | null = null;
      const setStatus = (st: LiveStatus) => {
        if (closed || st === status) return;
        status = st;
        statusCbs.forEach((cb) => cb(st));
      };
      const listenTopic = role === 'host' ? `sala:${slug}` : `bombo:${slug}`;
      const sendTopic = role === 'host' ? `bombo:${slug}` : `sala:${slug}`;

      const ready = (async () => {
        if (role === 'player') await ensureSession();
        else if (!(await sb.auth.getSession()).data.session) throw new BackendError('Sin sesión de organizador');
        await sb.realtime.setAuth(); // token de la sesión antes de unirse (lo pide la autorización de Realtime)
        if (closed) return;
        listen = sb.channel(listenTopic, { config: { private: true } });
        listen.on('broadcast', { event: '*' }, (m) => msgCbs.forEach((cb) => cb(m.event, m.payload)));
        // El cliente reintenta solo la unión tras un error; la retrollamada se repite en cada intento.
        listen.subscribe((st) => {
          setStatus(st === 'SUBSCRIBED' ? 'online' : 'offline');
        });
        out = sb.channel(sendTopic, { config: { private: true } });
        // La TV se une al canal del bombo para enviar por WebSocket. El móvil no se une a la
        // sala (no recibe lo de los demás): envía por REST, que solo requiere permiso de envío.
        if (role === 'host') out.subscribe();
      })().catch(() => setStatus('offline'));

      return {
        onMessage(cb) { msgCbs.push(cb); },
        onStatus(cb) { statusCbs.push(cb); cb(status); },
        async send(event, payload) {
          await ready;
          if (!out || closed) return false;
          if (out.state === 'joined') return (await out.send({ type: 'broadcast', event, payload })) === 'ok';
          return out.httpSend(event, payload).then(() => true, () => false);
        },
        close() {
          closed = true;
          for (const ch of [listen, out]) if (ch) sb.removeChannel(ch);
        },
      };
    },
  };
}

export type { CardRow };
