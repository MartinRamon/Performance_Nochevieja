import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { randomCode } from '../rng';
import { DEFAULT_SETTINGS, type BingoEvent, type CardRow, type Category, type EventPatch, type Item, type ItemPatch, type NewItem, type PublicEvent, type UploadContext } from '../types';
import { BackendError, type Backend } from './types';

const BUCKET = 'media';

function fail(error: { message: string } | null): void {
  if (error) throw new BackendError(error.message);
}

function normalizeEvent(row: any): BingoEvent {
  return { ...row, settings: { ...DEFAULT_SETTINGS, ...(row.settings ?? {}) } };
}

export function createSupabaseBackend(url: string, key: string): Backend {
  const sb: SupabaseClient = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });

  async function ensureSession(): Promise<string> {
    const { data } = await sb.auth.getSession();
    if (data.session) return data.session.user.id;
    // Requiere "Allow anonymous sign-ins" activado en Supabase > Authentication.
    const res = await sb.auth.signInAnonymously();
    fail(res.error);
    return res.data.user!.id;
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
    async listCategories(eventId) {
      const { data, error } = await sb.from('categories').select('*').eq('event_id', eventId)
        .order('sort').order('name');
      fail(error);
      return (data ?? []) as Category[];
    },
    async addCategory(eventId, name) {
      const { data: last } = await sb.from('categories').select('sort').eq('event_id', eventId)
        .order('sort', { ascending: false }).limit(1);
      const sort = ((last?.[0]?.sort as number | undefined) ?? 0) + 1;
      const { error } = await sb.from('categories').insert({ event_id: eventId, name, sort });
      fail(error);
    },
    async renameCategory(id, name) {
      const { error } = await sb.from('categories').update({ name }).eq('id', id);
      fail(error);
    },
    async deleteCategory(id) {
      const { error } = await sb.from('categories').delete().eq('id', id);
      if (error?.code === '23503') throw new BackendError('La categoría tiene contenido asociado: muévelo o bórralo antes.');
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
      const { data, error } = await sb.from('cards').select('number, player_name, channel, claimed_at')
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
      const path = `${uid}/${crypto.randomUUID()}.${ext}`;
      const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType, upsert: false });
      fail(error);
      return path;
    },
    async submitItem(slug, code, item: NewItem) {
      await ensureSession();
      fail((await sb.rpc('submit_item', { p_slug: slug, p_code: code, p_item: item })).error);
    },
    async claimCard(slug, playerName) {
      const { data, error } = await sb.rpc('claim_card', { p_slug: slug, p_name: playerName });
      fail(error);
      return data as number;
    },
  };
}

export type { CardRow };
