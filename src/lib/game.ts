// Estado de la partida en la pantalla anfitrión. Se guarda en localStorage para
// sobrevivir a recargas; no depende de la red durante la partida.
import { TOTAL_BALLS } from './cards';
import { cryptoRng, shuffle } from './rng';

export interface GameState {
  version: 2;
  slug: string;
  cardSeed: string; // si cambia (cartones regenerados) la partida guardada deja de valer
  order: number[]; // números 1..90 en orden de extracción
  index: number; // bolas extraídas
  lineWinners: number[]; // cartones con línea dada por buena
  bingoWinners: number[]; // cartones con bingo dado por bueno
  startedAt: string;
  // Datos para los premios del final (faltan en partidas guardadas por versiones anteriores)
  lineAt?: number; // bolas que habían salido al darse la primera línea
  toques?: Record<number, number>; // toques recibidos de cada cartón
}

const key = (slug: string) => `bingo:game:${slug}`;

export function loadGame(slug: string, cardSeed: string): GameState | null {
  try {
    const g = JSON.parse(localStorage.getItem(key(slug)) ?? 'null') as GameState | null;
    return g && g.version === 2 && g.cardSeed === cardSeed && g.order.length === TOTAL_BALLS ? g : null;
  } catch {
    return null;
  }
}

export function saveGame(g: GameState) {
  try { localStorage.setItem(key(g.slug), JSON.stringify(g)); } catch { /* cuota llena o almacenamiento deshabilitado */ }
}

export function clearGame(slug: string) {
  try { localStorage.removeItem(key(slug)); } catch { /* opcional */ }
}

/** Números ya cantados. */
export function drawnNumbers(g: GameState | null): number[] {
  return g ? g.order.slice(0, g.index) : [];
}

/** Orden del bombo con aleatoriedad criptográfica (no predecible desde la semilla pública). */
export function newGame(slug: string, cardSeed: string): GameState {
  const balls = Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1);
  return {
    version: 2, slug, cardSeed, order: shuffle(balls, cryptoRng()), index: 0,
    lineWinners: [], bingoWinners: [], startedAt: new Date().toISOString(), toques: {},
  };
}
