// Cartones de bingo español de 90 bolas.
// - Rejilla de 3 filas × 9 columnas con 15 números: 5 por fila, 4 huecos por fila.
// - Columnas por decenas: 1–9, 10–19, …, 70–79, 80–90. Cada columna lleva de 1 a 3
//   números, ordenados de menor a mayor de arriba abajo.
// - Se generan por SERIES de 6 cartones que contienen entre todos los números del 1 al
//   90 exactamente una vez (el formato de las salas de bingo): el reparto es equilibrado
//   y dentro de una serie no hay números repetidos.
// Premios: "línea" (una fila completa) y "bingo" (cartón completo).
import { seededRng, type Rng } from './rng';

export const ROWS = 3;
export const COLS = 9;
export const NUMBERS_PER_ROW = 5;
export const NUMBERS_PER_CARD = ROWS * NUMBERS_PER_ROW; // 15
export const TOTAL_BALLS = 90;
export const CARDS_PER_SERIES = 6;
export const MAX_CARDS = 999;

/** Casilla: número o null (hueco). */
export type Cell = number | null;

export interface Card {
  number: number; // 1..count
  series: number; // 1..ceil(count/6)
  grid: Cell[][]; // [fila][columna], 3 × 9
}

export class CardGenerationError extends Error {}

/** Columna (0..8) en la que va un número del 1 al 90. */
export function columnOf(n: number): number {
  return n >= 80 ? 8 : Math.floor(n / 10);
}

/** Números que corresponden a cada columna: [1..9], [10..19], …, [80..90]. */
function columnNumbers(): number[][] {
  const cols: number[][] = Array.from({ length: COLS }, () => []);
  for (let n = 1; n <= TOTAL_BALLS; n++) cols[columnOf(n)].push(n);
  return cols;
}
const COLUMN_NUMBERS = columnNumbers();

function shuffleInPlace<T>(a: T[], rng: Rng): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Cuántos números lleva cada cartón de la serie en cada columna (6 × 9, valores 1..3),
 * con sumas por columna = tamaño de la columna (9, 10…, 11) y por cartón = 15.
 */
function seriesColumnCounts(rng: Rng): number[][] | null {
  const counts = Array.from({ length: CARDS_PER_SERIES }, () => Array(COLS).fill(1) as number[]);
  const need = Array(CARDS_PER_SERIES).fill(NUMBERS_PER_CARD - COLS) as number[]; // 6 por cartón
  const colOrder = shuffleInPlace([...Array(COLS).keys()], rng);
  for (const c of colOrder) {
    let extra = COLUMN_NUMBERS[c].length - CARDS_PER_SERIES;
    while (extra > 0) {
      // Cartón con más necesidad pendiente (desempate aleatorio) que admita otro número.
      const candidates = [...Array(CARDS_PER_SERIES).keys()].filter((k) => need[k] > 0 && counts[k][c] < ROWS);
      if (!candidates.length) return null;
      const max = Math.max(...candidates.map((k) => need[k]));
      const best = candidates.filter((k) => need[k] === max);
      const k = best[Math.floor(rng() * best.length)];
      counts[k][c]++; need[k]--; extra--;
    }
  }
  return need.every((x) => x === 0) ? counts : null;
}

/** Coloca en filas los números de un cartón dados los recuentos por columna (5 por fila). */
function placeRows(colCounts: number[], rng: Rng): boolean[][] | null {
  const used: boolean[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const free = Array(ROWS).fill(NUMBERS_PER_ROW) as number[];
  // Primero las columnas con más números; empates en orden aleatorio.
  const order = shuffleInPlace([...Array(COLS).keys()], rng).sort((a, b) => colCounts[b] - colCounts[a]);
  for (const c of order) {
    const rows = shuffleInPlace([...Array(ROWS).keys()], rng)
      .filter((r) => free[r] > 0)
      .sort((a, b) => free[b] - free[a])
      .slice(0, colCounts[c]);
    if (rows.length < colCounts[c]) return null;
    for (const r of rows) { used[r][c] = true; free[r]--; }
  }
  return free.every((f) => f === 0) ? used : null;
}

function generateSeries(rng: Rng): Cell[][][] {
  for (let attempt = 0; attempt < 1000; attempt++) {
    const counts = seriesColumnCounts(rng);
    if (!counts) continue;
    const layouts = counts.map((cc) => placeRows(cc, rng));
    if (layouts.some((l) => !l)) continue;
    // Repartir los números de cada columna entre los cartones.
    const pools = COLUMN_NUMBERS.map((nums) => shuffleInPlace([...nums], rng));
    return counts.map((cc, k) => {
      const grid: Cell[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(null) as Cell[]);
      for (let c = 0; c < COLS; c++) {
        const mine = pools[c].splice(0, cc[c]).sort((a, b) => a - b);
        let i = 0;
        for (let r = 0; r < ROWS; r++) if (layouts[k]![r][c]) grid[r][c] = mine[i++];
      }
      return grid;
    });
  }
  throw new CardGenerationError('No se pudo generar una serie de cartones.');
}

function gridKey(grid: Cell[][]): string {
  return grid.flat().filter((n) => n != null).sort((a, b) => a! - b!).join(',');
}

/**
 * Genera `count` cartones de forma determinista a partir de `seed`.
 * Los cartones 1–6 forman la serie 1, 7–12 la serie 2, etc.
 */
export function generateCards(count: number, seed: string): Card[] {
  if (!Number.isInteger(count) || count < 1 || count > MAX_CARDS) {
    throw new CardGenerationError(`El número de cartones debe estar entre 1 y ${MAX_CARDS}.`);
  }
  const rng = seededRng(seed);
  const seen = new Set<string>();
  const cards: Card[] = [];
  for (let s = 1; cards.length < count; s++) {
    let series = generateSeries(rng);
    // Repetir un cartón ya existente es astronómicamente improbable; si ocurre, se rehace la serie.
    for (let tries = 0; series.some((g) => seen.has(gridKey(g))) && tries < 20; tries++) series = generateSeries(rng);
    for (const grid of series) {
      if (cards.length >= count) break;
      seen.add(gridKey(grid));
      cards.push({ number: cards.length + 1, series: s, grid });
    }
  }
  return cards;
}

/** Los 15 números del cartón. */
export function cardNumbers(card: Card): number[] {
  return card.grid.flat().filter((n): n is number => n != null);
}

export interface CardCheck {
  marked: boolean[][]; // [fila][columna]; false en los huecos
  completeRows: number[]; // índices de filas completas
  line: boolean;
  bingo: boolean;
  missing: number; // números que faltan para bingo
}

export function checkCard(card: Card, drawn: ReadonlySet<number>): CardCheck {
  const marked = card.grid.map((row) => row.map((n) => n != null && drawn.has(n)));
  const completeRows: number[] = [];
  card.grid.forEach((row, r) => {
    if (row.every((n, c) => n == null || marked[r][c])) completeRows.push(r);
  });
  const missing = cardNumbers(card).filter((n) => !drawn.has(n)).length;
  return { marked, completeRows, line: completeRows.length > 0, bingo: missing === 0, missing };
}
