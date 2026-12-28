// Mesa de billar con física (matter.js): las bolas restantes se colocan en el triángulo
// de saque y, en cada extracción, el taco golpea la bola blanca para romper el triángulo;
// la bola ya decidida por `g.order` se dirige a la tronera de salida y emerge al escenario.
//
// Mundo en unidades propias: mesa interior [-MESA_X, MESA_X] × [-MESA_Y, MESA_Y].
import Matter from 'matter-js';

const { Engine, Bodies, Body, Composite } = Matter;

/** Dimensiones interiores del tapete (en unidades del mundo). */
export const MESA_X = 236;
export const MESA_Y = 128;
/** Radio aproximado de referencia (compatibilidad con métricas/tests). */
export const RADIO = MESA_X;
/** Radio de cada bola de billar: 50 bolas caben en un triángulo clásico en la mitad derecha. */
export const BOLA_R = 11;

/** Las 6 troneras de la mesa (esquinas y bandas medias). */
export const TRONERAS: readonly { x: number; y: number }[] = [
  { x: -MESA_X + 6, y: -MESA_Y + 6 },
  { x: 0, y: -MESA_Y + 2 },
  { x: MESA_X - 6, y: -MESA_Y + 6 },
  { x: -MESA_X + 6, y: MESA_Y - 6 },
  { x: 0, y: MESA_Y - 2 },
  { x: MESA_X - 6, y: MESA_Y - 6 },
];

/** Recorrido de salida desde la tronera superior derecha hacia fuera de la mesa. */
export const TUBO: { x: number; y: number }[] = [
  { x: MESA_X - 10, y: -MESA_Y + 10 },
  { x: MESA_X + 4, y: -MESA_Y - 4 },
];

/** Posición inicial de la bola blanca en la línea de saque. */
export const BLANCA_INICIO = { x: -158, y: 0 };

/** Paso fijo de la simulación (ms). */
export const PASO = 1000 / 60;

export type Modo = 'reposo' | 'mezcla';
export interface BolaVista { n: number; x: number; y: number; a: number; saliendo: boolean }
export interface TacoVista {
  blanca: { x: number; y: number; visible: boolean };
  /** Distancia del taco detrás de la bola blanca (0 = impacto; >0 = apuntando/retrocediendo). */
  retroceso: number;
  /** Visible durante el apuntado y el instante del saque; se retira tras romper. */
  tacoVisible: boolean;
  /** 0..1 intensidad del destello de impacto al romper el triángulo. */
  impacto: number;
}

const PARED = 0x0002, BOLA = 0x0004;
const SAQUE_MS = 160; // tiempo de la bola blanca viajando hasta romper el triángulo
const CAPTURA_MAX = 640; // ms rodando tras el choque antes de asegurar la tronera
const TRONERA_MS = 320; // ms cayendo y emergiendo de la tronera

interface Extraccion {
  n: number;
  t0: number;
  fase: 'saque' | 'captura' | 'tronera';
  desde?: { x: number; y: number };
  tTronera?: number;
  tronera: { x: number; y: number };
  onSale?: (n: number) => void;
}

export class BomboFisico {
  readonly engine = Engine.create({ gravity: { x: 0, y: 0, scale: 0 }, positionIterations: 8, velocityIterations: 6 });
  private _modo: Modo = 'reposo';
  private bolas = new Map<number, Matter.Body>();
  private blanca: Matter.Body;
  private t = 0;
  private acum = 0;
  private tImpacto = -Infinity;
  private ext: Extraccion | null = null;
  private rng: () => number;

  constructor(numeros: Iterable<number>, o: { rng?: () => number } = {}) {
    this.rng = o.rng ?? Math.random;
    // 4 bandas elásticas alrededor del tapete rectangular.
    const g = 50;
    const opts = {
      isStatic: true, restitution: 0.9, friction: 0.01,
      collisionFilter: { category: PARED, mask: BOLA },
    };
    Composite.add(this.engine.world, [
      Bodies.rectangle(0, -MESA_Y - g / 2, MESA_X * 2 + g * 2, g, opts),
      Bodies.rectangle(0, MESA_Y + g / 2, MESA_X * 2 + g * 2, g, opts),
      Bodies.rectangle(-MESA_X - g / 2, 0, g, MESA_Y * 2 + g * 2, opts),
      Bodies.rectangle(MESA_X + g / 2, 0, g, MESA_Y * 2 + g * 2, opts),
    ]);
    this.blanca = Bodies.circle(BLANCA_INICIO.x, BLANCA_INICIO.y, BOLA_R, {
      restitution: 0.94, friction: 0.005, frictionAir: 0.018, density: 0.0014,
      collisionFilter: { category: BOLA, mask: PARED | BOLA },
    });
    Composite.add(this.engine.world, this.blanca);
    this.sincronizar(numeros, true);
  }

