// Cartones de bingo de 50 bolas.
// - Rejilla de 3 filas × 5 columnas con 12 números: 4 números y 1 hueco por fila.
// - Columnas por decenas exactas: 1–10, 11–20, 21–30, 31–40, 41–50. Cada columna lleva
//   2 o 3 números, ordenados de menor a mayor de arriba abajo.
// - Se generan por SERIES de 5 cartones que cubren entre todos los 50 números del 1 al 50
//   al menos una vez y con reparto equilibrado en cada columna (12 apariciones por columna).
// Premios: "línea" (una fila completa de 4 números) y "bingo" (los 12 números del cartón).
import { seededRng, type Rng } from './rng';

export const ROWS = 3;
export const COLS = 5;
export const NUMBERS_PER_ROW = 4;
export const NUMBERS_PER_CARD = ROWS * NUMBERS_PER_ROW; // 12
export const TOTAL_BALLS = 50;
export const CARDS_PER_SERIES = 5;
export const MAX_CARDS = 999;

/** Casilla: número o null (hueco). */
export type Cell = number | null;

export interface Card {
  number: number; // 1..count
  series: number; // 1..ceil(count/5)
  grid: Cell[][]; // [fila][columna], 3 × 5
}

export class CardGenerationError extends Error {}

/** Columna (0..4) en la que va un número del 1 al 50: 1–10, 11–20, 21–30, 31–40, 41–50. */
export function columnOf(n: number): number {
  return Math.min(COLS - 1, Math.max(0, Math.floor((n - 1) / 10)));
}

/** Números que corresponden a cada columna: [1..10], [11..20], …, [41..50]. */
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
 * Recuentos por columna para una serie de 5 cartones (5 × 5, valores 2 o 3):
 * cada cartón lleva dos columnas de 3 y tres de 2 (suma 12), y cada columna
 * suma exactamente 12 en toda la serie.
 */
function seriesColumnCounts(rng: Rng): number[][] {
  const colPerm = shuffleInPlace([...Array(COLS).keys()], rng);
  const cardPerm = shuffleInPlace([...Array(CARDS_PER_SERIES).keys()], rng);
  // Matriz circulante con dos 3 y tres 2 por fila y por columna.
  const base = [3, 3, 2, 2, 2];
  return cardPerm.map((rk) =>
    Array.from({ length: COLS }, (_, c) => base[(colPerm[c] + rk) % COLS]),
  );
}

/**
 * Reparte los 10 números de una columna en 12 huecos (5 cartones de 2–3 números)
 * cubriendo los 10 al menos una vez y sin repetir ningún número dentro del mismo cartón.
 */
function columnPool(col: number, rng: Rng): number[] {
  const perm = shuffleInPlace([...COLUMN_NUMBERS[col]], rng);
  // Los 2 números extra salen de los 7 primeros para que el último cartón (índices 9..11) nunca repita.
  const extras = shuffleInPlace(perm.slice(0, 7), rng).slice(0, 2);
  return [...perm, ...extras];
}

function generateSeries(rng: Rng): Cell[][][] {
  const counts = seriesColumnCounts(rng);
  const pools = Array.from({ length: COLS }, (_, c) => columnPool(c, rng));

  return counts.map((cc) => {
    // Las 3 columnas de 2 números llevan 1 hueco cada una, en filas distintas → 4 números por fila.
    const twoCols = cc.flatMap((n, c) => (n === 2 ? [c] : []));
    const blankRows = shuffleInPlace([0, 1, 2], rng);
    const blankRowOf = new Map(twoCols.map((c, i) => [c, blankRows[i]]));

    const grid: Cell[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(null) as Cell[]);
    for (let c = 0; c < COLS; c++) {
      const mine = pools[c].splice(0, cc[c]).sort((a, b) => a - b);
      const blank = blankRowOf.get(c);
      let i = 0;
      for (let r = 0; r < ROWS; r++) {
        if (r !== blank) grid[r][c] = mine[i++];
      }
    }
    return grid;
  });
}

function gridKey(grid: Cell[][]): string {
  return grid.flat().filter((n) => n != null).sort((a, b) => a! - b!).join(',');
}

/**
 * Genera `count` cartones de forma determinista a partir de `seed`.
 * Los cartones 1–5 forman la serie 1, 6–10 la serie 2, etc.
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
    for (let tries = 0; series.some((g) => seen.has(gridKey(g))) && tries < 20; tries++) series = generateSeries(rng);
    for (const grid of series) {
      if (cards.length >= count) break;
      seen.add(gridKey(grid));
      cards.push({ number: cards.length + 1, series: s, grid });
    }
  }
  return cards;
}

/** Los 12 números del cartón. */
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
