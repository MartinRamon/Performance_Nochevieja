import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BOMBO_EVENT, CANTO_COOLDOWN_MS, HEARTBEAT_MS, HOLA_REPLY_MIN_MS, LiveHost, LivePlayer, TOQUE_COOLDOWN_MS,
  isNewer, parseSala, parseState, type LiveLink, type LiveState, type LiveStateInput, type LiveStatus,
} from '../src/lib/live';

/** Transporte falso: registra lo enviado y permite inyectar mensajes y estados. */
function fakeLink() {
  const sent: { event: string; payload: any }[] = [];
  let onMsg: (e: string, p: unknown) => void = () => {};
  let onSt: (s: LiveStatus) => void = () => {};
  let ok = true;
  const link: LiveLink = {
    onMessage(cb) { onMsg = cb; },
    onStatus(cb) { onSt = cb; },
    async send(event, payload) { sent.push({ event, payload }); return ok; },
    close: vi.fn(),
  };
  return {
    link, sent,
    receive: (e: string, p: unknown) => onMsg(e, p),
    status: (s: LiveStatus) => onSt(s),
    failSends: () => { ok = false; },
  };
}

const base: LiveStateInput = { seed: 'semilla', game: '2026-12-31T22:00:00.000Z', drawn: [5, 17], line: [], bingo: [], phase: 'playing' };
const full = (o: Partial<LiveState> = {}): LiveState => ({ v: 1, ...base, at: 1000, ...o });

describe('validación de mensajes', () => {
  it('acepta un estado correcto', () => {
    expect(parseState(full())).toEqual(full());
  });
  it.each([
    ['versión desconocida', { v: 2 }],
    ['bola fuera de rango', { drawn: [0] }],
    ['bola 91', { drawn: [91] }],
    ['bolas repetidas', { drawn: [3, 3] }],
    ['bola no entera', { drawn: [2.5] }],
    ['fase desconocida', { phase: 'pausa' }],
    ['semilla vacía', { seed: '' }],
    ['reloj no numérico', { at: 'ayer' }],
    ['cartón ganador 0', { line: [0] }],
  ])('rechaza %s', (_, o) => {
    expect(parseState({ ...full(), ...o })).toBeNull();
  });
  it('rechaza cargas que no son objetos', () => {
    expect(parseState(null)).toBeNull();
    expect(parseState('x')).toBeNull();
  });
  it('valida los eventos de la sala', () => {
    expect(parseSala('hola', undefined)).toEqual({ t: 'hola' });
    expect(parseSala('toque', { card: 7 })).toEqual({ t: 'toque', card: 7 });
    expect(parseSala('canto', { card: 7, kind: 'bingo' })).toEqual({ t: 'canto', card: 7, kind: 'bingo' });
    expect(parseSala('canto', { card: 7, kind: 'pleno' })).toBeNull();
    expect(parseSala('toque', { card: 0 })).toBeNull();
    expect(parseSala('toque', { card: '7' })).toBeNull();
    expect(parseSala('otro', {})).toBeNull();
  });
});

describe('orden de los estados', () => {
  it('dentro de una partida gana el reloj posterior (o igual: latido)', () => {
    expect(isNewer(full({ at: 1000 }), full({ at: 999 }))).toBe(false);
    expect(isNewer(full({ at: 1000 }), full({ at: 1000 }))).toBe(true);
    expect(isNewer(full({ at: 1000 }), full({ at: 2000 }))).toBe(true);
  });
  it('una partida nueva sustituye a la anterior aunque su reloj sea menor; una antigua no', () => {
    const later = '2026-12-31T23:30:00.000Z';
    expect(isNewer(full({ at: 5000 }), full({ game: later, at: 10 }))).toBe(true);
    expect(isNewer(full({ game: later, at: 10 }), full({ at: 5000 }))).toBe(false);
  });
});

