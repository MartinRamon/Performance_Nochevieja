// Tótems: catálogo y estado reactivo según cómo le va al cartón.
// El estado se calcula con los números del cartón que HAN SALIDO (no con lo que el
// jugador haya marcado), para no castigar a quien marca tarde. Umbrales calibrados por
// simulación (docs/IDEAS_FRONTEND.md §5.2 y anexo A).
import type { Cell } from './cards';
import { TOTEM_ID_RE } from './types';

export interface TotemDef {
  id: string; // mismo formato que en la base de datos (TOTEM_ID_RE)
  name: string;
  bg: string; // fondo del medallón
}

export const TOTEMS: readonly TotemDef[] = [
  { id: 'gato', name: 'Gato de la suerte', bg: '#ffd9e8' },
  { id: 'uva', name: 'Uva', bg: '#d8f5c4' },
  { id: 'chupito', name: 'Chupito', bg: '#ffe7b8' },
  { id: 'estampita', name: 'Estampita', bg: '#cfe8ff' },
  { id: 'braga', name: 'Ropa interior roja', bg: '#ffe0dc' },
  { id: 'decimo', name: 'Décimo de lotería', bg: '#f3ecd6' },
  { id: 'cava', name: 'Cava', bg: '#e4f3df' },
  { id: 'campana', name: 'Campanada', bg: '#e6dcff' },
];
export const TOTEM_IDS = TOTEMS.map((t) => t.id);
for (const id of TOTEM_IDS) if (!TOTEM_ID_RE.test(id)) throw new Error(`Identificador de tótem no válido: ${id}`);

export const totemDef = (id: string | null | undefined) => TOTEMS.find((t) => t.id === id) ?? null;

/** Estado de ánimo del tótem, de mayor a menor prioridad. */
export type TotemMood = 'cerca' | 'racha' | 'telaranas' | 'congelado' | 'humo' | 'reposo';
export const DRY_SMOKE = 8;
export const DRY_FROZEN = 10;
export const DRY_COBWEB = 15;

export interface TotemStatus {
  mood: TotemMood;
  crown: 'linea' | 'bingo' | null; // premio ya dado por bueno a este cartón
  drought: number; // bolas seguidas sin salir ningún número del cartón
  recentHits: number; // aciertos en las 3 últimas bolas
}

/**
 * @param grid cartón (3×9)
 * @param drawn bolas extraídas, en orden
 * @param lineAwarded ¿ya se ha dado alguna línea en la partida? (entonces se juega a bingo)
 * @param mine premios dados por buenos a este cartón
 */
export function totemStatus(
  grid: Cell[][], drawn: readonly number[], lineAwarded: boolean,
  mine: { line: boolean; bingo: boolean } = { line: false, bingo: false },
): TotemStatus {
  const nums = new Set(grid.flat().filter((n): n is number => n != null));
  const out = new Set(drawn);
  let drought = 0;
  for (let i = drawn.length - 1; i >= 0 && !nums.has(drawn[i]); i--) drought++;
  const recentHits = drawn.slice(-3).filter((n) => nums.has(n)).length;
  const crown = mine.bingo ? 'bingo' : mine.line ? 'linea' : null;

  const missingPerRow = grid.map((row) => row.filter((n) => n != null && !out.has(n)).length);
  const missingTotal = [...nums].filter((n) => !out.has(n)).length;
  // «Cerca»: a una (o ya completo sin cantar) del premio que está en juego. Se muestra igual en
  // ambos casos para no delatar que el cartón ya tiene premio: cantarlo es cosa del jugador.
  const near = !mine.bingo && drawn.length > 0 && (lineAwarded ? missingTotal <= 1 : missingPerRow.some((m) => m <= 1));

  let mood: TotemMood = 'reposo';
  if (near) mood = 'cerca';
  else if (recentHits >= 2) mood = 'racha';
  else if (drought >= DRY_COBWEB) mood = 'telaranas';
  else if (drought >= DRY_FROZEN) mood = 'congelado';
  else if (drought >= DRY_SMOKE) mood = 'humo';
  return { mood, crown, drought, recentHits };
}

/** Texto breve para el jugador (móvil). */
export function moodText(s: TotemStatus): string {
  switch (s.mood) {
    case 'cerca': return '¡Estás cerca!';
    case 'racha': return '¡En racha!';
    case 'telaranas': return `${s.drought} bolas sin salir ninguno tuyo… telarañas`;
    case 'congelado': return `${s.drought} bolas sin salir ninguno tuyo: congelado`;
    case 'humo': return `${s.drought} bolas sin salir ninguno tuyo: echa humo`;
    default: return s.crown === 'bingo' ? '¡Bingo!' : s.crown === 'linea' ? 'Línea conseguida' : 'Sin novedad';
  }
}

/** Orden en la grada: primero quien está cerca del premio, luego en racha; el resto por número. */
export const MOOD_RANK: Record<TotemMood, number> = { cerca: 0, racha: 1, reposo: 2, humo: 3, congelado: 4, telaranas: 5 };
