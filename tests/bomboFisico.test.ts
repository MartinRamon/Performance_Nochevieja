import { describe, expect, it } from 'vitest';
import { BomboFisico, PASO, RADIO, TUBO, puntoTubo } from '../src/lib/bomboFisico';
import { TOTAL_BALLS } from '../src/lib/cards';
import { cyrb128, sfc32 } from '../src/lib/rng';

const todas = () => Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1);
const nuevo = (nums = todas()) => new BomboFisico(nums, { rng: sfc32(...cyrb128('bombo')) });
const avanza = (b: BomboFisico, ms: number) => { for (let t = 0; t < ms; t += PASO) b.avanzar(PASO); };

describe('bombo físico', () => {
  it('en reposo las bolas descansan abajo y no se salen', () => {
    const b = nuevo();
    avanza(b, 2000);
    const v = b.vista();
    expect(v).toHaveLength(TOTAL_BALLS);
    expect(v.every((p) => p.y > -RADIO * 0.2)).toBe(true);
    expect(Math.max(...v.map((p) => Math.hypot(p.x, p.y)))).toBeLessThan(RADIO);
  });

  it('con el soplador las bolas se reparten por la esfera sin salirse', () => {
    const b = nuevo();
    b.modo = 'mezcla';
    let arriba = 0, muestras = 0, maxD = 0;
    for (let s = 0; s < 10; s++) {
      avanza(b, 1000);
      for (const p of b.vista()) { muestras++; if (p.y < 0) arriba++; maxD = Math.max(maxD, Math.hypot(p.x, p.y)); }
    }
    expect(maxD).toBeLessThan(RADIO);
    expect(arriba / muestras).toBeGreaterThan(0.2); // no se quedan todas en el fondo…
    expect(arriba / muestras).toBeLessThan(0.8); // …ni pegadas al techo
  });

  it('extrae la bola pedida por el tubo en un tiempo acotado', () => {
    const b = nuevo();
    b.modo = 'mezcla';
    avanza(b, 1000);
    for (const n of [15, 1, 50, 31]) {
      let t = 0, salio = -1;
      b.extraer(n, (x) => { expect(x).toBe(n); salio = t; });
      expect(b.extrayendo).toBe(n);
      while (salio < 0 && t < 3000) { b.avanzar(PASO); t += PASO; }
      expect(salio).toBeGreaterThan(0);
      expect(salio).toBeLessThan(1300); // empuje (≤ 550 ms) + tubo (650 ms)
      expect(b.vista().some((p) => p.n === n)).toBe(false);
      expect(b.extrayendo).toBe(null);
    }
    expect(b.cuantas).toBe(TOTAL_BALLS - 4);
  });

  it('una bola que ya no está sale al momento', () => {
    const b = nuevo([1, 2, 3]);
    let salio = false;
    b.extraer(50, () => (salio = true));
    expect(salio).toBe(true);
  });

  it('cancela una extracción a medias sin llamar a onSale ni dejar la bola atascada', () => {
    const b = nuevo();
    b.modo = 'mezcla';
    avanza(b, 500);
    let salio = false;
    b.extraer(15, () => (salio = true));
    avanza(b, 300);
    expect(b.extrayendo).toBe(15);
    b.cancelarExtraccion();
    expect(b.extrayendo).toBe(null);
    expect(b.vista().some((p) => p.n === 15)).toBe(false);
    avanza(b, 2000);
    expect(salio).toBe(false);
    expect(b.cuantas).toBe(TOTAL_BALLS - 1);
  });

  it('se sincroniza con las bolas que quedan (p. ej., al reanudar una partida)', () => {
    const b = nuevo();
    b.sincronizar(todas().filter((n) => n % 2));
    expect(b.cuantas).toBe(25);
    b.sincronizar([...todas().filter((n) => n % 2), 2]);
    expect(b.cuantas).toBe(26);
    avanza(b, 1500);
    expect(b.vista().every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Math.hypot(p.x, p.y) < RADIO)).toBe(true);
  });

  it('el tubo empieza en la boca de la esfera y acaba en su salida', () => {
    expect(puntoTubo(0)).toEqual(TUBO[0]);
    expect(puntoTubo(1)).toEqual(TUBO[TUBO.length - 1]);
    const m = puntoTubo(0.5);
    expect(m.y).toBeLessThan(-RADIO);
  });
});
