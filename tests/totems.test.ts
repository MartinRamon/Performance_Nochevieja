import { describe, expect, it } from 'vitest';
import { NUMBERS_PER_CARD, NUMBERS_PER_ROW, TOTAL_BALLS, generateCards, cardNumbers } from '../src/lib/cards';
import { DRY_COBWEB, DRY_FROZEN, DRY_SMOKE, EVO_STAGES, TOTEMS, TOTEM_IDS, evoStage, levelForHits, totemStatus } from '../src/lib/totems';
import { TOTEM_ID_RE } from '../src/lib/types';

const card = generateCards(5, 'semilla-tests')[0];
const grid = card.grid;
const mine = cardNumbers(card);
const others = Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1).filter((n) => !mine.includes(n));
const row = (r: number) => grid[r].filter((n): n is number => n != null);

describe('catálogo', () => {
  it('ids válidos para la base de datos y sin repetir', () => {
    expect(TOTEMS.length).toBe(9);
    expect(new Set(TOTEM_IDS).size).toBe(TOTEM_IDS.length);
    expect(TOTEM_IDS.every((id) => TOTEM_ID_RE.test(id))).toBe(true);
  });
});

describe('evolución del tótem', () => {
  it('sube de nivel 0 a 4 en los umbrales 0, 2, 5, 8 y 10 aciertos', () => {
    expect(EVO_STAGES.map((e) => e.minHits)).toEqual([0, 2, 5, 8, 10]);
    expect(levelForHits(0)).toBe(0);
    expect(levelForHits(1)).toBe(0);
    expect(levelForHits(2)).toBe(1);
    expect(levelForHits(4)).toBe(1);
    expect(levelForHits(5)).toBe(2);
    expect(levelForHits(7)).toBe(2);
    expect(levelForHits(8)).toBe(3);
    expect(levelForHits(9)).toBe(3);
    expect(levelForHits(10)).toBe(4);
    expect(levelForHits(12)).toBe(4);
    expect(evoStage(4).label).toBe('Leyenda');
  });

  it('totemStatus calcula hits y level de forma acumulativa', () => {
    expect(totemStatus(grid, [], false)).toMatchObject({ hits: 0, level: 0 });
    expect(totemStatus(grid, mine.slice(0, 2), false)).toMatchObject({ hits: 2, level: 1 });
    expect(totemStatus(grid, [...others.slice(0, 8), ...mine.slice(0, 5)], false)).toMatchObject({ hits: 5, level: 2 });
    expect(totemStatus(grid, mine.slice(0, 8), true)).toMatchObject({ hits: 8, level: 3 });
    expect(totemStatus(grid, mine.slice(0, 10), true)).toMatchObject({ hits: 10, level: 4 });
    expect(totemStatus(grid, mine, true)).toMatchObject({ hits: NUMBERS_PER_CARD, level: 4 });
  });
});

describe('estado del tótem', () => {
  it('en reposo antes de empezar', () => {
    expect(totemStatus(grid, [], false)).toMatchObject({ mood: 'reposo', drought: 0, recentHits: 0, crown: null, hits: 0, level: 0 });
  });

  it('niveles de sequía: humo, congelado y telarañas', () => {
    expect(totemStatus(grid, others.slice(0, DRY_SMOKE - 1), false).mood).toBe('reposo');
    expect(totemStatus(grid, others.slice(0, DRY_SMOKE), false).mood).toBe('humo');
    expect(totemStatus(grid, others.slice(0, DRY_FROZEN), false).mood).toBe('congelado');
    expect(totemStatus(grid, others.slice(0, DRY_COBWEB), false).mood).toBe('telaranas');
    expect(totemStatus(grid, others.slice(0, 14), false).drought).toBe(14);
  });

  it('un acierto corta la sequía', () => {
    const s = totemStatus(grid, [...others.slice(0, 10), mine[0], others[10]], false);
    expect(s.drought).toBe(1);
    expect(s.mood).toBe('reposo');
  });

  it('en racha con 2 aciertos en las 3 últimas bolas', () => {
    expect(totemStatus(grid, [others[0], mine[0], others[1], mine[1]], false).mood).toBe('racha');
    expect(totemStatus(grid, [mine[0], others[0], others[1], mine[1]], false).mood).toBe('reposo');
  });

  it('cerca: a una de línea mientras se juega a línea', () => {
    const r0 = row(0);
    expect(totemStatus(grid, r0.slice(0, NUMBERS_PER_ROW - 2), false).mood).not.toBe('cerca');
    expect(totemStatus(grid, r0.slice(0, NUMBERS_PER_ROW - 1), false).mood).toBe('cerca');
    // Con la línea ya completa (sin cantar) se muestra igual: no se delata el premio.
    expect(totemStatus(grid, r0, false).mood).toBe('cerca');
  });

  it('tras darse la línea, «cerca» significa a una de bingo', () => {
    const r0 = row(0);
    expect(totemStatus(grid, r0.slice(0, NUMBERS_PER_ROW - 1), true).mood).not.toBe('cerca');
    expect(totemStatus(grid, mine.slice(0, NUMBERS_PER_CARD - 2), true).mood).not.toBe('cerca');
    expect(totemStatus(grid, mine.slice(0, NUMBERS_PER_CARD - 1), true).mood).toBe('cerca');
  });

  it('«cerca» tiene prioridad sobre la sequía', () => {
    const r0 = row(0);
    const s = totemStatus(grid, [...r0.slice(0, NUMBERS_PER_ROW - 1), ...others.slice(0, 12)], false);
    expect(s.drought).toBe(12);
    expect(s.mood).toBe('cerca');
  });

  it('corona según el premio dado por bueno', () => {
    expect(totemStatus(grid, row(0), true, { line: true, bingo: false }).crown).toBe('linea');
    const b = totemStatus(grid, mine, true, { line: true, bingo: true });
    expect(b.crown).toBe('bingo');
    expect(b.mood).not.toBe('cerca');
  });

  it('acepta cualquier cartón generado (huecos incluidos)', () => {
    const g = grid.map((r) => r.slice());
    expect(() => totemStatus(g, Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1), true)).not.toThrow();
  });
});
