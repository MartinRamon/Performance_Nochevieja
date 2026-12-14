import { describe, expect, it } from 'vitest';
import { CELLS, checkCard, generateCards, CardGenerationError } from '../src/lib/cards';
import { seededRng } from '../src/lib/rng';

const cats = (n: number) => Array.from({ length: n }, (_, i) => `cat-${String(i).padStart(2, '0')}`);

describe('seededRng', () => {
  it('es determinista', () => {
    const a = seededRng('x'), b = seededRng('x');
    for (let i = 0; i < 100; i++) expect(a()).toBe(b());
  });
  it('produce valores en [0,1)', () => {
    const r = seededRng('y');
    for (let i = 0; i < 10000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('generateCards', () => {
  it('es determinista e independiente del orden de entrada', () => {
    const c = cats(30);
    const a = generateCards(c, 50, 'semilla');
    const b = generateCards(c.slice().reverse(), 50, 'semilla');
    expect(a).toEqual(b);
    expect(generateCards(c, 50, 'otra')).not.toEqual(a);
  });

  it('cada cartón tiene 15 categorías distintas y válidas', () => {
    const c = cats(20);
    for (const card of generateCards(c, 100, 's')) {
      expect(card.cells).toHaveLength(CELLS);
      expect(new Set(card.cells).size).toBe(CELLS);
      card.cells.forEach((x) => expect(c).toContain(x));
    }
  });

  it('no repite conjuntos de categorías cuando es posible', () => {
    const cards = generateCards(cats(30), 300, 's');
    const keys = new Set(cards.map((k) => k.cells.slice().sort().join('|')));
    expect(keys.size).toBe(300);
  });

  it('reparte las categorías de forma equilibrada', () => {
    const c = cats(30);
    const cards = generateCards(c, 60, 'equilibrio');
    const freq = new Map<string, number>();
    cards.forEach((k) => k.cells.forEach((x) => freq.set(x, (freq.get(x) ?? 0) + 1)));
    const values = c.map((x) => freq.get(x) ?? 0);
    // 60 cartones * 15 casillas / 30 categorías = 30 apariciones cada una
    expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(2);
  });

  it('rechaza menos de 15 categorías y cantidades no válidas', () => {
    expect(() => generateCards(cats(14), 10, 's')).toThrow(CardGenerationError);
    expect(() => generateCards(cats(20), 0, 's')).toThrow(CardGenerationError);
    expect(() => generateCards(cats(20), 1000, 's')).toThrow(CardGenerationError);
  });

  it('con exactamente 15 categorías genera cartones (todos con el mismo conjunto)', () => {
    const cards = generateCards(cats(15), 5, 's');
    expect(cards).toHaveLength(5);
  });
});

describe('checkCard', () => {
  const card = { number: 1, cells: cats(15) };
  it('detecta línea en una fila', () => {
    const r = checkCard(card, new Set(cats(15).slice(5, 10)));
    expect(r.line).toBe(true);
    expect(r.completeRows).toEqual([1]);
    expect(r.bingo).toBe(false);
    expect(r.missing).toBe(10);
  });
  it('no da línea con una fila incompleta', () => {
    const r = checkCard(card, new Set(cats(15).slice(0, 4)));
    expect(r.line).toBe(false);
  });
  it('detecta bingo', () => {
    const r = checkCard(card, new Set(cats(15)));
    expect(r.bingo).toBe(true);
    expect(r.completeRows).toEqual([0, 1, 2]);
  });
});