describe('LiveHost (pantalla del bombo)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('publica solo cuando el estado cambia y con el reloj actual', () => {
    const f = fakeLink();
    const h = new LiveHost(f.link, () => Date.now());
    h.publish(base);
    h.publish({ ...base, drawn: [5, 17] }); // igual: no se reenvía
    h.publish({ ...base, drawn: [5, 17, 40] });
    expect(f.sent.map((m) => m.payload.drawn)).toEqual([[5, 17], [5, 17, 40]]);
    expect(f.sent.every((m) => m.event === BOMBO_EVENT && parseState(m.payload))).toBe(true);
    h.close();
  });

  it('no queda afectado si el llamante modifica después el objeto publicado', () => {
    const f = fakeLink();
    const h = new LiveHost(f.link);
    const s = { ...base, drawn: [1] };
    h.publish(s);
    s.drawn.push(2);
    vi.advanceTimersByTime(HEARTBEAT_MS);
    expect(f.sent.at(-1)!.payload.drawn).toEqual([1]);
    h.close();
  });

  it('envía un latido periódico con el último estado', () => {
    const f = fakeLink();
    const h = new LiveHost(f.link);
    h.publish(base);
    vi.advanceTimersByTime(HEARTBEAT_MS * 3);
    expect(f.sent).toHaveLength(4);
    h.close();
    vi.advanceTimersByTime(HEARTBEAT_MS * 3);
    expect(f.sent).toHaveLength(4);
    expect(f.link.close).toHaveBeenCalled();
  });

  it('reenvía al (re)conectar', () => {
    const f = fakeLink();
    const h = new LiveHost(f.link);
    h.publish(base);
    f.status('online');
    f.status('offline');
    f.status('online');
    expect(f.sent).toHaveLength(3);
    h.close();
  });

  it('agrupa los saludos de muchos móviles en un solo reenvío', () => {
    const f = fakeLink();
    const h = new LiveHost(f.link);
    h.publish(base); // envío 1
    for (let i = 0; i < 30; i++) f.receive('hola', {});
    expect(f.sent).toHaveLength(1);
    vi.advanceTimersByTime(HOLA_REPLY_MIN_MS);
    expect(f.sent).toHaveLength(2);
    vi.advanceTimersByTime(HOLA_REPLY_MIN_MS);
    f.receive('hola', {}); // ya pasó el mínimo: respuesta inmediata
    expect(f.sent).toHaveLength(3);
    h.close();
  });

  it('limita toques y cantos por cartón e ignora mensajes no válidos', () => {
    const f = fakeLink();
    const h = new LiveHost(f.link);
    const got: unknown[] = [];
    h.onEvent((e) => got.push(e));
    f.receive('toque', { card: 3 });
    f.receive('toque', { card: 3 }); // en enfriamiento
    f.receive('toque', { card: 4 });
    f.receive('canto', { card: 3, kind: 'linea' });
    f.receive('canto', { card: 3, kind: 'linea' }); // repetido
    f.receive('canto', { card: 3, kind: 'bingo' }); // otro tipo: pasa
    f.receive('canto', { card: 'x', kind: 'linea' });
    f.receive('estado', full());
    expect(got).toEqual([
      { t: 'toque', card: 3 }, { t: 'toque', card: 4 },
      { t: 'canto', card: 3, kind: 'linea' }, { t: 'canto', card: 3, kind: 'bingo' },
    ]);
    vi.advanceTimersByTime(Math.max(TOQUE_COOLDOWN_MS, CANTO_COOLDOWN_MS));
    f.receive('toque', { card: 3 });
    f.receive('canto', { card: 3, kind: 'linea' });
    expect(got).toHaveLength(6);
    h.close();
  });
});

describe('LivePlayer (móvil)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('saluda al conectar y adopta solo estados válidos, de su semilla y más recientes', () => {
    const f = fakeLink();
    const p = new LivePlayer(f.link, 'semilla');
    let changes = 0;
    p.onChange(() => changes++);
    f.status('online');
    expect(f.sent).toEqual([{ event: 'hola', payload: {} }]);
    f.receive(BOMBO_EVENT, full({ at: 2000 }));
    f.receive(BOMBO_EVENT, full({ at: 1000, drawn: [1] })); // antiguo (desordenado)
    f.receive(BOMBO_EVENT, full({ seed: 'otra', at: 3000 })); // otros cartones
    f.receive(BOMBO_EVENT, { basura: true });
    f.receive('toque', { card: 1 }); // evento que no es del bombo
    expect(p.state?.at).toBe(2000);
    expect(p.state?.drawn).toEqual([5, 17]);
    expect(p.status).toBe('online');
    expect(changes).toBe(3); // inicial + online + estado
    p.close();
  });

  it('respeta los enfriamientos de toque y canto', async () => {
    const f = fakeLink();
    const p = new LivePlayer(f.link, 'semilla', () => Date.now());
    expect(await p.toque(7)).toBe(true);
    expect(await p.toque(7)).toBe(false);
    expect(await p.canto(7, 'linea')).toBe(true);
    expect(await p.canto(7, 'linea')).toBe(false);
    expect(await p.canto(7, 'bingo')).toBe(true);
    vi.advanceTimersByTime(TOQUE_COOLDOWN_MS);
    expect(await p.toque(7)).toBe(true);
    expect(f.sent.map((m) => m.event)).toEqual(['toque', 'canto', 'canto', 'toque']);
    p.close();
  });

  it('informa del fallo de envío', async () => {
    const f = fakeLink();
    f.failSends();
    const p = new LivePlayer(f.link, 'semilla');
    expect(await p.canto(2, 'bingo')).toBe(false);
    p.close();
  });
});
