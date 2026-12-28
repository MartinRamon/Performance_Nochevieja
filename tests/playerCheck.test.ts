import { describe, expect, it } from 'vitest';
import { COLS, ROWS, generateCards } from '../src/lib/cards';
import { diagnoseShout } from '../src/lib/playerCheck';

describe('diagnoseShout (pre-comprobación de canto en móvil)', () => {
  const card = generateCards(1, 'seed-check')[0];
  const emptyMarks = () => Array.from({ length: ROWS }, () => Array(COLS).fill(false) as boolean[]);

  it('confirma línea oficial y detecta marcas erróneas o números omitidos', () => {
    const row0 = card.grid[0].filter((n): n is number => n != null);
    const marks = emptyMarks();
    card.grid[0].forEach((n, c) => { if (n != null) marks[0][c] = true; });
    expect(diagnoseShout(card, marks, row0, 'linea')).toEqual({
      official: true, notDrawn: [], missed: [],
    });

    // Marca un número de la fila 1 que no ha salido, y se deja uno de la fila 0 sin marcar
    const row1Num = card.grid[1].find((n): n is number => n != null)!;
    const row1Col = card.grid[1].indexOf(row1Num);
    const row0FirstCol = card.grid[0].findIndex((n) => n != null);
    marks[1][row1Col] = true;
    marks[0][row0FirstCol] = false;
    const d = diagnoseShout(card, marks, row0, 'linea');
    expect(d.official).toBe(true);
    expect(d.notDrawn).toEqual([row1Num]);
    expect(d.missed).toEqual([card.grid[0][row0FirstCol]]);
  });

  it('detecta cuando aún no hay bingo oficial', () => {
    const all = card.grid.flat().filter((n): n is number => n != null);
    const marks = card.grid.map((row) => row.map((n) => n != null));
    const d = diagnoseShout(card, marks, all.slice(0, all.length - 1), 'bingo');
    expect(d.official).toBe(false);
    expect(d.notDrawn).toEqual([all[all.length - 1]]);
  });
});
