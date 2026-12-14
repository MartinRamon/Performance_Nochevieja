// Estado de la partida en la pantalla anfitrión. Se guarda en localStorage para
// sobrevivir a recargas; no depende de la red durante la partida.
import { cryptoRng, shuffle } from './rng';

export interface GameState {
  slug: string;
  cardSeed: string; // si cambia (re-congelado) la partida guardada deja de valer
  order: string[]; // ids de elementos en orden de extracción
  index: number; // bolas extraídas
  drawnCategories: string[];
  lineWinners: number[]; // cartones con línea dada por buena
  bingoWinners: number[]; // cartones con bingo dado por bueno
  startedAt: string;
}

const key = (slug: string) => `bingo:game:${slug}`;

export function loadGame(slug: string, cardSeed: string): GameState | null {
  try {
    const g = JSON.parse(localStorage.getItem(key(slug)) ?? 'null') as GameState | null;
    return g && g.cardSeed === cardSeed && Array.isArray(g.lineWinners) ? g : null;
  } catch {
    return null;
  }
}

export function saveGame(g: GameState) {
  localStorage.setItem(key(g.slug), JSON.stringify(g));
}

export function clearGame(slug: string) {
  localStorage.removeItem(key(slug));
}

/** Orden del bombo con aleatoriedad criptográfica (no predecible desde la semilla pública). */
export function newGame(slug: string, cardSeed: string, itemIds: string[]): GameState {
  return {
    slug, cardSeed, order: shuffle(itemIds, cryptoRng()), index: 0, drawnCategories: [],
    lineWinners: [], bingoWinners: [], startedAt: new Date().toISOString(),
  };
}
