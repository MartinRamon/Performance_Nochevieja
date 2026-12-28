// Premios de la noche: se calculan en la TV al terminar la partida, solo con lo que ella ya sabe
// (cartones, bolas, toques y contenido). Son una broma final: no cambian el resultado del bingo.
import type { Card } from './cards';
import type { CardRow } from './types';

export type PremioId = 'aUna' | 'gafe' | 'pesado' | 'contenido';

export interface Ganador {
  card: number | null; // null en el premio al contenido (va a una persona, no a un cartón)
  nombre: string;
  totem: string | null;
  fotos: string[]; // miniaturas (solo en el premio al contenido)
}

export interface Premio {
  id: PremioId;
  titulo: string;
  motivo: string; // por qué se da
  dato: string; // la cifra, con su unidad
  k: number;
  ganadores: Ganador[]; // más de uno si hay empate
}

/** Mínimo para que el premio tenga gracia (calibrado para 50 bolas): por debajo no se entrega. */
export const MINIMO: Record<PremioId, number> = { aUna: 2, gafe: 6, pesado: 10, contenido: 2 };

export interface DatosPremios {
  cards: readonly Card[];
  drawn: readonly number[];
  lineWinners: readonly number[];
  bingoWinners: readonly number[];
  /** Bolas que habían salido al darse la primera línea (si no se sabe, se deduce). */
  lineAt?: number | null;
  asignados: readonly CardRow[];
  toques: Readonly<Record<number, number>>;
  /** Contenido de la partida. `foto`: miniatura, solo si ya se ha revelado. */
  contenidos: readonly { autor: string | null; foto: string | null }[];
}

/** Bolas necesarias para que el cartón complete su primera fila (Infinity si no la completa). */
function primeraLinea(card: Card, drawn: readonly number[]): number {
  const pos = new Map(drawn.map((n, i) => [n, i + 1]));
  return Math.min(...card.grid.map((row) => Math.max(...row.map((n) => (n == null ? 0 : pos.get(n) ?? Infinity)))));
}

/**
 * Bolas que el cartón ha pasado exactamente a una del premio en juego sin llevárselo: de la línea
 * hasta que alguien la canta y del bingo desde entonces.
 */
export function bolasAUna(card: Card, drawn: readonly number[], lineAt: number, ganoLinea: boolean, ganoBingo: boolean): number {
  const faltan = card.grid.map((row) => new Set(row.filter((n): n is number => n != null)));
  let k = 0;
  drawn.forEach((n, i) => {
    for (const f of faltan) f.delete(n);
    if (i + 1 <= lineAt) {
      if (!ganoLinea && Math.min(...faltan.map((f) => f.size)) === 1) k++;
    } else if (!ganoBingo && faltan.reduce((s, f) => s + f.size, 0) === 1) k++;
  });
  return k;
}

/** Racha más larga de bolas seguidas sin que saliera ningún número del cartón. */
export function rachaSeca(card: Card, drawn: readonly number[]): number {
  const nums = new Set(card.grid.flat());
  let max = 0, seguidas = 0;
  for (const n of drawn) { seguidas = nums.has(n) ? 0 : seguidas + 1; max = Math.max(max, seguidas); }
  return max;
}

/** Clave para reconocer a la misma persona aunque escriba su nombre de otra forma («ANA », «Ana»). */
export const claveNombre = (s: string | null) =>
  (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** «Ana», «Ana y Luis», «Ana, Luis, Marta y 2 más». */
export function juntar(nombres: readonly string[], max = 3): string {
  if (nombres.length > max) return `${nombres.slice(0, max).join(', ')} y ${nombres.length - max} más`;
  return nombres.length < 2 ? (nombres[0] ?? '') : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
}

/** Los que alcanzan el valor más alto (todos los empatados), si llega al mínimo. */
function mejores<T>(xs: readonly T[], valor: (x: T) => number, minimo: number): { k: number; quienes: T[] } | null {
  const k = Math.max(-Infinity, ...xs.map(valor));
  return k >= minimo ? { k, quienes: xs.filter((x) => valor(x) === k) } : null;
}

export function calcularPremios(d: DatosPremios): Premio[] {
  // Solo optan los cartones que tiene alguien: los que nadie ha pedido no se premian.
  const enJuego = d.asignados
    .filter((r) => r.channel != null && r.number >= 1 && r.number <= d.cards.length)
    .sort((a, b) => a.number - b.number);
  const carton = (r: CardRow) => d.cards[r.number - 1];
  const ganador = (r: CardRow): Ganador => ({
    card: r.number, nombre: r.player_name?.trim() || `Cartón nº ${r.number}`, totem: r.totem, fotos: [],
  });
  const lineAt = d.lineAt ?? (d.lineWinners.length
    ? Math.min(d.drawn.length, ...d.lineWinners.map((n) => (d.cards[n - 1] ? primeraLinea(d.cards[n - 1], d.drawn) : Infinity)))
    : d.drawn.length);

  const premios: Premio[] = [];
  const dar = (id: PremioId, titulo: string, motivo: string, unidad: string, r: { k: number; quienes: CardRow[] } | null) => {
    if (r) premios.push({ id, titulo, motivo, dato: `${r.k} ${unidad}`, k: r.k, ganadores: r.quienes.map(ganador) });
  };

  const porAutor = new Map<string, { nombre: string; k: number; fotos: string[] }>();
  for (const c of d.contenidos) {
    const clave = claveNombre(c.autor);
    if (!clave) continue;
    const a = porAutor.get(clave) ?? { nombre: c.autor!.trim(), k: 0, fotos: [] };
    a.k++;
    if (c.foto) a.fotos.push(c.foto);
    porAutor.set(clave, a);
  }
  const subio = mejores([...porAutor.values()], (a) => a.k, MINIMO.contenido);
  if (subio) {
    premios.push({
      id: 'contenido', titulo: 'La fábrica de recuerdos', motivo: 'Quien más contenido ha subido', dato: `${subio.k} contenidos`, k: subio.k,
      ganadores: subio.quienes.map((a) => ({ card: null, nombre: a.nombre, totem: null, fotos: a.fotos.slice(0, 3) })),
    });
  }
  dar('pesado', 'El más pesado', 'Quien más ha tocado a su personaje', 'toques', mejores(enJuego, (r) => d.toques[r.number] ?? 0, MINIMO.pesado));
  dar('gafe', 'El gafe de la noche', 'La racha más larga sin que saliera un número suyo', 'bolas seguidas',
    mejores(enJuego, (r) => rachaSeca(carton(r), d.drawn), MINIMO.gafe));
  dar('aUna', 'El eterno «a una»', 'Quien más bolas ha pasado a un número del premio', 'bolas a una',
    mejores(enJuego, (r) => bolasAUna(carton(r), d.drawn, lineAt, d.lineWinners.includes(r.number), d.bingoWinners.includes(r.number)), MINIMO.aUna));
  return premios;
}
