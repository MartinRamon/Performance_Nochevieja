// Síntesis de voz con ElevenLabs + caché persistente en IndexedDB para latencia 0 ms
// y funcionamiento sin conexión durante la partida (principio D12).
// La clave API solo se guarda en el navegador de la TV: nunca viaja a GitHub ni a Supabase.
import { del, get, keys, set } from 'idb-keyval';
import { TOTAL_BALLS } from './cards';
import { FRASES, FRASES_BOLA } from './presentador';

export type ElevenModel = 'eleven_flash_v2_5' | 'eleven_multilingual_v2';

export interface ElevenConfig {
  apiKey: string;
  voiceId: string;
  model: ElevenModel;
  stability: number;
  /** Velocidad nativa de habla en ElevenLabs (0.7–1.2; por defecto 0.86, más pausada). */
  speed?: number;
}

export interface ElevenVoice {
  voice_id: string;
  name: string;
  category?: string;
}

const API_BASE = 'https://api.elevenlabs.io/v1';
const CACHE_PREFIX = 'tts:el:';
export const ELEVEN_SPEED_DEFAULT = 0.86;

export function cacheKeyEleven(voiceId: string, model: ElevenModel, text: string, speed = ELEVEN_SPEED_DEFAULT): string {
  const norm = text.trim().replace(/\s+/g, ' ').toLowerCase();
  const sp = Math.round(speed * 100);
  return `${CACHE_PREFIX}${voiceId}:${model}:${sp}:${norm}`;
}

export function isElevenReady(cfg: Partial<ElevenConfig> | null | undefined): cfg is ElevenConfig {
  return !!cfg && typeof cfg.apiKey === 'string' && cfg.apiKey.trim().length > 0
    && typeof cfg.voiceId === 'string' && cfg.voiceId.trim().length > 0;
}

/** Lista las voces de la cuenta (incluidos clones propios) para elegirlas desde un desplegable. */
export async function listarVocesEleven(apiKey: string, fetchImpl: typeof fetch = fetch): Promise<ElevenVoice[]> {
  const key = apiKey.trim();
  if (!key) throw new Error('Introduce primero la clave API de ElevenLabs.');
  const res = await fetchImpl(`${API_BASE}/voices`, {
    headers: { 'xi-api-key': key, Accept: 'application/json' },
  });
  if (!res.ok) {
    if (res.status === 401) throw new Error('Clave API de ElevenLabs no válida (401).');
    throw new Error(`ElevenLabs respondió con error ${res.status}.`);
  }
  const data = (await res.json()) as { voices?: ElevenVoice[] };
  const list = Array.isArray(data.voices) ? data.voices : [];
  // Clones propios primero para encontrarlos enseguida.
  return list.sort((a, b) => Number(b.category === 'cloned') - Number(a.category === 'cloned') || a.name.localeCompare(b.name));
}

/**
 * Devuelve un Blob MP3 para `text` (primero desde IndexedDB; si no está, lo pide a ElevenLabs y lo guarda).
 */
export async function sintetizarEleven(
  text: string,
  cfg: ElevenConfig,
  opts: { signal?: AbortSignal; fetchImpl?: typeof fetch; useCache?: boolean } = {},
): Promise<Blob> {
  const speed = Math.max(0.7, Math.min(1.2, cfg.speed ?? ELEVEN_SPEED_DEFAULT));
  const key = cacheKeyEleven(cfg.voiceId.trim(), cfg.model, text, speed);
  const useCache = opts.useCache !== false;
  if (useCache) {
    try {
      const cached = await get<Blob>(key);
      if (cached && cached.size > 0) return cached;
    } catch { /* IndexedDB no disponible: seguir por red */ }
  }
  const fetchImpl = opts.fetchImpl ?? fetch;
  const url = `${API_BASE}/text-to-speech/${encodeURIComponent(cfg.voiceId.trim())}?output_format=mp3_44100_128`;
  const res = await fetchImpl(url, {
    method: 'POST',
    signal: opts.signal,
    headers: {
      'xi-api-key': cfg.apiKey.trim(),
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({
      text: text.trim(),
      model_id: cfg.model,
      voice_settings: {
        stability: Math.max(0, Math.min(1, cfg.stability)),
        similarity_boost: 0.8,
        style: 0.35,
        speed,
        use_speaker_boost: true,
      },
    }),
  });
  if (!res.ok) {
    if (res.status === 401) throw new Error('Clave API de ElevenLabs no válida (401).');
    if (res.status === 429) throw new Error('Límite de peticiones o créditos de ElevenLabs alcanzado (429).');
    throw new Error(`Error de ElevenLabs (${res.status}).`);
  }
  const blob = await res.blob();
  if (!blob.size) throw new Error('ElevenLabs devolvió un audio vacío.');
  if (useCache) {
    try { await set(key, blob); } catch { /* cuota llena: se reproduce igual sin cachear */ }
  }
  return blob;
}

/**
 * Frases candidatas para precargar antes de la fiesta: las 50 bolas (con sus apodos)
 * y todas las frases fijas del guion que no dependen del nombre de un jugador.
 */
export function frasesPrecarga(): string[] {
  const out = new Set<string>();
  for (let n = 1; n <= TOTAL_BALLS; n++) {
    out.add(FRASES_BOLA[n] ?? `¡El ${n}!`);
  }
  for (const f of FRASES) {
    if (!/\{/.test(f.t)) out.add(f.t);
  }
  return [...out];
}

export async function contarCacheEleven(): Promise<number> {
  try {
    return (await keys()).filter((k) => String(k).startsWith(CACHE_PREFIX)).length;
  } catch {
    return 0;
  }
}

export async function limpiarCacheEleven(): Promise<number> {
  const ks = (await keys()).filter((k) => String(k).startsWith(CACHE_PREFIX));
  for (const k of ks) await del(k);
  return ks.length;
}
