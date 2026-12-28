import { describe, expect, it } from 'vitest';
import { NUMBERS_PER_CARD, NUMBERS_PER_ROW, TOTAL_BALLS, checkCard, generateCards, type Card } from '../src/lib/cards';
import { bolasAUna, calcularPremios, claveNombre, juntar, rachaSeca, type DatosPremios } from '../src/lib/premios';
import { FRASES } from '../src/lib/presentador';
import type { CardRow } from '../src/lib/types';

const cards = generateCards(5, 'premios');
const nums = (c: Card, fila?: number) => (fila == null ? c.grid.flat() : c.grid[fila]).filter((n): n is number => n != null);
const fuera = (...cs: Card[]) => Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1).filter((n) => !cs.some((c) => nums(c).includes(n)));
const fila = (number: number, player_name: string | null = `J${number}`, o: Partial<CardRow> = {}): CardRow =>
  ({ number, player_name, channel: 'digital', claimed_at: null, totem: 'cerveza', ...o });
const datos = (o: Partial<DatosPremios> = {}): DatosPremios =>
  ({ cards, drawn: [], lineWinners: [], bingoWinners: [], asignados: [fila(1), fila(2)], toques: {}, contenidos: [], ...o });
const de = (o: Partial<DatosPremios>, id: string) => calcularPremios(datos(o)).find((p) => p.id === id);

describe('bolas a una', () => {
  const [a] = cards;
  const f0 = nums(a, 0), resto = fuera(a);
  it('cuenta las bolas pasadas a un número de la línea y deja de contar al completarla', () => {
    const drawn = [...f0.slice(0, NUMBERS_PER_ROW - 1), ...resto.slice(0, 5), f0[NUMBERS_PER_ROW - 1], resto[5]];
    expect(bolasAUna(a, drawn, drawn.length, false, false)).toBe(6); // la penúltima y las 5 siguientes
  });
  it('tras la primera línea solo cuenta estar a una del bingo', () => {
    const drawn = [...f0.slice(0, NUMBERS_PER_ROW - 1), ...resto.slice(0, 5)];
    expect(bolasAUna(a, drawn, NUMBERS_PER_ROW - 1, false, false)).toBe(1);
    const casi = [...nums(a).slice(0, NUMBERS_PER_CARD - 1), ...resto.slice(0, 7)];
    expect(bolasAUna(a, casi, 0, false, false)).toBe(8);
    expect(bolasAUna(a, casi, 0, false, true)).toBe(0); // se llevó el bingo
  });
});

describe('racha seca', () => {
  it('es la más larga, no la última', () => {
    const [a] = cards;
    const n = nums(a), r = fuera(a);
    expect(rachaSeca(a, [n[0], ...r.slice(0, 9), n[1], ...r.slice(9, 12)])).toBe(9);
    expect(rachaSeca(a, [])).toBe(0);
  });
});