  get modo(): Modo { return this._modo; }
  set modo(m: Modo) {
    if (m === this._modo) return;
    this._modo = m;
    // Al entrar en cuenta atrás (`mezcla`), recoloca el triángulo listo para el saque.
    if (m === 'mezcla' && !this.ext) this.formarTriangulo();
  }

  /** Deja sobre la mesa exactamente estas bolas y las ordena en el triángulo si están quietas. */
  sincronizar(numeros: Iterable<number>, inicial = false) {
    const quedan = new Set(numeros);
    let cambio = false;
    for (const [n, b] of this.bolas) {
      if (!quedan.has(n) && this.ext?.n !== n) {
        Composite.remove(this.engine.world, b);
        this.bolas.delete(n);
        cambio = true;
      }
    }
    const nuevas = [...quedan].filter((n) => !this.bolas.has(n));
    for (const n of nuevas) {
      const b = Bodies.circle(0, 0, BOLA_R, {
        restitution: 0.92, friction: 0.006, frictionAir: 0.016, density: 0.001,
        collisionFilter: { category: BOLA, mask: PARED | BOLA },
      });
      (b as any).numero = n;
      this.bolas.set(n, b);
      Composite.add(this.engine.world, b);
      cambio = true;
    }
    if ((inicial || cambio) && !this.ext) this.formarTriangulo();
  }

  /** Coloca todas las bolas restantes formando el triángulo de saque y la blanca en la línea. */
  formarTriangulo() {
    const lista = [...this.bolas.values()];
    const total = lista.length;
    const dx = BOLA_R * 1.82;
    const dy = BOLA_R * 2.08;
    // Número de filas necesarias para alojar `total` bolas en pirámide (1, 2, 3, …).
    let filas = 0, cap = 0;
    while (cap < total) { filas++; cap += filas; }
    // Centrar el triángulo en la mitad derecha de la mesa.
    const xBase = Math.max(-20, 96 - ((filas - 1) * dx) / 2);

    let idx = 0;
    for (let f = 0; f < filas && idx < total; f++) {
      const enFila = Math.min(f + 1, total - idx);
      const x = Math.min(MESA_X - BOLA_R - 4, xBase + f * dx);
      for (let k = 0; k < enFila; k++) {
        const y = (k - (enFila - 1) / 2) * dy;
        const b = lista[idx++];
        Body.setStatic(b, false);
        b.collisionFilter = { category: BOLA, mask: PARED | BOLA, group: 0 };
        Body.setPosition(b, { x, y: Math.max(-MESA_Y + BOLA_R + 4, Math.min(MESA_Y - BOLA_R - 4, y)) });
        Body.setVelocity(b, { x: 0, y: 0 });
        Body.setAngularVelocity(b, 0);
      }
    }
    Body.setPosition(this.blanca, { ...BLANCA_INICIO });
    Body.setVelocity(this.blanca, { x: 0, y: 0 });
    Body.setAngularVelocity(this.blanca, 0);
  }

  get cuantas() { return this.bolas.size; }
  get extrayendo() { return this.ext?.n ?? null; }

  /** Rompe el triángulo con la bola blanca y dirige la bola `n` a la tronera de salida. */
  extraer(n: number, onSale?: (n: number) => void) {
    const b = this.bolas.get(n);
    if (!b) { onSale?.(n); return; }
    if (this.ext && this.ext.n !== n) this.terminar();
    // Asegura el triángulo formado y dispara el saque de la bola blanca.
    this.formarTriangulo();
    const ang = (this.rng() - 0.5) * 0.08;
    const vel = 24;
    Body.setVelocity(this.blanca, { x: Math.cos(ang) * vel, y: Math.sin(ang) * vel });
    this.ext = { n, t0: this.t, fase: 'saque', tronera: TUBO[0], onSale };
  }

  /** Cancela la extracción en curso sin disparar `onSale` (p. ej., al saltar con →). */
  cancelarExtraccion() {
    const e = this.ext;
    if (!e) return;
    this.ext = null;
    const b = this.bolas.get(e.n);
    if (b) { Composite.remove(this.engine.world, b); this.bolas.delete(e.n); }
    this.formarTriangulo();
  }

  private terminar() {
    const e = this.ext;
    if (!e) return;
    this.ext = null;
    const b = this.bolas.get(e.n);
    if (b) { Composite.remove(this.engine.world, b); this.bolas.delete(e.n); }
    e.onSale?.(e.n);
  }

  /** Avanza la simulación `ms` milisegundos en pasos fijos. */
  avanzar(ms: number) {
    this.acum += ms;
    let n = 0;
    while (this.acum >= PASO - 1e-6 && n < 4) { this.paso(); this.acum -= PASO; n++; }
    if (this.acum > PASO) this.acum = 0;
  }

