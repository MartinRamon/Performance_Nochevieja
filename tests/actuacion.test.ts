import { describe, expect, it } from 'vitest';
import { ACCIONES, Actor, BASE, CANALES, LIMITES, palabras, planGestos, ruido, type Accion, type Postura } from '../src/lib/actuacion';
import { cyrb128, sfc32 } from '../src/lib/rng';

function escena(semilla = 'p', calma = false) {
  let t = 1000;
  const a = new Actor({ ahora: () => t, rng: sfc32(...cyrb128(semilla)), calma });
  /** Avanza el reloj a 12 fotogramas por segundo y devuelve las posturas. */
  const avanza = (ms: number) => {
    const out: Postura[] = [];
    const fin = t + ms;
    while (t < fin) { t = Math.min(fin, t + 1000 / 12); out.push(a.update()); }
    return out;
  };
  return { a, avanza, get t() { return t; } };
}

describe('palabras de una frase', () => {
  it('marca número, nombre, énfasis y pregunta con tiempos crecientes', () => {
    const ps = palabras('¡El 15! La niña bonita.');
    expect(ps.map((p) => p.texto)).toEqual(['El', '15', 'La', 'niña', 'bonita']);
    expect(ps[1].numero).toBe(true);
    expect(ps[1].enfasis).toBe(true);
    expect(ps[3].enfasis).toBe(false); // la segunda oración no es exclamativa
    for (let i = 1; i < ps.length; i++) expect(ps[i].ms).toBeGreaterThan(ps[i - 1].ms);
    expect(ps.every((p) => p.fin >= p.ms)).toBe(true);

    const n = palabras('¡Línea para Ana! ¿Quién da más?', { nombre: 'Ana López' });
    expect(n.find((p) => p.texto === 'Ana')!.nombre).toBe(true);
    expect(n.find((p) => p.texto === 'más')!.pregunta).toBe(true);
  });
});

describe('gestos del habla (reglas tipo BEAT)', () => {
  const ps = palabras('¡El 15! La niña bonita, que viene con ganas.');
  it('señala al decir el número si hay bola a la que señalar', () => {
    const g = planGestos(ps, { numero: true });
    expect(g[0]).toMatchObject({ tipo: 'deictico', a: 'numero' });
    expect(g[0].ms).toBe(ps[1].ms); // el golpe cae en la palabra
  });
  it('sin objetivo, el número es un beat', () => {
    expect(planGestos(ps).some((x) => x.tipo === 'deictico')).toBe(false);
  });
  it('separa los beats más con poca energía que con mucha', () => {
    const largo = palabras('Bienvenidos todos esta noche tan especial para celebrar juntos el bingo más esperado del año entero.');
    const poca = planGestos(largo, { energia: 0 });
    const mucha = planGestos(largo, { energia: 1 });
    expect(mucha.length).toBeGreaterThan(poca.length);
    for (let i = 1; i < poca.length; i++) expect(poca[i].ms - poca[i - 1].ms).toBeGreaterThanOrEqual(700);
  });
  it('«señala» sin objetivo concreto apunta al público', () => {
    expect(planGestos(palabras('Atentos todos, que empezamos.'), { senalar: true }).some((x) => x.a === 'publico')).toBe(true);
  });
  it('pregunta: palmas arriba al final', () => {
    const g = planGestos(palabras('¿Pero aquí nadie juega o qué?'));
    expect(g[g.length - 1].tipo).toBe('pregunta');
  });
});

