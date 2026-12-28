// Geometría pura para transiciones Shared-Element (FLIP) y Portal Iris en el escenario del bombo.

export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Posición y tamaño de una bola medidos en coordenadas locales del escenario. */
export interface BallAnchor {
  cx: number;
  cy: number;
  size: number;
  /** Porcentaje horizontal del centro dentro del escenario (0–100). */
  ox: number;
  /** Porcentaje vertical del centro dentro del escenario (0–100). */
  oy: number;
}

export interface FlipDelta {
  dx: number;
  dy: number;
  scale: number;
}

/** Convierte un rectángulo de viewport en un ancla relativa al escenario. */
export function anchorInStage(ball: RectLike, stage: RectLike): BallAnchor | null {
  if (ball.width <= 0 || ball.height <= 0 || stage.width <= 0 || stage.height <= 0) return null;
  const cx = ball.left + ball.width / 2 - stage.left;
  const cy = ball.top + ball.height / 2 - stage.top;
  const ox = Math.max(0, Math.min(100, (cx / stage.width) * 100));
  const oy = Math.max(0, Math.min(100, (cy / stage.height) * 100));
  return { cx, cy, size: Math.min(ball.width, ball.height), ox, oy };
}

/**
 * Calcula el desplazamiento y escala inicial (Inversión FLIP) para que un elemento
 * recién montado en `to` parezca empezar exactamente en `from` y viaje a `none`.
 */
export function computeFlip(from: BallAnchor, to: BallAnchor): FlipDelta | null {
  if (from.size <= 0 || to.size <= 0) return null;
  const dx = from.cx - to.cx;
  const dy = from.cy - to.cy;
  const scale = from.size / to.size;
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(scale) || scale <= 0) return null;
  // Evita animar desplazamientos despreciables.
  if (Math.hypot(dx, dy) < 4 && Math.abs(scale - 1) < 0.04) return null;
  return { dx, dy, scale };
}
