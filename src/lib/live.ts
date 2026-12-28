// Comunicación en tiempo real entre la pantalla del bombo (TV) y los móviles.
//
// Dos canales por evento:
//  - «bombo:<slug>» (TV → móviles): la TV publica el ESTADO COMPLETO de la partida
//    (todas las bolas extraídas, ganadores, fase). Cada mensaje es idempotente: un móvil
//    que se reconecta o llega tarde queda al día con el siguiente. Latido cada 15 s y
//    reenvío cuando un móvil saluda.
//  - «sala:<slug>» (móviles → TV): avisos de los jugadores (saludo, toque de tótem,
//    reacciones, canto de línea/bingo). Los móviles solo envían; no reciben lo que mandan los demás.
//
// La partida no depende de este canal: si falla, el bombo sigue igual y los móviles
// siguen marcando a mano (decisión D12). Aquí solo hay lógica; el transporte
// (Supabase Realtime o BroadcastChannel en modo demo) lo pone el backend.
import { TOTAL_BALLS } from './cards';

export const HEARTBEAT_MS = 15_000;
/** Mínimo entre dos reenvíos provocados por saludos de móviles. */
export const HOLA_REPLY_MIN_MS = 2_000;
// Toques de tótem. El jugador puede tocar sin límite: el móvil agrupa los toques y envía
// como mucho un mensaje por intervalo con el número de toques. Supabase (plan gratuito)
// admite 100 mensajes/s de media en el proyecto, y cada toque cuenta 2 (envío + la TV);
// si se supera, desconecta. Con 1 s y 40 móviles tocando sin parar serían 80/s, así que
// la TV alarga el intervalo cuando sube la demanda (campo `tq` del estado).
/** Intervalo normal entre envíos de toques de un móvil. */
export const TOQUE_MIN_MS = 1_000;
/** Intervalo máximo, con mucha demanda. */
export const TOQUE_MAX_MS = 3_000;
/** Toques que caben en un envío. */
export const TOQUE_MAX_N = 20;
/** Separación mínima que acepta la TV entre dos envíos del mismo cartón (margen para el retardo de red). */
export const TOQUE_HOST_GAP_MS = 600;
/** Ventana con la que la TV mide la demanda de toques. */
export const TOQUE_WINDOW_MS = 10_000;
// Reacciones: van en el mismo envío que los toques, así que no añaden mensajes al límite.
/** Reacciones que se pueden lanzar durante el revelado. El orden es el del protocolo. */
export const REACCIONES = ['🤣', '😱', '🔥', '🍇', '🥂'] as const;
/** Reacciones de cada tipo que caben en un envío. */
export const REACCION_MAX_N = 5;
/** Enfriamiento por cartón de los cantos (evita repeticiones por toques nerviosos). */
export const CANTO_COOLDOWN_MS = 3_000;
const MAX_CARD = 999;

export const BOMBO_EVENT = 'estado';
export type LivePhase = 'ready' | 'playing' | 'finished';
export type LiveStatus = 'connecting' | 'online' | 'offline';

/** Estado de la partida que publica la TV. */
export interface LiveState {
  v: 1;
  seed: string; // semilla de cartones: si no coincide con la del móvil, el móvil está desfasado
  game: string; // identificador de la partida (fecha de inicio ISO); '' si no ha empezado
  drawn: number[]; // bolas extraídas, en orden
  line: number[]; // cartones con línea dada por buena
  bingo: number[]; // cartones con bingo dado por bueno
  phase: LivePhase;
  at: number; // reloj de la TV (ms): ordena los mensajes de una misma partida
  tq?: number; // intervalo entre envíos de toques que pide la TV (ms)
  rx?: number; // bola cuyo contenido se acaba de revelar: admite reacciones
  th?: Record<number, string>; // miniaturas de bolas ya reveladas (URLs firmadas o portadas Deezer)
}
export type LiveStateInput = Omit<LiveState, 'v' | 'at' | 'tq'>;

export type CantoKind = 'linea' | 'bingo';
/** Reacciones de un envío: a qué bola y cuántas de cada tipo (en el orden de REACCIONES). */
export interface Reacciones { ball: number; r: number[] }
export type SalaEvent =
  | { t: 'hola' }
  | { t: 'toque'; card: number; n: number; rx?: Reacciones }
  | { t: 'canto'; card: number; kind: CantoKind };

