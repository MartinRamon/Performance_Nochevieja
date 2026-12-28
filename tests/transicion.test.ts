import { describe, expect, it } from 'vitest';
import { VENTANA, anchorInStage, computeFlip, computeNacimiento } from '../src/lib/transicion';

describe('transicion (geometría FLIP y Portal Iris)', () => {
  const stage = { left: 0, top: 0, width: 1600, height: 900 };

  it('calcula el centro en píxeles y porcentajes relativos al escenario', () => {
    const a = anchorInStage({ left: 680, top: 280, width: 240, height: 240 }, stage)!;
    expect(a.cx).toBe(800);
    expect(a.cy).toBe(400);
    expect(a.size).toBe(240);
    expect(a.ox).toBeCloseTo(50, 4);
    expect(a.oy).toBeCloseTo(44.444, 2);
  });

  it('calcula la inversión FLIP exacta de centro a esquina y de vuelta', () => {
    const center = anchorInStage({ left: 680, top: 280, width: 240, height: 240 }, stage)!;
    const corner = anchorInStage({ left: 24, top: 72, width: 110, height: 110 }, stage)!;
    const toCorner = computeFlip(center, corner)!;
    expect(toCorner.dx).toBeCloseTo(800 - 79, 4);
    expect(toCorner.dy).toBeCloseTo(400 - 127, 4);
    expect(toCorner.scale).toBeCloseTo(240 / 110, 4);

    const back = computeFlip(corner, center)!;
    expect(back.dx).toBeCloseTo(-toCorner.dx, 4);
    expect(back.dy).toBeCloseTo(-toCorner.dy, 4);
    expect(back.scale).toBeCloseTo(110 / 240, 4);
  });

  it('devuelve null ante rectángulos vacíos o desplazamientos nulos', () => {
    expect(anchorInStage({ left: 0, top: 0, width: 0, height: 100 }, stage)).toBeNull();
    const same = anchorInStage({ left: 100, top: 100, width: 110, height: 110 }, stage)!;
    expect(computeFlip(same, same)).toBeNull();
  });

  it('la imagen grande nace exactamente donde está la miniatura de la bola', () => {
    const bola = anchorInStage({ left: 680, top: 280, width: 240, height: 240 }, stage)!;
    for (const imagen of [{ width: 1920, height: 1080 }, { width: 900, height: 1600 }, { width: 500, height: 500 }]) {
      const n = computeNacimiento(bola, stage, imagen)!;
      const k = Math.min(stage.width / imagen.width, stage.height / imagen.height);
      // El lado corto, ya escalado, llena la ventana redonda de la bola (igual que `object-fit: cover`)
      expect(Math.min(imagen.width, imagen.height) * k * n.scale).toBeCloseTo(240 * VENTANA, 4);
      expect(stage.width / 2 + n.dx).toBeCloseTo(bola.cx, 4);
      expect(stage.height / 2 + n.dy).toBeCloseTo(bola.cy, 4);
      // Círculo e imagen crecen en la misma proporción: van a la par durante la apertura
      expect(n.r1 / n.r0).toBeCloseTo(1 / n.scale, 6);
    }
    expect(computeNacimiento(bola, stage, { width: 0, height: 0 })).toBeNull();
  });
});
