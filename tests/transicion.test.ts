import { describe, expect, it } from 'vitest';
import { anchorInStage, computeFlip } from '../src/lib/transicion';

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
});
