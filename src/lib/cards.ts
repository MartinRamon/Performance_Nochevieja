// Cartones estilo español simplificado: 3 filas x 5 casillas = 15 categorías distintas.
// Premios: "línea" (una fila completa) y "bingo" (cartón completo).
import { seededRng, shuffle } from './rng';

export const ROWS = 3;
export const COLS = 5;
export const CELLS = ROWS * COLS;
/** Por debajo de este número de categorías los cartones se parecen demasiado
 * (simulación: con 20 categorías y 20 jugadores ~50 % de bingos con empate). */
export const RECOMMENDED_CATEGORIES = 30;
export const MAX_CARDS = 999;

export interface Card {
  number: number; // 1..count
  cells: string[]; // ids de categoría, fila a fila, longitud CELLS
}

export class CardGenerationError extends Error {}

/**
 * Genera `count` cartones de forma determinista a partir de `seed`.
 * - Cada cartón tiene CELLS categorías distintas.
 * - Equilibrado: las categorías se reparten por "barajas" sucesivas, de modo que
 *   todas aparecen un número de veces casi igual en el conjunto de cartones.
 * - Se evitan cartones con el mismo conjunto de categorías mientras sea posible.
 * El orden de `categoryIds` no influye (se ordena antes de usarlo).
 */
export function generateCards(categoryIds: readonly string[], count: number, seed: string): Card[] {
  const cats = Array.from(new Set(categoryIds)).sort();
  if (cats.length < CELLS) {
    throw new CardGenerationError(
      `Se necesitan al menos ${CELLS} categorías con contenido aprobado (hay ${cats.length}).`,
    );
  }
  if (!Number.isInteger(count) || count < 1 || count > MAX_CARDS) {
    throw new CardGenerationError(`El número de cartones debe estar entre 1 y ${MAX_CARDS}.`);
  }
  const rng = seededRng(seed);
  const maxDistinct = binomial(cats.length, CELLS);
  const seen = new Set<string>();
  const cards: Card[] = [];
  let queue: string[] = [];

  const takeBalanced = (): string[] => {
    const cells: string[] = [];
    const deferred: string[] = [];
    while (cells.length < CELLS) {
      if (queue.length === 0) queue = shuffle(cats, rng);
      const c = queue.shift()!;
      if (cells.includes(c)) deferred.push(c);
      else cells.push(c);
    }
    queue = deferred.concat(queue);
    return cells;
  };

  for (let n = 1; n <= count; n++) {
    let cells = takeBalanced();
    let key = setKey(cells);
    // Si el conjunto ya existe, se intenta con muestras aleatorias simples.
    for (let attempt = 0; seen.has(key) && seen.size < maxDistinct && attempt < 200; attempt++) {
      cells = shuffle(cats, rng).slice(0, CELLS);
      key = setKey(cells);
    }
    seen.add(key);
    cards.push({ number: n, cells: shuffle(cells, rng) });
  }
  return cards;
}

function setKey(cells: string[]): string {
  return cells.slice().sort().join('|');
}

function binomial(n: number, k: number): number {
  let r = 1;
  for (let i = 1; i <= k; i++) {
    r = (r * (n - k + i)) / i;
    if (r > 1e9) return Infinity;
  }
  return Math.round(r);
}

export interface CardCheck {
  marked: boolean[]; // por casilla
  completeRows: number[]; // índices de filas completas
  line: boolean;
  bingo: boolean;
  missing: number; // casillas que faltan para bingo
}

export function checkCard(card: Card, drawnCategories: ReadonlySet<string>): CardCheck {
  const marked = card.cells.map((c) => drawnCategories.has(c));
  const completeRows: number[] = [];
  for (let r = 0; r < ROWS; r++) {
    if (marked.slice(r * COLS, (r + 1) * COLS).every(Boolean)) completeRows.push(r);
  }
  const missing = marked.filter((m) => !m).length;
  return { marked, completeRows, line: completeRows.length > 0, bingo: missing === 0, missing };
}
