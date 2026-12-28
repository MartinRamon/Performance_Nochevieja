// Bombo de aire con física (matter.js): las bolas que quedan rebotan dentro de una esfera con un
// soplador en la base, como las máquinas de sorteo de mezcla por aire (un ventilador abajo agita
// las bolas y la bola sorteada sube por un tubo: https://en.wikipedia.org/wiki/Lottery_machine).
//
// Es solo la puesta en escena: el número que sale ya lo ha decidido `g.order`. La bola elegida se
// empuja hacia la boca del tubo y, si no llega a tiempo, se lleva directamente (así la extracción
// dura siempre lo mismo). El mundo se mide en unidades propias (radio de la esfera = 200) y el
// componente lo escala al tamaño de pantalla.

import Matter from 'matter-js';

const { Engine, Bodies, Body, Composite } = Matter;

/** Radio interior de la esfera, en unidades del mundo. */
export const RADIO = 200;
/** Radio de cada bola: 50 bolas ocupan ~32 % del círculo, bien legibles dentro del bombo. */
export const BOLA_R = 16;
/** Recorrido del tubo de salida (sale por arriba y gira a la derecha), en unidades del mundo. */
export const TUBO: { x: number; y: number }[] = [
  { x: 0, y: -RADIO + BOLA_R },
  { x: 0, y: -RADIO - 40 },
  { x: 12, y: -RADIO - 70 },
  { x: 45, y: -RADIO - 88 },
  { x: 95, y: -RADIO - 92 },
];
/** Paso fijo de la simulación (ms). */
export const PASO = 1000 / 60;

export type Modo = 'reposo' | 'mezcla';
export interface BolaVista { n: number; x: number; y: number; a: number; saliendo: boolean }

const PARED = 0x0002, BOLA = 0x0004;
const CAPTURA_MAX = 550; // ms empujando hacia el tubo antes de llevarla directamente
const TUBO_MS = 650; // ms recorriendo el tubo


interface Extraccion { n: number; t0: number; fase: 'captura' | 'tubo'; desde?: { x: number; y: number }; tTubo?: number; onSale?: (n: number) => void }

export class BomboFisico {
  readonly engine = Engine.create({ gravity: { x: 0, y: 1, scale: 0.001 }, positionIterations: 6, velocityIterations: 4 });
  modo: Modo = 'reposo';
  /** Fuerza del chorro central (en gravedades). */
  soplo = 8;
  private bolas = new Map<number, Matter.Body>();
  private t = 0;
  private acum = 0;
  private ext: Extraccion | null = null;
  private rng: () => number;

  constructor(numeros: Iterable<number>, o: { rng?: () => number } = {}) {
    this.rng = o.rng ?? Math.random;
    // Esfera: anillo de 48 segmentos estáticos, gruesos para que nada lo atraviese con el soplador.
    const N = 48, grosor = 60;
    const lado = 2 * (RADIO + grosor / 2) * Math.tan(Math.PI / N) + 2;
    const paredes = Array.from({ length: N }, (_, i) => {
      const a = (i / N) * 2 * Math.PI;
      const r = RADIO + grosor / 2;
      return Bodies.rectangle(Math.cos(a) * r, Math.sin(a) * r, grosor, lado, {
        isStatic: true, angle: a, restitution: 0.4, friction: 0.02,
        collisionFilter: { category: PARED, mask: BOLA },
      });
    });
    Composite.add(this.engine.world, paredes);
    this.sincronizar(numeros, true);
  }

  /** Deja dentro exactamente estas bolas (añade las que falten y quita las que sobren). */
  sincronizar(numeros: Iterable<number>, inicial = false) {
    const quedan = new Set(numeros);
    for (const [n, b] of this.bolas) {
      if (!quedan.has(n) && this.ext?.n !== n) { Composite.remove(this.engine.world, b); this.bolas.delete(n); }
    }
    const nuevas = [...quedan].filter((n) => !this.bolas.has(n));
    nuevas.forEach((n, i) => {
      // Al empezar, apiladas en la mitad inferior; si no, caen desde arriba.
      const p = inicial ? this.huecoAbajo(i) : { x: (this.rng() * 2 - 1) * RADIO * 0.5, y: -RADIO * 0.6 };
      const b = Bodies.circle(p.x, p.y, BOLA_R, {
        restitution: 0.62, friction: 0.01, frictionAir: 0.012, density: 0.001,
        collisionFilter: { category: BOLA, mask: PARED | BOLA },
      });
      (b as any).numero = n;
      this.bolas.set(n, b);
      Composite.add(this.engine.world, b);
    });
  }

  private huecoAbajo(i: number) {
    // rejilla hexagonal que llena el fondo de la esfera de abajo arriba
    const d = BOLA_R * 2.05;
    let fila = 0, k = i;
    for (;;) {
      const y = RADIO - BOLA_R - 2 - fila * d * 0.87;
      const media = Math.sqrt(Math.max(0, (RADIO - BOLA_R - 2) ** 2 - y * y));
      const cabe = Math.max(1, Math.floor((2 * media) / d));
      if (k < cabe || fila > 30) {
        const x = -media + d / 2 + k * d + (fila % 2 ? d / 2 : 0);
        return { x: Math.min(x, media - BOLA_R), y };
      }
      k -= cabe; fila++;
    }
  }

  get cuantas() { return this.bolas.size; }
  get extrayendo() { return this.ext?.n ?? null; }

  /** Saca la bola `n`: la empuja al tubo, la sube por él y llama a `onSale` al llegar a la boca. */
  extraer(n: number, onSale?: (n: number) => void) {
    const b = this.bolas.get(n);
    if (!b) { onSale?.(n); return; }
    if (this.ext && this.ext.n !== n) this.terminar();
    this.ext = { n, t0: this.t, fase: 'captura', onSale };
  }