/** Transporte: lo implementa cada backend. */
export interface LiveLink {
  /** Mensajes recibidos (TV: los de la sala; móvil: los del bombo). */
  onMessage(cb: (event: string, payload: unknown) => void): void;
  onStatus(cb: (s: LiveStatus) => void): void;
  /** Envía (TV: al bombo; móvil: a la sala). Devuelve si el servidor lo aceptó. */
  send(event: string, payload: unknown): Promise<boolean>;
  close(): void;
}

// ---------- validación (los mensajes vienen de la red: no se confía en ellos) ----------

const isInt = (x: unknown, min: number, max: number): x is number =>
  typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;
const intList = (x: unknown, min: number, max: number, maxLen: number): x is number[] =>
  Array.isArray(x) && x.length <= maxLen && x.every((n) => isInt(n, min, max)) && new Set(x).size === x.length;
const str = (x: unknown, maxLen: number): x is string => typeof x === 'string' && x.length <= maxLen;

const SAFE_THUMB_RE = /^(https?:\/\/|blob:|data:image\/)/i;
function parseThumbs(p: unknown): Record<number, string> | undefined {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return undefined;
  const out: Record<number, string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(p as Record<string, unknown>)) {
    const n = Number(k);
    if (!isInt(n, 1, TOTAL_BALLS) || !str(v, 600) || !SAFE_THUMB_RE.test(v)) continue;
    out[n] = v;
    if (++count >= TOTAL_BALLS) break;
  }
  return count > 0 ? out : undefined;
}

export function parseState(p: unknown): LiveState | null {
  if (!p || typeof p !== 'object') return null;
  const o = p as Record<string, unknown>;
  if (o.v !== 1 || !str(o.seed, 100) || !o.seed || !str(o.game, 40)) return null;
  if (!intList(o.drawn, 1, TOTAL_BALLS, TOTAL_BALLS)) return null;
  if (!intList(o.line, 1, MAX_CARD, 100) || !intList(o.bingo, 1, MAX_CARD, 100)) return null;
  if (o.phase !== 'ready' && o.phase !== 'playing' && o.phase !== 'finished') return null;
  if (typeof o.at !== 'number' || !Number.isFinite(o.at)) return null;
  const tq = isInt(o.tq, TOQUE_MIN_MS, 10 * TOQUE_MAX_MS) ? o.tq : undefined;
  const rx = isInt(o.rx, 1, TOTAL_BALLS) ? o.rx : undefined;
  const th = parseThumbs(o.th);
  return {
    v: 1, seed: o.seed, game: o.game, drawn: o.drawn, line: o.line, bingo: o.bingo, phase: o.phase, at: o.at,
    ...(tq ? { tq } : {}), ...(rx ? { rx } : {}), ...(th ? { th } : {}),
  };
}

function parseReacciones(p: unknown): Reacciones | null {
  if (!p || typeof p !== 'object') return null;
  const o = p as Record<string, unknown>;
  if (!isInt(o.ball, 1, TOTAL_BALLS) || !Array.isArray(o.r) || o.r.length !== REACCIONES.length) return null;
  const r = o.r.map((n) => (isInt(n, 0, 1_000_000) ? Math.min(n, REACCION_MAX_N) : 0));
  return r.some((n) => n > 0) ? { ball: o.ball, r } : null;
}

export function parseSala(event: string, p: unknown): SalaEvent | null {
  const o = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
  if (event === 'hola') return { t: 'hola' };
  if (event === 'toque' && isInt(o.card, 1, MAX_CARD)) {
    // Sin `n` (versiones anteriores del móvil) cuenta como un toque; un valor raro se acota.
    // Cero solo vale si el envío trae reacciones.
    const rx = parseReacciones(o.rx);
    const n = isInt(o.n, 1, 1_000_000) ? Math.min(o.n, TOQUE_MAX_N) : rx && o.n === 0 ? 0 : 1;
    return { t: 'toque', card: o.card, n, ...(rx ? { rx } : {}) };
  }
  if (event === 'canto' && isInt(o.card, 1, MAX_CARD) && (o.kind === 'linea' || o.kind === 'bingo')) {
    return { t: 'canto', card: o.card, kind: o.kind };
  }
  return null;
}