  private paso() {
    this.t += PASO;
    this.pasoExtraccion();
    Engine.update(this.engine, PASO);

    // Mantener todas las bolas dentro del tapete con rebote limpio.
    const limX = MESA_X - BOLA_R - 1;
    const limY = MESA_Y - BOLA_R - 1;
    const acotar = (b: Matter.Body, maxV = 26) => {
      const v = b.velocity, s = Math.hypot(v.x, v.y);
      if (s > maxV) Body.setVelocity(b, { x: (v.x / s) * maxV, y: (v.y / s) * maxV });
      let x = b.position.x, y = b.position.y, vx = b.velocity.x, vy = b.velocity.y;
      if (x < -limX) { x = -limX; vx = Math.abs(vx) * 0.85; }
      else if (x > limX) { x = limX; vx = -Math.abs(vx) * 0.85; }
      if (y < -limY) { y = -limY; vy = Math.abs(vy) * 0.85; }
      else if (y > limY) { y = limY; vy = -Math.abs(vy) * 0.85; }
      if (x !== b.position.x || y !== b.position.y) {
        Body.setPosition(b, { x, y });
        Body.setVelocity(b, { x: vx, y: vy });
      }
    };
    for (const [n, b] of this.bolas) {
      if (this.ext?.n === n && this.ext.fase === 'tronera') continue;
      acotar(b, 20);
    }
    acotar(this.blanca, 28);
  }

  private pasoExtraccion() {
    const e = this.ext;
    if (!e) return;
    const b = this.bolas.get(e.n);
    if (!b) { this.terminar(); return; }
    const dt = this.t - e.t0;

    if (e.fase === 'saque') {
      // Al llegar la bola blanca al triángulo, se dispersan las bolas con energía de saque real.
      if (dt >= SAQUE_MS || this.blanca.position.x >= -26) {
        e.fase = 'captura';
        this.tImpacto = this.t;
        for (const [num, bola] of this.bolas) {
          const rx = bola.position.x - (-20);
          const ry = bola.position.y;
          const dist = Math.max(12, Math.hypot(rx, ry));
          const impulso = num === e.n ? 12 : 7 + this.rng() * 10;
          const a = Math.atan2(ry + (this.rng() - 0.5) * 44, rx + 26);
          Body.setVelocity(bola, { x: Math.cos(a) * impulso, y: Math.sin(a) * impulso });
        }
      }
      return;
    }

    if (e.fase === 'captura') {
      const dx = e.tronera.x - b.position.x;
      const dy = e.tronera.y - b.position.y;
      const d = Math.hypot(dx, dy);
      if (d < BOLA_R * 2.4 || dt > SAQUE_MS + CAPTURA_MAX) {
        e.fase = 'tronera';
        e.tTronera = this.t;
        e.desde = { ...b.position };
        Body.setStatic(b, true);
        b.collisionFilter = { category: BOLA, mask: 0, group: 0 };
        return;
      }
      // Impulso dirigido suave hacia la tronera elegida para que parezca un tiro limpio.
      const k = 0.00055 * (1 + Math.min(1.5, d / MESA_X));
      Body.applyForce(b, b.position, { x: (dx / d) * k, y: (dy / d) * k });
      return;
    }

    const u = Math.min(1, (this.t - e.tTronera!) / TRONERA_MS);
    const p = puntoTubo(easeInOut(u), e.desde!);
    Body.setPosition(b, p);
    Body.setAngle(b, b.angle + 0.3);
    if (u >= 1) this.terminar();
  }

  /** Posición y giro de cada bola numerada sobre el tapete. */
  vista(): BolaVista[] {
    const out: BolaVista[] = [];
    for (const [n, b] of this.bolas) {
      out.push({ n, x: b.position.x, y: b.position.y, a: b.angle, saliendo: this.ext?.n === n });
    }
    return out;
  }

  /** Estado de la bola blanca y del taco de billar para dibujarlos. */
  estadoTaco(): TacoVista {
    const dt = this.ext ? this.t - this.ext.t0 : 0;
    const apuntando = !this.ext && this._modo === 'mezcla';
    const golpeando = !!this.ext && dt < 220;
    const retroceso = apuntando
      ? 14 + Math.sin(this.t * 0.008) * 10
      : golpeando
        ? Math.max(0, 18 * (1 - dt / 110))
        : 20;
    const impacto = Math.max(0, 1 - (this.t - this.tImpacto) / 260);
    return {
      blanca: { x: this.blanca.position.x, y: this.blanca.position.y, visible: true },
      retroceso,
      tacoVisible: !this.ext || dt < 260,
      impacto,
    };
  }

  destruir() {
    Composite.clear(this.engine.world, false);
    Engine.clear(this.engine);
    this.bolas.clear();
    this.ext = null;
  }
}

const easeInOut = (u: number) => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);

/** Punto a lo largo de la salida desde `desde` hacia la tronera objetivo (u de 0 a 1). */
export function puntoTubo(u: number, desde: { x: number; y: number } = TUBO[0]) {
  const pts = [desde, ...TUBO];
  const lens: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    lens.push(l);
    total += l;
  }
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
