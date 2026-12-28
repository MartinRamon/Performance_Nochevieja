import { checkCard, type Card } from './cards';
import type { CantoKind } from './live';

export interface ShoutCheck {
  /** El bombo confirma oficialmente el premio cantado. */
  official: boolean;
  /** Números que el jugador ha marcado pero aún no han salido en el bombo. */
  notDrawn: number[];
  /** Números del cartón que ya han salido pero el jugador no ha marcado. */
  missed: number[];
}

/**
 * Compara las marcas manuales del móvil con las bolas oficiales recibidas de la TV.
 * Solo informativo: nunca bloquea cantar línea o bingo.
 */
export function diagnoseShout(
  card: Card,
  marks: readonly (readonly boolean[])[],
  drawn: readonly number[],
  kind: CantoKind,
): ShoutCheck {
  const drawnSet = new Set(drawn);
  const res = checkCard(card, drawnSet);
  const notDrawn: number[] = [];
  const missed: number[] = [];
  card.grid.forEach((row, r) => {
    row.forEach((n, c) => {
      if (n == null) return;
      const marked = !!marks[r]?.[c];
      const out = drawnSet.has(n);
      if (marked && !out) notDrawn.push(n);
      else if (!marked && out) missed.push(n);
    });
  });
  return {
    official: kind === 'linea' ? res.line : res.bingo,
    notDrawn,
    missed,
  };
}