/** ¿Debe `next` sustituir a `cur`? Partida más reciente, o la misma con reloj igual o posterior. */
export function isNewer(cur: LiveState | null, next: LiveState): boolean {
  if (!cur || cur.seed !== next.seed) return true;
  if (next.game !== cur.game) return next.game > cur.game; // fechas ISO: el orden de texto es el temporal
  return next.at >= cur.at;
}

type Clock = () => number;
const sameState = (a: LiveStateInput, b: LiveStateInput) => JSON.stringify(a) === JSON.stringify(b);

// ---------- lado TV ----------

export class LiveHost {
  status: LiveStatus = 'connecting';
  private last: LiveStateInput | null = null;
  private lastSentAt = -Infinity;
  private pendingReply: ReturnType<typeof setTimeout> | null = null;
  private heartbeat: ReturnType<typeof setInterval>;
  private lastToque = new Map<number, number>();
  private toqueLog: number[] = [];
  /** Intervalo de toques que se pide a los móviles. */
  tq = TOQUE_MIN_MS;
  private lastCanto = new Map<string, number>();
  private eventCbs: ((e: SalaEvent) => void)[] = [];
  private statusCbs: ((s: LiveStatus) => void)[] = [];

  constructor(private link: LiveLink, private now: Clock = Date.now) {
    link.onStatus((s) => {
      const wasOnline = this.status === 'online';
      this.status = s;
      this.statusCbs.forEach((cb) => cb(s));
      if (s === 'online' && !wasOnline) this.resend(); // al (re)conectar, poner al día a la sala
    });
    link.onMessage((event, payload) => this.receive(event, payload));
    this.heartbeat = setInterval(() => { this.adjustToque(); this.resend(); }, HEARTBEAT_MS);
  }

  /** Publica el estado si ha cambiado. */
  publish(s: LiveStateInput) {
    if (this.last && sameState(this.last, s)) return;
    this.last = JSON.parse(JSON.stringify(s)); // copia plana (los proxies de Svelte no se clonan)
    this.resend();
  }

  onEvent(cb: (e: SalaEvent) => void) { this.eventCbs.push(cb); }
  onStatus(cb: (s: LiveStatus) => void) { this.statusCbs.push(cb); cb(this.status); }

  close() {
    clearInterval(this.heartbeat);
    if (this.pendingReply) clearTimeout(this.pendingReply);
    this.link.close();
  }

  private resend() {
    if (!this.last) return;
    if (this.pendingReply) { clearTimeout(this.pendingReply); this.pendingReply = null; }
    this.lastSentAt = this.now();
    const msg: LiveState = { v: 1, ...this.last, at: this.lastSentAt, tq: this.tq };
    this.link.send(BOMBO_EVENT, msg).catch(() => {});
  }

  private receive(event: string, payload: unknown) {
    const e = parseSala(event, payload);
    if (!e) return;
    const t = this.now();
    if (e.t === 'hola') {
      // Varios móviles pueden saludar a la vez: un único reenvío como mucho cada HOLA_REPLY_MIN_MS.
      const wait = this.lastSentAt + HOLA_REPLY_MIN_MS - t;
      if (wait <= 0) this.resend();
      else if (!this.pendingReply) this.pendingReply = setTimeout(() => { this.pendingReply = null; this.resend(); }, wait);
      return;
    }
    if (e.t === 'toque') {
      if (t - (this.lastToque.get(e.card) ?? -Infinity) < TOQUE_HOST_GAP_MS) return;
      this.lastToque.set(e.card, t);
      this.toqueLog.push(t);
      this.adjustToque();
    } else {
      const k = `${e.card}:${e.kind}`;
      if (t - (this.lastCanto.get(k) ?? -Infinity) < CANTO_COOLDOWN_MS) return;
      this.lastCanto.set(k, t);
    }
    this.eventCbs.forEach((cb) => cb(e));
  }

