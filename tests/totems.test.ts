import { describe, expect, it } from 'vitest';
import { generateCards, cardNumbers, type Cell } from '../src/lib/cards';
import { DRY_COBWEB, DRY_FROZEN, DRY_SMOKE, TOTEMS, TOTEM_IDS, totemStatus } from '../src/lib/totems';
import { TOTEM_ID_RE } from '../src/lib/types';

const card = generateCards(6, 'semilla-tests')[0];
const grid = card.grid;
const mine = cardNumbers(card);
const others = Array.from({ length: 90 }, (_, i) => i + 1).filter((n) => !mine.includes(n));
const row = (r: number) => grid[r].filter((n): n is number => n != null);

describe('catálogo', () => {
  it('ids válidos para la base de datos y sin repetir', () => {
    expect(TOTEMS.length).toBe(8);
    expect(new Set(TOTEM_IDS).size).toBe(TOTEM_IDS.length);
    expect(TOTEM_IDS.every((id) => TOTEM_ID_RE.test(id))).toBe(true);
  });
});

describe('estado del tótem', () => {
  it('en reposo antes de empezar', () => {
    expect(totemStatus(grid, [], false)).toMatchObject({ mood: 'reposo', drought: 0, recentHits: 0, crown: null });
  });

  it('niveles de sequía: humo, congelado y telarañas', () => {
    expect(totemStatus(grid, others.slice(0, DRY_SMOKE - 1), false).mood).toBe('reposo');
    expect(totemStatus(grid, others.slice(0, DRY_SMOKE), false).mood).toBe('humo');
    expect(totemStatus(grid, others.slice(0, DRY_FROZEN), false).mood).toBe('congelado');
    expect(totemStatus(grid, others.slice(0, DRY_COBWEB), false).mood).toBe('telaranas');
    expect(totemStatus(grid, others.slice(0, 20), false).drought).toBe(20);
  });

  it('un acierto corta la sequía', () => {
    const s = totemStatus(grid, [...others.slice(0, 12), mine[0], others[12]], false);
    expect(s.drought).toBe(1);
    expect(s.mood).toBe('reposo');
  });

  it('en racha con 2 aciertos en las 3 últimas bolas', () => {
    expect(totemStatus(grid, [others[0], mine[0], others[1], mine[1]], false).mood).toBe('racha');
    expect(totemStatus(grid, [mine[0], others[0], others[1], mine[1]], false).mood).toBe('reposo');
  });

  it('cerca: a una de línea mientras se juega a línea', () => {
    const r0 = row(0);
    expect(totemStatus(grid, r0.slice(0, 3), false).mood).not.toBe('cerca');
    expect(totemStatus(grid, r0.slice(0, 4), false).mood).toBe('cerca');
    // Con la línea ya completa (sin cantar) se muestra igual: no se delata el premio.
    expect(totemStatus(grid, r0, false).mood).toBe('cerca');
  });

  it('tras darse la línea, «cerca» significa a una de bingo', () => {
    const r0 = row(0);
    expect(totemStatus(grid, r0.slice(0, 4), true).mood).not.toBe('cerca');
    expect(totemStatus(grid, mine.slice(0, 13), true).mood).not.toBe('cerca');
    expect(totemStatus(grid, mine.slice(0, 14), true).mood).toBe('cerca');
  });

  it('«cerca» tiene prioridad sobre la sequía', () => {
    const r0 = row(0);
    const s = totemStatus(grid, [...r0.slice(0, 4), ...others.slice(0, 16)], false);
    expect(s.drought).toBe(16);
    expect(s.mood).toBe('cerca');
  });

  it('corona según el premio dado por bueno', () => {
    expect(totemStatus(grid, row(0), true, { line: true, bingo: false }).crown).toBe('linea');
    const b = totemStatus(grid, mine, true, { line: true, bingo: true });
    expect(b.crown).toBe('bingo');
    expect(b.mood).not.toBe('cerca');
  });

  it('acepta cualquier cartón generado (huecos incluidos)', () => {
    const g: Cell[][] = grid.map((r) => r.slice());
    expect(() => totemStatus(g, Array.from({ length: 90 }, (_, i) => i + 1), true)).not.toThrow();
  });
});
