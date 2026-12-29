import { describe, expect, it } from 'vitest';
import { TOTAL_BALLS, checkCard, generateCards } from '../src/lib/cards';
import { APODOS, FRASES, FRASES_BOLA, Guion, TOTAL_SUELTAS, debeDecirSuelta, duracion, esperaSueltaMs, siguienteInicio, varsBola, visemaPorVolumen, visemas } from '../src/lib/presentador';
import { seededRng, shuffle } from '../src/lib/rng';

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

  it('dispone de 2 discursos de presentación de ~30 s que alternan entre partidas', () => {
    const inicios = FRASES.filter((f) => f.on === 'inicio');
    expect(inicios.map((f) => f.id)).toEqual(['ini1', 'ini2']);
    for (const f of inicios) {
      const seg = duracion(visemas(f.t)) / 0.88 / 1000;
      expect(seg).toBeGreaterThanOrEqual(25);
      expect(seg).toBeLessThanOrEqual(38);
    }
    expect(siguienteInicio(null)?.id).toBe('ini1');
    expect(siguienteInicio('ini1')?.id).toBe('ini2');
    expect(siguienteInicio('ini2')?.id).toBe('ini1');
    expect(siguienteInicio('desconocido')?.id).toBe('ini1');
  });
});

describe('planificación de frases extra', () => {
  it('reparte las 12 frases extra en la primera mitad sin repetir tras terminar', () => {
    const bolas: number[] = [];
    let ultima = 0;
    for (let bola = 1; bola <= TOTAL_BALLS; bola++) {
      if (debeDecirSuelta({ bola, ultimaSuelta: ultima, dichas: bolas.length })) {
        bolas.push(bola);
        ultima = bola;
      }
    }
    expect(bolas).toHaveLength(TOTAL_SUELTAS);
    expect(bolas[0]).toBe(2);
    expect(bolas[bolas.length - 1]).toBeLessThanOrEqual(26);
  });

  it('acelera si se saltaron turnos o un cartón se acerca al bingo para no dejar frases sin decir', () => {
    expect(debeDecirSuelta({ bola: 18, ultimaSuelta: 17, dichas: 2 })).toBe(true);
    expect(debeDecirSuelta({ bola: 14, ultimaSuelta: 13, dichas: 5, minFaltanBingo: 2 })).toBe(true);
    expect(debeDecirSuelta({ bola: 25, ultimaSuelta: 23, dichas: TOTAL_SUELTAS, minFaltanBingo: 1 })).toBe(false);
  });

  it('dice las 12 frases extra antes de que alguien cante bingo en partidas de 25 cartones', () => {
    for (let s = 0; s < 30; s++) {
      const cards = generateCards(25, `bingo-${s}`);
      const order = shuffle(Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1), seededRng(`ord-${s}`));
      const drawn = new Set<number>();
      let dichas = 0;
      let ultima = 0;
      for (let i = 0; i < order.length; i++) {
        drawn.add(order[i]);
        const minFaltanBingo = cards.reduce((m, c) => Math.min(m, checkCard(c, drawn).missing), Infinity);
        if (minFaltanBingo === 0) break;
        if (debeDecirSuelta({ bola: i + 1, ultimaSuelta: ultima, dichas, minFaltanBingo })) {
          dichas++;
          ultima = i + 1;
        }
      }
      expect(dichas).toBe(TOTAL_SUELTAS);
    }
  });

  it('esperaSueltaMs reduce ligeramente el tiempo antes de la frase extra respecto al turno normal', () => {
    for (const secs of [2, 4, 5, 6, 8]) {
      const ms = esperaSueltaMs(secs);
      expect(ms).toBeGreaterThanOrEqual(1000);
      expect(ms).toBeLessThanOrEqual(3500);
      expect(ms).toBeLessThan(secs * 1000);
    }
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