  /** Cancela la extracción en curso sin disparar `onSale` (p. ej., si el bombo avanzó por tiempo o salto). */
  cancelarExtraccion() {
    const e = this.ext;
    if (!e) return;
    this.ext = null;
    const b = this.bolas.get(e.n);
    if (b) { Composite.remove(this.engine.world, b); this.bolas.delete(e.n); }
  }

  private terminar() {
    const e = this.ext;
    if (!e) return;
    this.ext = null;
    const b = this.bolas.get(e.n);
    if (b) { Composite.remove(this.engine.world, b); this.bolas.delete(e.n); }
    e.onSale?.(e.n);
  }

  /** Avanza la simulación `ms` milisegundos en pasos fijos (lo que sobra queda para la siguiente vez). */
  avanzar(ms: number) {
    this.acum += ms;
    let n = 0;
    while (this.acum >= PASO - 1e-6 && n < 4) { this.paso(); this.acum -= PASO; n++; }
    if (this.acum > PASO) this.acum = 0; // equipo muy lento: se ralentiza en vez de acumular retraso
  }

  private paso() {
    this.t += PASO;
    const g = this.engine.gravity.scale;
    for (const [n, b] of this.bolas) {
      if (this.ext?.n === n) continue;
      if (this.modo === 'mezcla') {
        // Soplador: chorro central desde la base que lanza las bolas hacia arriba; arriba manda la
        // gravedad y caen por los lados (circulación de las máquinas de aire), con ráfagas al azar.
        const y = b.position.y / RADIO, x = b.position.x / RADIO;
        const columna = Math.exp(-((x / 0.38) ** 2));
        const chorro = Math.max(0, y + 0.35) * columna * (0.4 + 1.2 * this.rng());
        const fy = -b.mass * g * (this.soplo * chorro + 0.35);
        const fx = b.mass * g * ((this.rng() * 2 - 1) * 1.6 - 1.2 * x * Math.max(0, y));
        Body.applyForce(b, b.position, { x: fx, y: fy });
      } else if (this.rng() < 0.002) {
        // en reposo, alguna bola da un saltito de vez en cuando
        Body.applyForce(b, b.position, { x: (this.rng() * 2 - 1) * b.mass * g * 4, y: -b.mass * g * 18 });
      }
      // Tope de velocidad y red de seguridad (si algo se escapa, vuelve dentro).
      const v = b.velocity, s = Math.hypot(v.x, v.y);
      if (s > 13) Body.setVelocity(b, { x: (v.x / s) * 13, y: (v.y / s) * 13 });
      const d = Math.hypot(b.position.x, b.position.y);
      if (d > RADIO - BOLA_R + 4) {
        const k = (RADIO - BOLA_R - 2) / d;
        Body.setPosition(b, { x: b.position.x * k, y: b.position.y * k });
        Body.setVelocity(b, { x: -v.x * 0.3, y: -v.y * 0.3 });
      }
    }
    this.pasoExtraccion();
    Engine.update(this.engine, PASO);
  }

  private pasoExtraccion() {
    const e = this.ext;
    if (!e) return;
    const b = this.bolas.get(e.n)!;
    if (e.fase === 'captura') {
      const boca = TUBO[0];
      const dx = boca.x - b.position.x, dy = boca.y - b.position.y, d = Math.hypot(dx, dy);
      if (d < BOLA_R * 3 || this.t - e.t0 > CAPTURA_MAX) {
        e.fase = 'tubo'; e.tTubo = this.t; e.desde = { ...b.position };
        Body.setStatic(b, true);
        b.collisionFilter = { category: BOLA, mask: 0, group: 0 };
        return;
      }
      // Corriente dirigida hacia la boca (más fuerte cuanto más lejos), sin anular el rebote.
      const k = b.mass * this.engine.gravity.scale * (6 + 6 * Math.min(1, d / RADIO));
      Body.applyForce(b, b.position, { x: (dx / d) * k, y: (dy / d) * k - b.mass * this.engine.gravity.scale });
      return;
    }
    const u = Math.min(1, (this.t - e.tTubo!) / TUBO_MS);
    const p = puntoTubo(easeInOut(u), e.desde!);
    Body.setPosition(b, p);
    Body.setAngle(b, b.angle + 0.25);
    if (u >= 1) this.terminar();
  }

  /** Posición y giro de cada bola, para pintarlas. */
  vista(): BolaVista[] {
    const out: BolaVista[] = [];
    for (const [n, b] of this.bolas) out.push({ n, x: b.position.x, y: b.position.y, a: b.angle, saliendo: this.ext?.n === n });
    return out;
  }

  destruir() {
    Composite.clear(this.engine.world, false);
    Engine.clear(this.engine);
    this.bolas.clear();
    this.ext = null;
  }
}

const easeInOut = (u: number) => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);

/** Punto a lo largo del tubo (u de 0 a 1), empezando en `desde` (donde estaba la bola al entrar). */
export function puntoTubo(u: number, desde: { x: number; y: number } = TUBO[0]) {
  const pts = [desde, ...TUBO];
  const lens: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); lens.push(l); total += l; }
  let s = u * total;
  for (let i = 0; i < lens.length; i++) {
    if (s <= lens[i] || i === lens.length - 1) {
      const f = lens[i] ? Math.min(1, s / lens[i]) : 1;
      return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * f, y: pts[i].y + (pts[i + 1].y - pts[i].y) * f };
    }
    s -= lens[i];
  }
  return { ...pts[pts.length - 1] };
}
