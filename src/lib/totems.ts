// Tótems: catálogo, estado reactivo y evolución acumulativa según cómo le va al cartón.
// Todo se calcula con los números del cartón que HAN SALIDO (no con las marcas manuales),
// para no castigar a quien marca tarde. Umbrales calibrados por simulación (docs/IDEAS_FRONTEND.md §5.2).
import type { Cell } from './cards';
import { TOTEM_ID_RE } from './types';

export interface TotemDef {
  id: string; // mismo formato que en la base de datos (TOTEM_ID_RE)
  name: string;
  bg: string; // fondo del medallón / sello en el cartón
}

export const TOTEMS: readonly TotemDef[] = [
  { id: 'anis', name: 'Cassalla del tomás', bg: '#dceeff' },
  { id: 'gato', name: 'Felipe', bg: '#ffe5c8' },
  { id: 'cerveza', name: 'Tercio de fontana', bg: '#fff0bd' },
  { id: 'maria', name: 'Hierba', bg: '#d7f5cf' },
  { id: 'trombon', name: 'Trombón del Pauer', bg: '#ffefc2' },
  { id: 'banderin', name: 'Árbitros maricones', bg: '#ffe3c4' },
  { id: 'bigote', name: 'Barba del Pep', bg: '#e8e0f5' },
  { id: 'vaper', name: 'Vape', bg: '#d4f7dc' },
  { id: 'turbante', name: 'El moro del Spelunky', bg: '#ffd9d4' },
];
export const TOTEM_IDS = TOTEMS.map((t) => t.id);
for (const id of TOTEM_IDS) if (!TOTEM_ID_RE.test(id)) throw new Error(`Identificador de tótem no válido: ${id}`);

export const totemDef = (id: string | null | undefined) => TOTEMS.find((t) => t.id === id) ?? null;

/** Estado de ánimo del tótem, de mayor a menor prioridad (calibrado para 50 bolas y 12 números). */
export type TotemMood = 'cerca' | 'racha' | 'telaranas' | 'congelado' | 'humo' | 'reposo';
export const DRY_SMOKE = 5;
export const DRY_FROZEN = 7;
export const DRY_COBWEB = 10;

/** Nivel evolutivo acumulativo (0–4) según total de aciertos del cartón (0–12). */
export type TotemLevel = 0 | 1 | 2 | 3 | 4;

export interface EvoStage {
  level: TotemLevel;
  minHits: number;
  label: string;
  detail: string;
}

export const EVO_STAGES: readonly EvoStage[] = [
  { level: 0, minHits: 0, label: 'Recién llegado', detail: 'Aspecto base' },
  { level: 1, minHits: 2, label: 'Calentando', detail: 'Pajarita de gala' },
  { level: 2, minHits: 5, label: 'En la fiesta', detail: 'Gafas de fiesta' },
  { level: 3, minHits: 8, label: 'Modo VIP', detail: 'Capa VIP y destellos' },
  { level: 4, minHits: 10, label: 'Leyenda', detail: 'Aura dorada y cotillón' },
];

export function levelForHits(hits: number): TotemLevel {
  for (let i = EVO_STAGES.length - 1; i >= 0; i--) {
    if (hits >= EVO_STAGES[i].minHits) return EVO_STAGES[i].level;
  }
  return 0;
}

export function evoStage(level: TotemLevel): EvoStage {
  return EVO_STAGES[level] ?? EVO_STAGES[0];
}

export interface TotemStatus {
  mood: TotemMood;
  crown: 'linea' | 'bingo' | null; // premio ya dado por bueno a este cartón
  drought: number; // bolas seguidas sin salir ningún número del cartón
  recentHits: number; // aciertos en las 3 últimas bolas
  hits: number; // total de números del cartón que ya han salido (0–15)
  level: TotemLevel; // etapa evolutiva acumulativa (0–4)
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
  const hits = nums.size - missingTotal;
  const level = levelForHits(hits);
  // «Cerca»: a una (o ya completo sin cantar) del premio que está en juego. Se muestra igual en
  // ambos casos para no delatar que el cartón ya tiene premio: cantarlo es cosa del jugador.
  const near = !mine.bingo && drawn.length > 0 && (lineAwarded ? missingTotal <= 1 : missingPerRow.some((m) => m <= 1));

  let mood: TotemMood = 'reposo';
  if (near) mood = 'cerca';
  else if (recentHits >= 2) mood = 'racha';
  else if (drought >= DRY_COBWEB) mood = 'telaranas';
  else if (drought >= DRY_FROZEN) mood = 'congelado';
  else if (drought >= DRY_SMOKE) mood = 'humo';
  return { mood, crown, drought, recentHits, hits, level };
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
