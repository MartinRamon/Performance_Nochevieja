// Comunicación en tiempo real entre la pantalla del bombo (TV) y los móviles.
//
// Dos canales por evento:
//  - «bombo:<slug>» (TV → móviles): la TV publica el ESTADO COMPLETO de la partida
//    (todas las bolas extraídas, ganadores, fase). Cada mensaje es idempotente: un móvil
//    que se reconecta o llega tarde queda al día con el siguiente. Latido cada 15 s y
//    reenvío cuando un móvil saluda.
//  - «sala:<slug>» (móviles → TV): avisos de los jugadores (saludo, toque de tótem,
//    canto de línea/bingo). Los móviles solo envían; no reciben lo que mandan los demás.
//
// La partida no depende de este canal: si falla, el bombo sigue igual y los móviles
// siguen marcando a mano (decisión D12). Aquí solo hay lógica; el transporte
// (Supabase Realtime o BroadcastChannel en modo demo) lo pone el backend.
import { TOTAL_BALLS } from './cards';

export const HEARTBEAT_MS = 15_000;
/** Mínimo entre dos reenvíos provocados por saludos de móviles. */
export const HOLA_REPLY_MIN_MS = 2_000;
/** Enfriamiento por cartón de los toques de tótem (límite de mensajes, ver docs/IDEAS_FRONTEND.md §2.3). */
export const TOQUE_COOLDOWN_MS = 8_000;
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
}
export type LiveStateInput = Omit<LiveState, 'v' | 'at'>;

export type CantoKind = 'linea' | 'bingo';
export type SalaEvent =
  | { t: 'hola' }
  | { t: 'toque'; card: number }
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

export function parseState(p: unknown): LiveState | null {
  if (!p || typeof p !== 'object') return null;
  const o = p as Record<string, unknown>;
  if (o.v !== 1 || !str(o.seed, 100) || !o.seed || !str(o.game, 40)) return null;
  if (!intList(o.drawn, 1, TOTAL_BALLS, TOTAL_BALLS)) return null;
  if (!intList(o.line, 1, MAX_CARD, 100) || !intList(o.bingo, 1, MAX_CARD, 100)) return null;
  if (o.phase !== 'ready' && o.phase !== 'playing' && o.phase !== 'finished') return null;
  if (typeof o.at !== 'number' || !Number.isFinite(o.at)) return null;
  return { v: 1, seed: o.seed, game: o.game, drawn: o.drawn, line: o.line, bingo: o.bingo, phase: o.phase, at: o.at };
}

export function parseSala(event: string, p: unknown): SalaEvent | null {
  const o = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
  if (event === 'hola') return { t: 'hola' };
  if (event === 'toque' && isInt(o.card, 1, MAX_CARD)) return { t: 'toque', card: o.card };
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
    this.heartbeat = setInterval(() => this.resend(), HEARTBEAT_MS);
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
    const msg: LiveState = { v: 1, ...this.last, at: this.lastSentAt };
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
      if (t - (this.lastToque.get(e.card) ?? -Infinity) < TOQUE_COOLDOWN_MS) return;
      this.lastToque.set(e.card, t);
    } else {
      const k = `${e.card}:${e.kind}`;
      if (t - (this.lastCanto.get(k) ?? -Infinity) < CANTO_COOLDOWN_MS) return;
      this.lastCanto.set(k, t);
    }
    this.eventCbs.forEach((cb) => cb(e));
  }
}

// ---------- lado móvil ----------

export class LivePlayer {
  status: LiveStatus = 'connecting';
  state: LiveState | null = null;
  private lastToque = -Infinity;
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

  /** Toque de tótem. Devuelve false si está en enfriamiento o no se pudo enviar. */
  async toque(card: number): Promise<boolean> {
    const t = this.now();
    if (t - this.lastToque < TOQUE_COOLDOWN_MS) return false;
    this.lastToque = t;
    return this.link.send('toque', { card }).catch(() => false);
  }

  /** Avisa a la TV de que este cartón canta línea o bingo. */
  async canto(card: number, kind: CantoKind): Promise<boolean> {
    const t = this.now();
    if (t - (this.lastCanto.get(kind) ?? -Infinity) < CANTO_COOLDOWN_MS) return false;
    this.lastCanto.set(kind, t);
    return this.link.send('canto', { card, kind }).catch(() => false);
  }

  close() { this.cbs = []; this.link.close(); }

  private emit() { this.cbs.forEach((cb) => cb()); }
}
