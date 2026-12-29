import { describe, expect, it } from 'vitest';
import { TOTAL_BALLS } from '../src/lib/cards';
import { APODOS, FRASES, FRASES_BOLA, Guion, duracion, varsBola, visemaPorVolumen, visemas } from '../src/lib/presentador';

/** Generador pseudoaleatorio fijo (mulberry32) para pruebas reproducibles. */
function rng(seed = 1) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('guion del presentador', () => {
  it('canta siempre la frase personalizada para cada una de las 50 bolas', () => {
    const g = new Guion(FRASES, rng(3));
    for (let n = 1; n <= TOTAL_BALLS; n++) {
      expect(APODOS[n]).toBeTruthy();
      expect(FRASES_BOLA[n]).toBeTruthy();
      const r = g.elegir('bola', varsBola(n))!;
      expect(r.texto).toBe(FRASES_BOLA[n]);
      expect(r.texto).not.toMatch(/\{|\}/);
      expect(r.texto).toMatch(/^[¡¿]?[A-ZÁÉÍÓÚ0-9]/);
    }
  });

  it('sin apodo ni canto propio no elige frases que los piden', () => {
    const g = new Guion(FRASES, rng(5));
    for (let i = 0; i < 40; i++) {
      expect(g.elegir('bola', varsBola(47, {}))!.texto).not.toMatch(/undefined|\{apodo\}|\{cantado\}/);
    }
  });

  it('no repite la misma frase seguida', () => {
    const g = new Guion(FRASES, rng(7));
    let prev = '';
    for (let i = 0; i < 50; i++) {
      const t = g.elegir('linea', { nombre: 'Marta' })!.texto;
      expect(t).not.toBe(prev);
      prev = t;
    }
  });

  it('no repite ninguna frase suelta hasta haberlas dicho todas', () => {
    const sueltas = FRASES.filter((f) => f.on === 'suelta');
    expect(sueltas.length).toBe(12);
    const g = new Guion(FRASES, rng(11));
    const dichas = new Set<string>();
    for (let i = 0; i < sueltas.length; i++) dichas.add(g.elegir('suelta')!.texto);
    expect(dichas.size).toBe(sueltas.length);
  });

  it('devuelve null si ninguna frase tiene sus variables', () => {
    const g = new Guion(FRASES, rng(1));
    expect(g.elegir('revelado', {})).toBeNull();
    expect(g.elegir('revelado', { quien: 'Ana' })!.texto).toMatch(/Ana/);
  });

  it('cada frase usa solo variables conocidas', () => {
    for (const f of FRASES) expect(f.t.replace(/\{(n|apodo|cantado|quien|nombre|k)\}/g, '')).not.toMatch(/\{|\}/);
  });
});

describe('bocas', () => {
  it('una boca por vocal o labial, cierre en pausas y al final', () => {
    const p = visemas('¡Mamá, olé!');
    expect(p.map((x) => x.v).join('')).toBe('MAMAXXOEXX');
  });

  it('quita tildes y une vocales iguales seguidas', () => {
    expect(visemas('aa').filter((x) => x.v === 'A')).toHaveLength(1);
    expect(visemas('Él').map((x) => x.v)).toEqual(['E', 'X']);
  });

  it('las posiciones permiten resincronizar con la voz', () => {
    const t = 'El 15, la niña bonita';
    const p = visemas(t);
    const coma = p.find((x) => x.v === 'X' && x.ms > 100)!;
    expect(t[coma.i]).toBe(',');
  });

  it('duración razonable: unas 7–8 sílabas por segundo', () => {
    const ms = duracion(visemas('Buenas noches, familia'));
    expect(ms).toBeGreaterThan(800);
    expect(ms).toBeLessThan(2500);
  });

  it('boca por volumen', () => {
    expect(visemaPorVolumen(0)).toBe('X');
    expect(visemaPorVolumen(0.07)).toBe('E');
    expect(visemaPorVolumen(0.5)).toBe('A');
  });
});
