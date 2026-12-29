// Mesa de billar con física (matter.js): las bolas restantes se colocan en el triángulo
// de saque; en cada extracción el taco golpea la bola blanca para romper el triángulo,
// la bola elegida rueda con estela dorada hasta la tronera y, nada más salir, el resto
// vuelve magnéticamente (rewind suave) a formar el triángulo inicial.
//
// Mundo en unidades propias: tapete interior [-MESA_X, MESA_X] × [-MESA_Y, MESA_Y].
import Matter from 'matter-js';

const { Engine, Bodies, Body, Composite } = Matter;

/** Dimensiones interiores amplias del tapete (en unidades del mundo). */
export const MESA_X = 290;
export const MESA_Y = 160;
/** Radio de referencia (compatibilidad). */
export const RADIO = MESA_X;
/** Radio de cada bola de billar: deja amplio espacio abierto alrededor del triángulo. */
export const BOLA_R = 11.5;

/** Las 6 troneras de la mesa (esquinas y bandas medias). */
export const TRONERAS: readonly { x: number; y: number }[] = [
  { x: -MESA_X + 7, y: -MESA_Y + 7 },
  { x: 0, y: -MESA_Y + 2 },
  { x: MESA_X - 7, y: -MESA_Y + 7 },
  { x: -MESA_X + 7, y: MESA_Y - 7 },
  { x: 0, y: MESA_Y - 2 },
  { x: MESA_X - 7, y: MESA_Y - 7 },
];

/** Punto exterior desde el que emerge la bola al salir por cada una de las 6 troneras. */
export const SALIDAS_TRONERA: readonly { x: number; y: number }[] = [
  { x: -MESA_X - 6, y: -MESA_Y - 6 },
  { x: 0, y: -MESA_Y - 12 },
  { x: MESA_X + 6, y: -MESA_Y - 6 },
  { x: -MESA_X - 6, y: MESA_Y + 6 },
  { x: 0, y: MESA_Y + 12 },
  { x: MESA_X + 6, y: MESA_Y + 6 },
];

/** Recorrido de referencia de una salida (compatibilidad con tests). */
export const TUBO: { x: number; y: number }[] = [
  TRONERAS[2],
  SALIDAS_TRONERA[2],
];

/** Posición inicial de la bola blanca en la línea de saque. */
export const BLANCA_INICIO = { x: -200, y: 0 };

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
  /** Progreso 0..1 del retorno magnético (0 si no está rebobinando). */
  rebobinado: number;
  /** Estela reciente de la bola elegida camino de la tronera. */
  estela: readonly { x: number; y: number }[];
  /** Índice (0..5) de la tronera objetivo de la extracción en curso, o null. */
  troneraActiva: number | null;
}

const PARED = 0x0002, BOLA = 0x0004;
const SAQUE_MS = 165; // viaje de la bola blanca hasta romper el triángulo
const CAPTURA_MAX = 660; // ms rodando claramente por el tapete hacia la tronera
const TRONERA_MS = 320; // ms entrando y emergiendo por la tronera
const REWIND_MS = 680; // ms del retorno magnético suave al triángulo inicial

interface Extraccion {
  n: number;
  t0: number;
  fase: 'saque' | 'captura' | 'tronera';
  desde?: { x: number; y: number };
  tTronera?: number;
  troneraIdx: number;
  tronera: { x: number; y: number };
  salida: { x: number; y: number };
  onSale?: (n: number, salida: { x: number; y: number }) => void;
}

interface Rebobinado {
  t0: number;
  dur: number;
  desde: Map<number, { x: number; y: number; a: number }>;
  destinos: Map<number, { x: number; y: number }>;
  blancaDesde: { x: number; y: number };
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
  private rew: Rebobinado | null = null;
  private estela: { x: number; y: number }[] = [];
  private ultimaTronera = -1;
  private rng: () => number;