describe('reparto de premios', () => {
  it('sin datos suficientes no hay premios', () => {
    expect(calcularPremios(datos())).toEqual([]);
    expect(de({ toques: { 1: 9 } }, 'pesado')).toBeUndefined();
    expect(de({ contenidos: [{ autor: 'Ana', foto: null }, { autor: 'Luis', foto: null }] }, 'contenido')).toBeUndefined();
  });
  it('el más pesado: mayor número de toques; los empates se comparten', () => {
    expect(de({ toques: { 1: 40, 2: 12 } }, 'pesado')).toMatchObject({ k: 40, dato: '40 toques', ganadores: [{ card: 1, nombre: 'J1' }] });
    expect(de({ toques: { 1: 40, 2: 40 } }, 'pesado')!.ganadores.map((g) => g.card)).toEqual([1, 2]);
  });
  it('no premia cartones que no tiene nadie ni inexistentes', () => {
    const asignados = [fila(1), fila(3, null, { channel: null }), fila(99)];
    expect(de({ asignados, toques: { 1: 15, 3: 500, 99: 900 } }, 'pesado')!.ganadores.map((g) => g.card)).toEqual([1]);
  });
  it('un cartón impreso sin nombre sale por su número', () => {
    expect(de({ asignados: [fila(4, null, { channel: 'impreso', totem: null })], toques: { 4: 20 } }, 'pesado')!.ganadores[0])
      .toMatchObject({ nombre: 'Cartón nº 4', totem: null });
  });
  it('quien más contenido subió: une el mismo nombre escrito de varias formas y solo enseña lo revelado', () => {
    const p = de({ contenidos: [
      { autor: 'Lucía', foto: 'a' }, { autor: ' LUCIA ', foto: null }, { autor: 'lucía', foto: 'b' }, { autor: 'Luis', foto: 'c' }, { autor: 'Luis', foto: null },
      { autor: null, foto: 'd' }, { autor: '', foto: 'e' }, { autor: null, foto: 'f' }, { autor: null, foto: 'g' },
    ] }, 'contenido')!;
    expect(p).toMatchObject({ k: 3, dato: '3 contenidos', ganadores: [{ nombre: 'Lucía', card: null, fotos: ['a', 'b'] }] });
  });
  it('sin saber cuándo se dio la línea, la deduce del cartón ganador', () => {
    const [a, b] = cards;
    const libres = fuera(a, b);
    // El 2 completa línea primero; el 1 se queda a una de línea después: ya no cuenta.
    const drawn = [...nums(b, 0), ...nums(a, 0).filter((n) => !nums(b, 0).includes(n)).slice(0, NUMBERS_PER_ROW - 1), ...libres.slice(0, 6)];
    expect(de({ drawn, lineWinners: [2] }, 'aUna')).toBeUndefined();
    expect(de({ drawn, lineWinners: [2], lineAt: drawn.length }, 'aUna')!.ganadores.map((g) => g.card)).toEqual([1]);
  });
  it('en partidas simuladas de 20 jugadores siempre hay gafe y casi siempre alguien a una', () => {
    const cs = generateCards(20, 'simulacion');
    let gafe = 0, aUna = 0;
    for (let s = 0; s < 60; s++) {
      let x = s * 7919 + 1;
      const rnd = () => ((x = (x * 48271) % 2147483647) / 2147483647);
      const orden = Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1).map((n) => [rnd(), n]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
      const set = new Set<number>();
      let lineAt = 0; let line: number[] = [], bingo: number[] = [];
      for (const n of orden) {
        set.add(n);
        if (!line.length) { line = cs.filter((c) => checkCard(c, set).line).map((c) => c.number); lineAt = set.size; }
        bingo = cs.filter((c) => checkCard(c, set).bingo).map((c) => c.number);
        if (bingo.length) break;
      }
      const p = calcularPremios(datos({ cards: cs, drawn: [...set], lineWinners: line, bingoWinners: bingo, lineAt, asignados: cs.map((c) => fila(c.number)) }));
      if (p.some((z) => z.id === 'gafe')) gafe++;
      const u = p.find((z) => z.id === 'aUna');
      if (u) { aUna++; expect(u.ganadores.some((g) => bingo.includes(g.card!)) && lineAt === set.size).toBe(false); }
    }
    expect(gafe).toBeGreaterThan(50);
    expect(aUna).toBeGreaterThan(50);
  });
});

describe('textos', () => {
  it('junta nombres', () => {
    expect([[], ['Ana'], ['Ana', 'Luis'], ['Ana', 'Luis', 'Eva'], ['Ana', 'Luis', 'Eva', 'Paco', 'Sara']].map((x) => juntar(x)))
      .toEqual(['', 'Ana', 'Ana y Luis', 'Ana, Luis y Eva', 'Ana, Luis, Eva y 2 más']);
    expect(claveNombre('  Tío   RAMÓN ')).toBe('tio ramon');
  });
  it('cada premio tiene frases que dicen quién lo gana', () => {
    for (const on of ['premioAUna', 'premioGafe', 'premioPesado', 'premioContenido']) {
      const f = FRASES.filter((x) => x.on === on);
      expect(f.length).toBeGreaterThan(1);
      expect(f.every((x) => x.t.includes('{nombre}'))).toBe(true);
    }
  });
});