describe('actor', () => {
  it('parpadea antes de hablar y gesticula con las dos manos', () => {
    const s = escena();
    s.avanza(4000);
    s.a.hablar('¡El 15! La niña bonita.');
    const ps = s.avanza(1500);
    expect(ps.slice(0, 3).some((p) => p.parpado === 1)).toBe(true);
    expect(ps[ps.length - 1].hablando).toBe(true);
    // los golpes de la frase mueven también la mano izquierda, con su propia forma
    expect(Math.max(...ps.map((p) => p.izHombro))).toBeGreaterThan(BASE.izHombro + 20);
    expect(ps.some((p) => p.manoIzq !== 'abierta')).toBe(true);
    s.a.finHabla();
    const despues = s.avanza(1200);
    expect(Math.abs(despues[despues.length - 1].izHombro - BASE.izHombro)).toBeLessThan(8);
    expect(despues[despues.length - 1].hablando).toBe(false);
  });

  it('señala la bola al decir el número (brazo hacia ella y mirada)', () => {
    const s = escena();
    const bola = { dx: 3, dy: -1.5 };
    s.a.puntos.bola = bola;
    s.a.hablar('¡El 15!', { numero: bola });
    const g = planGestos(palabras('¡El 15!', { rate: 1.05 }), { numero: true })[0];
    const ps = s.avanza(g.ms + 300);
    const p = ps[ps.length - 1];
    expect(p.mano).toBe('senala');
    expect(p.manoIzq).not.toBe('senala'); // señala solo con la derecha
    expect(p.brHombro).toBeGreaterThan(100); // hacia arriba a la derecha
    expect(p.mirX).toBeGreaterThan(0.4);
  });

  it('los ojos se adelantan a la cabeza y la cabeza al cuerpo', () => {
    const s = escena();
    s.avanza(500);
    s.a.mirar({ dx: 4, dy: 0 });
    const ps = s.avanza(170);
    const p = ps[1]; // ~170 ms después
    expect(p.mirX).toBeGreaterThan(0.6);
    expect(p.cabGiro).toBeGreaterThan(0.2);
    expect(Math.abs(p.giro)).toBeLessThan(p.cabGiro * 0.5);
    const luego = s.avanza(1500);
    expect(luego[luego.length - 1].giro).toBeGreaterThan(0.3);
  });

  it('anda a saltitos hasta su destino y aterriza', () => {
    const s = escena();
    s.a.irA(1);
    const ps = s.avanza(400);
    expect(ps.some((p) => p.y < -0.02)).toBe(true); // saltitos
    expect(new Set(ps.map((p) => p.paso > 0)).size).toBe(2); // alterna los pies
    s.avanza(400);
    expect(s.a.x).toBeCloseTo(1, 5);
    expect(s.a.andando).toBe(false);
  });

  it('entra desde fuera de escena y saluda al llegar', () => {
    const s = escena();
    s.a.entrar();
    expect(s.a.x).toBeLessThan(-1);
    s.avanza(1000);
    expect(s.a.x).toBe(0);
    expect(s.a.haciendo('saludar')).toBe(true);
  });

  it('durante un vídeo se aparta agachado y vuelve después', () => {
    const s = escena();
    s.a.apartarse();
    const ps = s.avanza(1200);
    const p = ps[ps.length - 1];
    expect(p.x).toBeCloseTo(s.a.limites.apartado, 5);
    expect(p.y).toBeGreaterThan(0.9);
    s.a.volver();
    const q = s.avanza(1200);
    expect(q[q.length - 1].x).toBe(0);
    expect(q[q.length - 1].y).toBeLessThan(0.1);
  });

  it('cada acción termina y devuelve la postura de base', () => {
    for (const nombre of Object.keys(ACCIONES) as Accion[]) {
      if (!Number.isFinite(ACCIONES[nombre].dur)) continue;
      const s = escena(nombre);
      s.a.hacer(nombre);
      s.avanza(ACCIONES[nombre].dur + 500);
      expect(s.a.haciendo(nombre), nombre).toBe(false);
    }
  });

  it('en reposo hace algún tic cada pocos segundos', () => {
    const s = escena();
    const ps = s.avanza(25_000);
    // un tic se nota en el brazo libre (pajarita, reloj, aplauso…) o en el balanceo
    expect(ps.some((p) => Math.abs(p.brCodo - BASE.brCodo) > 40 || Math.abs(p.inclina) > 4)).toBe(true);
    // y parpadea varias veces
    let parpadeos = 0;
    for (let i = 1; i < ps.length; i++) if (ps[i].parpado && !ps[i - 1].parpado) parpadeos++;
    expect(parpadeos).toBeGreaterThanOrEqual(4);
  });

  it('con movimiento reducido no da saltos ni pasea', () => {
    const s = escena('c', true);
    s.a.irA(1);
    expect(s.a.x).toBe(1);
    s.a.hacer('celebrar');
    expect(Math.min(...s.avanza(2000).map((p) => p.y))).toBeGreaterThan(-0.05);
  });

  it('nunca se sale de los límites ni da NaN (secuencia aleatoria de órdenes)', () => {
    const s = escena('fuzz');
    const r = sfc32(...cyrb128('ordenes'));
    const acciones = Object.keys(ACCIONES) as Accion[];
    s.a.puntos = { bola: { dx: 3, dy: -1 }, fila: { dx: 2, dy: 0.5 } };
    for (let i = 0; i < 400; i++) {
      const o = Math.floor(r() * 9);
      if (o === 0) s.a.hacer(acciones[Math.floor(r() * acciones.length)]);
      else if (o === 1) s.a.irA(r() * 4 - 2);
      else if (o === 2) s.a.hablar('¡El 15! Atentos, ¿quién canta?', { numero: { dx: 3, dy: -1 }, gesto: 'senala' });
      else if (o === 3) s.a.finHabla();
      else if (o === 4) s.a.canto({ dx: 2 + r() * 3, dy: 0.4 });
      else if (o === 5) (r() < 0.5 ? s.a.apartarse() : s.a.volver());
      else if (o === 6) s.a.bingo({ dx: 3, dy: 0.4 });
      for (const p of s.avanza(r() * 700)) {
        for (const c of CANALES) {
          expect(Number.isFinite(p[c]), c).toBe(true);
          expect(p[c]).toBeGreaterThanOrEqual(LIMITES[c][0]);
          expect(p[c]).toBeLessThanOrEqual(LIMITES[c][1]);
        }
      }
    }
  });

  it('el ruido es suave y está acotado', () => {
    for (let x = 0; x < 20; x += 0.05) {
      expect(Math.abs(ruido(x, 1))).toBeLessThanOrEqual(1);
      expect(Math.abs(ruido(x + 0.05, 1) - ruido(x, 1))).toBeLessThan(0.25);
    }
  });
});