  constructor(numeros: Iterable<number>, o: { rng?: () => number } = {}) {
    this.rng = o.rng ?? Math.random;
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
      restitution: 0.94, friction: 0.005, frictionAir: 0.016, density: 0.0014,
      collisionFilter: { category: BOLA, mask: PARED | BOLA },
    });
    Composite.add(this.engine.world, this.blanca);
    this.sincronizar(numeros, true);
  }

  get modo(): Modo { return this._modo; }
  set modo(m: Modo) {
    if (m === this._modo) return;
    this._modo = m;
    if (m === 'mezcla' && !this.ext && !this.rew) this.formarTriangulo();
  }

  /** Deja sobre la mesa exactamente estas bolas y las ordena en el triángulo si no hay animación activa. */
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
        restitution: 0.92, friction: 0.006, frictionAir: 0.015, density: 0.001,
        collisionFilter: { category: BOLA, mask: PARED | BOLA },
      });
      (b as any).numero = n;
      this.bolas.set(n, b);
      Composite.add(this.engine.world, b);
      cambio = true;
    }
    if ((inicial || cambio) && !this.ext && !this.rew) this.formarTriangulo();
  }

  /** Calcula el destino exacto en triángulo de cada bola restante sobre la mesa. */
  private posicionesTriangulo(): Map<number, { x: number; y: number }> {
    const nums = [...this.bolas.keys()];
    const total = nums.length;
    const dx = BOLA_R * 1.82;
    const dy = BOLA_R * 2.08;
    let filas = 0, cap = 0;
    while (cap < total) { filas++; cap += filas; }
    // Centrado en la mitad derecha dejando margen amplio hacia la tronera superior derecha.
    const xBase = Math.max(-10, 88 - ((filas - 1) * dx) / 2);

    const out = new Map<number, { x: number; y: number }>();
    let idx = 0;
    for (let f = 0; f < filas && idx < total; f++) {
      const enFila = Math.min(f + 1, total - idx);
      const x = Math.min(MESA_X - BOLA_R - 22, xBase + f * dx);
      for (let k = 0; k < enFila; k++) {
        const y = Math.max(-MESA_Y + BOLA_R + 14, Math.min(MESA_Y - BOLA_R - 14, (k - (enFila - 1) / 2) * dy));
        out.set(nums[idx++], { x, y });
      }
    }
    return out;
  }

  /** Coloca al instante todas las bolas restantes formando el triángulo y la blanca en la línea. */
  formarTriangulo() {
    this.rew = null;
    this.estela = [];
    const destinos = this.posicionesTriangulo();
    for (const [n, b] of this.bolas) {
      const p = destinos.get(n)!;
      Body.setStatic(b, false);
      b.collisionFilter = { category: BOLA, mask: PARED | BOLA, group: 0 };
      Body.setPosition(b, p);
      Body.setAngle(b, 0);
      Body.setVelocity(b, { x: 0, y: 0 });
      Body.setAngularVelocity(b, 0);
    }
    Body.setStatic(this.blanca, false);
    this.blanca.collisionFilter = { category: BOLA, mask: PARED | BOLA, group: 0 };
    Body.setPosition(this.blanca, { ...BLANCA_INICIO });
    Body.setVelocity(this.blanca, { x: 0, y: 0 });
    Body.setAngularVelocity(this.blanca, 0);
  }

  /** Inicia el retorno magnético (rewind) desde las posiciones dispersas hacia el nuevo triángulo. */
  private iniciarRebobinado() {
    const desde = new Map<number, { x: number; y: number; a: number }>();
    for (const [n, b] of this.bolas) {
      desde.set(n, { x: b.position.x, y: b.position.y, a: b.angle });
      Body.setStatic(b, true);
      b.collisionFilter = { category: BOLA, mask: 0, group: 0 };
    }
    const blancaDesde = { x: this.blanca.position.x, y: this.blanca.position.y };
    Body.setStatic(this.blanca, true);
    this.blanca.collisionFilter = { category: BOLA, mask: 0, group: 0 };
    this.rew = {
      t0: this.t,
      dur: REWIND_MS,
      desde,
      destinos: this.posicionesTriangulo(),
      blancaDesde,
    };
  }

  get cuantas() { return this.bolas.size; }
  get extrayendo() { return this.ext?.n ?? null; }
  get rebobinando() { return !!this.rew; }

  /** Rompe el triángulo con la bola blanca y dirige la bola `n` a una tronera distinta en cada turno. */
  extraer(n: number, onSale?: (n: number, salida: { x: number; y: number }) => void) {
    const b = this.bolas.get(n);
    const opciones = TRONERAS.map((_, i) => i).filter((i) => i !== this.ultimaTronera);
    const ti = opciones[Math.floor(this.rng() * opciones.length) % opciones.length];
    this.ultimaTronera = ti;
    if (!b) { onSale?.(n, SALIDAS_TRONERA[ti]); return; }
    if (this.ext && this.ext.n !== n) this.terminar();
    this.formarTriangulo();
    const ang = (this.rng() - 0.5) * 0.07;
    const vel = 27;
    Body.setVelocity(this.blanca, { x: Math.cos(ang) * vel, y: Math.sin(ang) * vel });
    this.ext = {
      n,
      t0: this.t,
      fase: 'saque',
      troneraIdx: ti,
      tronera: TRONERAS[ti],
      salida: SALIDAS_TRONERA[ti],
      onSale,
    };
  }

  /** Cancela la extracción en curso sin disparar `onSale` y devuelve el triángulo al instante. */
  cancelarExtraccion() {
    const e = this.ext;
    if (!e) return;
    this.ext = null;
    this.estela = [];
    const b = this.bolas.get(e.n);
    if (b) { Composite.remove(this.engine.world, b); this.bolas.delete(e.n); }
    this.formarTriangulo();
  }

  private terminar() {
    const e = this.ext;
    if (!e) return;
    this.ext = null;
    this.estela = [];
    const b = this.bolas.get(e.n);
    if (b) { Composite.remove(this.engine.world, b); this.bolas.delete(e.n); }
    this.iniciarRebobinado();
    e.onSale?.(e.n, e.salida);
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

    if (this.rew) {
      const u = Math.min(1, (this.t - this.rew.t0) / this.rew.dur);
      const k = easeInOutCubic(u);
      for (const [n, b] of this.bolas) {
        const a = this.rew.desde.get(n);
        const z = this.rew.destinos.get(n);
        if (!a || !z) continue;
        Body.setPosition(b, { x: a.x + (z.x - a.x) * k, y: a.y + (z.y - a.y) * k });
        Body.setAngle(b, a.a * (1 - k));
      }
      Body.setPosition(this.blanca, {
        x: this.rew.blancaDesde.x + (BLANCA_INICIO.x - this.rew.blancaDesde.x) * k,
        y: this.rew.blancaDesde.y + (BLANCA_INICIO.y - this.rew.blancaDesde.y) * k,
      });
      if (u >= 1) this.formarTriangulo();
      return;
    }

    this.pasoExtraccion();
    Engine.update(this.engine, PASO);

    // Mantener todas las bolas dentro del tapete con rebote limpio.
    const limX = MESA_X - BOLA_R - 1;
    const limY = MESA_Y - BOLA_R - 1;
    const acotar = (b: Matter.Body, maxV = 28) => {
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
      acotar(b, 22);
    }
    acotar(this.blanca, 30);
  }

  private pasoExtraccion() {
    const e = this.ext;
    if (!e) return;
    const b = this.bolas.get(e.n);
    if (!b) { this.terminar(); return; }
    const dt = this.t - e.t0;

    if (e.fase === 'saque') {
      if (dt >= SAQUE_MS || this.blanca.position.x >= -26) {
        e.fase = 'captura';
        this.tImpacto = this.t;
        for (const [num, bola] of this.bolas) {
          const rx = bola.position.x - (-22);
          const ry = bola.position.y;
          if (num === e.n) {
            // La bola elegida sale limpia hacia el pasillo abierto camino de la tronera.
            const tx = e.tronera.x - bola.position.x;
            const ty = e.tronera.y - bola.position.y;
            const td = Math.max(1, Math.hypot(tx, ty));
            Body.setVelocity(bola, { x: (tx / td) * 10, y: (ty / td) * 10 });
          } else {
            // El resto se dispersa abriendo pasillo hacia el lado contrario de la tronera elegida.
            const impulso = 7 + this.rng() * 10;
            const desvioY = e.tronera.y < 0 ? 28 : -28;
            const a = Math.atan2(ry + desvioY + (this.rng() - 0.5) * 60, rx + 20);
            Body.setVelocity(bola, { x: Math.cos(a) * impulso, y: Math.sin(a) * impulso });
          }
        }
      }
      return;
    }

    // Registrar estela de la bola elegida para seguirla a simple vista
    this.estela.push({ x: b.position.x, y: b.position.y });
    if (this.estela.length > 14) this.estela.shift();

    if (e.fase === 'captura') {
      const dx = e.tronera.x - b.position.x;
      const dy = e.tronera.y - b.position.y;
      const d = Math.hypot(dx, dy);
      if (d < BOLA_R * 2.5 || dt > SAQUE_MS + CAPTURA_MAX) {
        e.fase = 'tronera';
        e.tTronera = this.t;
        e.desde = { ...b.position };
        Body.setStatic(b, true);
        b.collisionFilter = { category: BOLA, mask: 0, group: 0 };
        return;
      }
      const k = 0.00068 * (1 + Math.min(1.6, d / MESA_X));
      Body.applyForce(b, b.position, { x: (dx / d) * k, y: (dy / d) * k });
      return;
    }

    const u = Math.min(1, (this.t - e.tTronera!) / TRONERA_MS);
    const p = puntoRuta(easeInOut(u), [e.desde!, e.tronera, e.salida]);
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

  /** Estado de la bola blanca, taco, destello, estela y retorno magnético. */
  estadoTaco(): TacoVista {
    const dt = this.ext ? this.t - this.ext.t0 : 0;
    const apuntando = !this.ext && !this.rew && this._modo === 'mezcla';
    const golpeando = !!this.ext && dt < 220;
    const retroceso = apuntando
      ? 16 + Math.sin(this.t * 0.008) * 11
      : golpeando
        ? Math.max(0, 20 * (1 - dt / 110))
        : 22;
    const impacto = Math.max(0, 1 - (this.t - this.tImpacto) / 280);
    const rebobinado = this.rew ? Math.min(1, (this.t - this.rew.t0) / this.rew.dur) : 0;
    return {
      blanca: { x: this.blanca.position.x, y: this.blanca.position.y, visible: true },
      retroceso,
      tacoVisible: !this.rew && (!this.ext || dt < 260),
      impacto,
      rebobinado,
      estela: this.estela,
      troneraActiva: this.ext?.troneraIdx ?? null,
    };
  }

  destruir() {
    Composite.clear(this.engine.world, false);
    Engine.clear(this.engine);
    this.bolas.clear();
    this.ext = null;
    this.rew = null;
    this.estela = [];
  }
}

const easeInOut = (u: number) => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);
const easeInOutCubic = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);

/** Interpola a lo largo de una polilínea de puntos (u de 0 a 1). */
function puntoRuta(u: number, pts: readonly { x: number; y: number }[]) {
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

/** Punto a lo largo de la salida de referencia (u de 0 a 1). */
export function puntoTubo(u: number, desde: { x: number; y: number } = TUBO[0]) {
  return puntoRuta(u, [desde, ...TUBO]);
}
