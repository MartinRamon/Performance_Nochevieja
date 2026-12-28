import { describe, expect, it } from 'vitest';
import {
  CARDS_PER_SERIES, COLS, NUMBERS_PER_CARD, NUMBERS_PER_ROW, ROWS, TOTAL_BALLS, CardGenerationError, cardNumbers, checkCard, columnOf, generateCards,
} from '../src/lib/cards';
import { seededRng } from '../src/lib/rng';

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

describe('columnOf', () => {
  it('reparte en 5 decenas exactas: 1–10, 11–20, 21–30, 31–40, 41–50', () => {
    expect([1, 10, 11, 20, 21, 30, 31, 40, 41, 50].map(columnOf)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });
});

describe('generateCards (bingo de 50 bolas · 3×5 · 12 números)', () => {
  const cards = generateCards(500, 'semilla-test');

  it('respeta la estructura de cada cartón', () => {
    for (const c of cards) {
      expect(c.grid.length).toBe(ROWS);
      for (const row of c.grid) {
        expect(row.length).toBe(COLS);
        expect(row.filter((n) => n != null).length).toBe(NUMBERS_PER_ROW); // 4 números + 1 hueco por fila
      }
      for (let col = 0; col < COLS; col++) {
        const nums = c.grid.map((r) => r[col]).filter((n): n is number => n != null);
        expect(nums.length).toBeGreaterThanOrEqual(2);
        expect(nums.length).toBeLessThanOrEqual(3);
        for (const n of nums) expect(columnOf(n)).toBe(col);
        expect(nums).toEqual([...nums].sort((a, b) => a - b)); // ascendentes hacia abajo
      }
      const all = cardNumbers(c);
      expect(all.length).toBe(NUMBERS_PER_CARD);
      expect(new Set(all).size).toBe(NUMBERS_PER_CARD);
    }
  });

  it('cada serie de 5 cartones cubre todos los números del 1 al 50', () => {
    for (let s = 0; s < cards.length / CARDS_PER_SERIES; s++) {
      const series = cards.slice(s * CARDS_PER_SERIES, (s + 1) * CARDS_PER_SERIES);
      expect(series.every((c) => c.series === s + 1)).toBe(true);
      const unique = [...new Set(series.flatMap(cardNumbers))].sort((a, b) => a - b);
      expect(unique).toEqual(Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1));
    }
  });

  it('es determinista y depende de la semilla', () => {
    expect(generateCards(10, 'abc')).toEqual(generateCards(10, 'abc'));
    expect(generateCards(10, 'abc')).not.toEqual(generateCards(10, 'abd'));
  });

  it('el prefijo no depende del total (el cartón nº n es siempre el mismo)', () => {
    expect(generateCards(7, 'abc')).toEqual(generateCards(30, 'abc').slice(0, 7));
  });

  it('no repite cartones', () => {
    const keys = new Set(cards.map((c) => cardNumbers(c).sort((a, b) => a - b).join(',')));
    expect(keys.size).toBe(cards.length);
  });

  it('numera 1..count', () => {
    expect(cards.map((c) => c.number)).toEqual(Array.from({ length: cards.length }, (_, i) => i + 1));
  });

  it('rechaza cantidades no válidas', () => {
    expect(() => generateCards(0, 's')).toThrow(CardGenerationError);
    expect(() => generateCards(1000, 's')).toThrow(CardGenerationError);
    expect(() => generateCards(1.5, 's')).toThrow(CardGenerationError);
  });
});

describe('checkCard', () => {
  const card = generateCards(1, 'chk')[0];
  const nums = cardNumbers(card);

  it('sin bolas no hay nada', () => {
    const r = checkCard(card, new Set());
    expect(r.line).toBe(false);
    expect(r.bingo).toBe(false);
    expect(r.missing).toBe(NUMBERS_PER_CARD);
    expect(r.marked.flat().some(Boolean)).toBe(false);
  });

  it('detecta línea con una fila completa (4 números)', () => {
    const row1 = card.grid[1].filter((n): n is number => n != null);
    const r = checkCard(card, new Set(row1));
    expect(r.line).toBe(true);
    expect(r.completeRows).toEqual([1]);
    expect(r.bingo).toBe(false);
    expect(r.missing).toBe(NUMBERS_PER_CARD - NUMBERS_PER_ROW);
  });

  it('no da línea con 3 de 4', () => {
    const row0 = card.grid[0].filter((n): n is number => n != null).slice(0, NUMBERS_PER_ROW - 1);
    expect(checkCard(card, new Set(row0)).line).toBe(false);
  });

  it('detecta bingo e ignora bolas ajenas', () => {
    const others = Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1).filter((n) => !nums.includes(n)).slice(0, 15);
    const r = checkCard(card, new Set([...nums, ...others]));
    expect(r.bingo).toBe(true);
    expect(r.completeRows).toEqual([0, 1, 2]);
    expect(r.missing).toBe(0);
  });

  it('los huecos nunca se marcan', () => {
    const r = checkCard(card, new Set(Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1)));
    card.grid.forEach((row, ri) => row.forEach((n, ci) => { if (n == null) expect(r.marked[ri][ci]).toBe(false); }));
  });
});