  /**
   * Ajusta el intervalo de toques según la demanda: envíos por segundo que habría con el
   * intervalo normal (≈ móviles tocando a la vez). Más de 20 → 2 s; más de 30 → 3 s.
   */
  private adjustToque() {
    const t = this.now();
    this.toqueLog = this.toqueLog.filter((x) => t - x < TOQUE_WINDOW_MS);
    const demand = (this.toqueLog.length / (TOQUE_WINDOW_MS / 1000)) * (this.tq / TOQUE_MIN_MS);
    const tq = demand > 30 ? TOQUE_MAX_MS : demand > 20 ? 2_000 : TOQUE_MIN_MS;
    if (tq !== this.tq) { this.tq = tq; this.resend(); }
  }
}

// ---------- lado móvil ----------

export class LivePlayer {
  status: LiveStatus = 'connecting';
  state: LiveState | null = null;
  private lastToqueSent = -Infinity;
  private toquesPending = 0;
  private toqueCard = 0;
  private reacPending: Reacciones | null = null;
  private toqueTimer: ReturnType<typeof setTimeout> | null = null;
  private lastCanto = new Map<CantoKind, number>();
  private cbs: (() => void)[] = [];

  /** `seed`: semilla de cartones del móvil; los estados de otra semilla se ignoran. */
  constructor(private link: LiveLink, private seed: string, private now: Clock = Date.now) {
    link.onStatus((s) => {
      const wasOnline = this.status === 'online';
      this.status = s;
      if (s === 'online' && !wasOnline) this.link.send('hola', {}).catch(() => {});
      this.emit();
    });
    link.onMessage((event, payload) => {
      if (event !== BOMBO_EVENT) return;
      const s = parseState(payload);
      if (!s || s.seed !== this.seed || !isNewer(this.state, s)) return;
      this.state = s;
      this.emit();
    });
  }

  onChange(cb: () => void) { this.cbs.push(cb); cb(); }

  /**
   * Toque de tótem. Sin límite para el jugador: el primero sale enseguida y los siguientes
   * se agrupan en un envío por intervalo (el que pida la TV). Devuelve false si no hay conexión.
   */
  toque(card: number): boolean {
    if (this.status !== 'online') return false;
    this.toquesPending++;
    this.programar(card);
    return true;
  }

  /**
   * Reacción al contenido recién revelado (`tipo`: posición en REACCIONES). Comparte envío con
   * los toques. Devuelve false si no hay conexión o la TV no admite reacciones en este momento.
   */
  reaccion(card: number, tipo: number): boolean {
    const ball = this.state?.rx;
    if (this.status !== 'online' || !ball || !REACCIONES[tipo]) return false;
    if (this.reacPending?.ball !== ball) this.reacPending = { ball, r: REACCIONES.map(() => 0) };
    this.reacPending.r[tipo] = Math.min(REACCION_MAX_N, this.reacPending.r[tipo] + 1);
    this.programar(card);
    return true;
  }

  private programar(card: number) {
    this.toqueCard = card;
    if (this.toqueTimer) return;
    const wait = Math.max(0, this.lastToqueSent + (this.state?.tq ?? TOQUE_MIN_MS) - this.now());
    this.toqueTimer = setTimeout(() => this.flushToques(), wait);
  }

  private flushToques() {
    this.toqueTimer = null;
    const rx = this.reacPending;
    if (!this.toquesPending && !rx) return;
    const n = Math.min(this.toquesPending, TOQUE_MAX_N);
    this.toquesPending = 0;
    this.reacPending = null;
    this.lastToqueSent = this.now();
    this.link.send('toque', { card: this.toqueCard, n, ...(rx ? { rx } : {}) }).catch(() => {});
  }

  /** Indica si ya se envió un canto de este tipo dentro de la ventana de enfriamiento. */
  enEnfriamiento(kind: CantoKind): boolean {
    return this.now() - (this.lastCanto.get(kind) ?? -Infinity) < CANTO_COOLDOWN_MS;
  }

  /** Avisa a la TV de que este cartón canta línea o bingo. */
  async canto(card: number, kind: CantoKind): Promise<boolean> {
    if (this.enEnfriamiento(kind)) return false;
    const t = this.now();
    this.lastCanto.set(kind, t);
    const ok = await this.link.send('canto', { card, kind }).catch(() => false);
    if (!ok && this.lastCanto.get(kind) === t) this.lastCanto.delete(kind);
    return ok;
  }

  close() {
    if (this.toqueTimer) clearTimeout(this.toqueTimer);
    this.cbs = []; this.link.close();
  }

  private emit() { this.cbs.forEach((cb) => cb()); }
}
