import { describe, expect, it } from 'vitest';
import { BomboFisico, MESA_X, MESA_Y, PASO, TUBO, puntoTubo } from '../src/lib/bomboFisico';
import { TOTAL_BALLS } from '../src/lib/cards';
import { cyrb128, sfc32 } from '../src/lib/rng';

const todas = () => Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1);
const nuevo = (nums = todas()) => new BomboFisico(nums, { rng: sfc32(...cyrb128('billar')) });
const avanza = (b: BomboFisico, ms: number) => { for (let t = 0; t < ms; t += PASO) b.avanzar(PASO); };

describe('mesa de billar física', () => {
  it('en reposo las 50 bolas forman el triángulo dentro del tapete', () => {
    const b = nuevo();
    avanza(b, 500);
    const v = b.vista();
    expect(v).toHaveLength(TOTAL_BALLS);
    expect(v.every((p) => Math.abs(p.x) <= MESA_X && Math.abs(p.y) <= MESA_Y)).toBe(true);
    // El vértice del triángulo queda hacia el centro-derecha y la blanca a la izquierda.
    expect(b.estadoTaco().blanca.x).toBeLessThan(-100);
    expect(Math.max(...v.map((p) => p.x))).toBeGreaterThan(80);
  });

  it('al extraer rompe el triángulo, varía de tronera sin repetir seguida y rebobina al triángulo', () => {
    const b = nuevo();
    b.modo = 'mezcla';
    avanza(b, 400);
    const troneras: number[] = [];
    for (const n of [15, 1, 50, 31, 12, 22]) {
      let t = 0, salio = -1;
      b.extraer(n, (x) => { expect(x).toBe(n); salio = t; });
      const ti = b.estadoTaco().troneraActiva;
      expect(ti).not.toBeNull();
      if (troneras.length) expect(ti).not.toBe(troneras.at(-1));
      troneras.push(ti!);
      expect(b.extrayendo).toBe(n);
      while (salio < 0 && t < 2500) { b.avanzar(PASO); t += PASO; }
      expect(salio).toBeGreaterThan(100);
      expect(salio).toBeLessThan(1350);
      expect(b.vista().some((p) => p.n === n)).toBe(false);
      expect(b.extrayendo).toBe(null);
      // Tras salir, se activa el retorno magnético y en ~700 ms queda el triángulo recolocado.
      expect(b.rebobinando).toBe(true);
      avanza(b, 750);
      expect(b.rebobinando).toBe(false);
      expect(b.estadoTaco().blanca.x).toBeLessThan(-180);
      expect(b.vista().every((p) => Math.abs(p.x) <= MESA_X && Math.abs(p.y) <= MESA_Y)).toBe(true);
    }
    expect(new Set(troneras).size).toBeGreaterThanOrEqual(3);
    expect(b.cuantas).toBe(TOTAL_BALLS - 6);
  });

  it('una bola que ya no está sale al momento', () => {
    const b = nuevo([1, 2, 3]);
    let salio = false;
    b.extraer(50, () => (salio = true));
    expect(salio).toBe(true);
  });

  it('cancela una extracción a medias sin llamar a onSale y recoloca el triángulo', () => {
    const b = nuevo();
    b.modo = 'mezcla';
    let salio = false;
    b.extraer(15, () => (salio = true));
    avanza(b, 300);
    expect(b.extrayendo).toBe(15);
    b.cancelarExtraccion();
    expect(b.extrayendo).toBe(null);
    expect(b.vista().some((p) => p.n === 15)).toBe(false);
    avanza(b, 1500);
    expect(salio).toBe(false);
    expect(b.cuantas).toBe(TOTAL_BALLS - 1);
  });

  it('se sincroniza con las bolas que quedan (p. ej., al reanudar una partida)', () => {
    const b = nuevo();
    b.sincronizar(todas().filter((n) => n % 2));
    expect(b.cuantas).toBe(25);
    b.sincronizar([...todas().filter((n) => n % 2), 2]);
    expect(b.cuantas).toBe(26);
    avanza(b, 800);
    expect(b.vista().every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) <= MESA_X && Math.abs(p.y) <= MESA_Y)).toBe(true);
  });

  it('la salida empieza en la tronera y acaba fuera de la mesa', () => {
    expect(puntoTubo(0)).toEqual(TUBO[0]);
    expect(puntoTubo(1)).toEqual(TUBO[TUBO.length - 1]);
  });
});
