// Comportamiento del presentador: qué hace el cuerpo en cada momento, separado de su dibujo
// (el componente solo pinta la `Postura` que sale de aquí). Ver docs/IDEAS_FRONTEND.md §3.4.
//
// Capas, de abajo arriba (como los comportamientos de Adobe Character Animator o las capas
// procedurales de reposo de los juegos):
//   1. Base: postura de presentador (brazos sueltos, peso repartido).
//   2. Reposo: respiración, cambio de peso, balanceo, mirada que se mueve sola, parpadeo y,
//      cada pocos segundos, un tic (pajarita, aplauso, mirar el reloj…).
//   3. Desplazamiento: anda a saltitos por el escenario (sin ciclo de andar, como en la animación
//      de recortables, que mueve piezas entre poses en lugar de dibujar pasos).
//   4. Habla: gestos con las dos manos sincronizados con las palabras, con reglas al estilo de
//      BEAT (Cassell et al., SIGGRAPH 2001): señala la bola al decir el número y a la persona al
//      nombrarla; «beats» (golpes de mano), cejas y cabeceo en las palabras con énfasis. Cada
//      gesto tiene preparación, golpe, mantenimiento y retirada (fases de Kendon y McNeill).
//   5. Acciones: actuaciones de evento (celebrar, sorpresa, falsa alarma…), que mandan sobre todo.
// Reglas de la animación de recortes: parpadea antes de hablar; los ojos se adelantan a la cabeza
// y la cabeza al cuerpo. El componente muestrea a 12 fotogramas por segundo (movimiento a saltos).

import { visemas, type Gesto, type Visema } from './presentador';

export type Emocion = 'neutra' | 'alegre' | 'sorpresa' | 'tensa' | 'pena' | 'risa';
export type Mano = 'abierta' | 'senala' | 'puno' | 'palma' | 'pulgar';

/**
 * Canales numéricos de la postura. Distancias en anchos del presentador (y hacia abajo); ángulos en
 * grados. Brazos (`iz`, izquierda del espectador; `br`, derecha, la que señala): `hombro` 0 = colgando, 90 = en horizontal hacia fuera, 180 = hacia arriba;
 * `codo` 0 = recto, positivo = doblado hacia el cuerpo.
 */
export const CANALES = [
  'x', 'y', 'giro', 'inclina', 'aplasta', 'paso', 'respira',
  'cabInclina', 'cabGiro', 'cabNod', 'mirX', 'mirY', 'parpado', 'cejaI', 'cejaD',
  'izHombro', 'izCodo', 'brHombro', 'brCodo',
] as const;
export type Canal = (typeof CANALES)[number];
export type Num = Record<Canal, number>;

export interface Postura extends Num {
  emocion: Emocion;
  /** Mano derecha (la que señala) e izquierda. */
  mano: Mano;
  manoIzq: Mano;
  boca: Visema;
  hablando: boolean;
}

/** Punto de interés respecto al sitio del presentador (centro del cuerpo a la altura de los hombros), en anchos. */
export interface Punto { dx: number; dy: number }

export const BASE: Num = {
  x: 0, y: 0, giro: 0, inclina: 0, aplasta: 0, paso: 0, respira: 0.5,
  cabInclina: 0, cabGiro: 0, cabNod: 0, mirX: 0, mirY: 0, parpado: 0, cejaI: 0, cejaD: 0,
  izHombro: 10, izCodo: 22, brHombro: 10, brCodo: 22,
};

export const LIMITES: Record<Canal, [number, number]> = {
  x: [-3, 6], y: [-0.4, 1.6], giro: [-1, 1], inclina: [-25, 25], aplasta: [-0.25, 0.25], paso: [-1, 1], respira: [0, 1],
  cabInclina: [-30, 30], cabGiro: [-1, 1], cabNod: [-12, 12], mirX: [-1, 1], mirY: [-1, 1], parpado: [0, 1],
  cejaI: [-1, 1], cejaD: [-1, 1], izHombro: [-35, 185], izCodo: [-10, 165], brHombro: [-30, 185], brCodo: [-10, 165],
};

/** Al hablar, las manos suben un poco por delante del cuerpo (postura de presentador). */
const HABLA_IZ = { izHombro: 20, izCodo: 48 };
/** Canales que las acciones suman en lugar de sustituir (desplazamientos sobre la posición del escenario). */
const ADITIVOS = new Set<Canal>(['x', 'y', 'cabNod']);
/** Hombro del brazo libre respecto al centro del cuerpo. */
const HOMBRO_X = 0.22;
/** Altura de los ojos respecto a los hombros. */
const OJOS_Y = -0.37;

// ---------- utilidades ----------

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Rampa 0→1 entre a y b. */
const rampa = (v: number, a: number, b: number) => (b <= a ? (v >= b ? 1 : 0) : clamp((v - a) / (b - a), 0, 1));
/** Aceleración y frenada (ease in-out). */
export const suave = (u: number) => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);
/** Campana 0→1→0 de duración `d`. */
const campana = (t: number, d: number) => (t < 0 || t > d ? 0 : Math.sin((Math.PI * t) / d));
const deg = (r: number) => (r * 180) / Math.PI;

/** Ruido suave en −1..1 (ruido de valor 1D con semilla): balanceos que no se repiten. */
export function ruido(x: number, semilla = 0): number {
  const h = (n: number) => {
    let v = Math.imul((n | 0) ^ Math.imul(semilla + 1, 0x9e3779b1), 0x85ebca6b);
    v ^= v >>> 13; v = Math.imul(v, 0xc2b2ae35); v ^= v >>> 16;
    return ((v >>> 0) / 4294967295) * 2 - 1;
  };
  const i = Math.floor(x), f = x - i;
  return lerp(h(i), h(i + 1), f * f * (3 - 2 * f));
}

type Clave = [number, Partial<Num>];
/** Interpola fotogramas clave canal a canal (cada clave puede fijar solo algunos canales). */
function claves(ks: Clave[]): (ms: number) => Partial<Num> {
  const porCanal = new Map<Canal, [number, number][]>();
  for (const [t, v] of ks) {
    for (const c of Object.keys(v) as Canal[]) {
      if (!porCanal.has(c)) porCanal.set(c, []);
      porCanal.get(c)!.push([t, v[c]!]);
    }
  }
  return (ms) => {
    const o: Partial<Num> = {};
    for (const [c, arr] of porCanal) o[c] = muestrear(arr, ms);
    return o;
  };
}
function muestrear(arr: [number, number][], ms: number): number {
  if (ms <= arr[0][0]) return arr[0][1];
  for (let i = 1; i < arr.length; i++) {
    if (ms < arr[i][0]) {
      const [t0, v0] = arr[i - 1], [t1, v1] = arr[i];
      return lerp(v0, v1, suave((ms - t0) / (t1 - t0)));
    }
  }
  return arr[arr.length - 1][1];
}

// ---------- acciones ----------

export interface Clip {
  /** Duración en ms (Infinity: hasta que se pare). */
  dur: number;
  entra?: number;
  sale?: number;
  muestra: (ms: number) => Partial<Num>;
  mano?: Mano | ((ms: number) => Mano | undefined);
  manoIzq?: Mano;
  emocion?: Emocion | ((ms: number) => Emocion | undefined);
}

const osc = (ms: number, periodo: number, fase = 0) => Math.sin((2 * Math.PI * ms) / periodo + fase);

/** Saltito: preparación agachándose, salto estirado y caída aplastada (anticipación y squash & stretch). */
function salto(ms: number, t0: number, alto: number): Partial<Num> {
  const t = ms - t0;
  if (t < 0 || t > 520) return {};
  if (t < 130) return { aplasta: 0.16 * campana(t, 260), y: 0.02 * campana(t, 260) };
  if (t < 430) return { y: -alto * campana(t - 130, 300), aplasta: -0.12 * campana(t - 130, 300) };
  return { aplasta: 0.14 * campana(t - 430, 180) };
}
const suma = (...ps: Partial<Num>[]) => {
  const o: Partial<Num> = {};
  for (const p of ps) for (const k of Object.keys(p) as Canal[]) o[k] = (o[k] ?? 0) + p[k]!;
  return o;
};

const brazosArriba = claves([[0, { izHombro: 40, izCodo: 90, brHombro: 40, brCodo: 80 }], [140, { izHombro: 168, izCodo: 12, brHombro: 168, brCodo: 12 }]]);

export const ACCIONES = {
  saludar: {
    dur: 1500, mano: 'abierta', emocion: 'alegre',
    muestra: (ms) => ({ brHombro: 150, brCodo: 28 + 24 * osc(ms, 380), cabInclina: 7, cejaI: 0.5, cejaD: 0.5 }),
  },
  celebrar: {
    dur: 1900, entra: 90, mano: 'puno', manoIzq: 'puno', emocion: 'risa',
    muestra: (ms) => suma(
      brazosArriba(ms),
      { izHombro: 6 * osc(ms, 260), brHombro: 6 * osc(ms, 260, 1.5), cabInclina: 8 * osc(ms, 520), cejaI: 1, cejaD: 1 },
      salto(ms, 0, 0.16), salto(ms, 650, 0.1),
    ),
  },
  bingo: {
    dur: 3400, entra: 90, mano: 'puno', manoIzq: 'puno', emocion: 'risa',
    muestra: (ms) => suma(
      brazosArriba(ms),
      { izHombro: 8 * osc(ms, 240), brHombro: 8 * osc(ms, 240, 1.5), cejaI: 1, cejaD: 1 },
      // vuelta sobre sí mismo (perfil, espalda, perfil): la cabeza va por delante
      ms > 1500 && ms < 2500 ? { giro: Math.sin(((ms - 1500) / 1000) * 2 * Math.PI), cabGiro: Math.sin(((ms - 1420) / 1000) * 2 * Math.PI) } : {},
      salto(ms, 0, 0.2), salto(ms, 600, 0.14), salto(ms, 2600, 0.18),
    ),
  },
  linea: {
    dur: 1500, mano: 'puno', emocion: 'alegre',
    muestra: (ms) => suma(
      { brHombro: 70 + 30 * Math.max(0, osc(ms, 360)), brCodo: 125, izHombro: 16, izCodo: 70, cejaI: 0.7, cejaD: 0.7, cabNod: 4 * Math.max(0, osc(ms, 360)) },
      salto(ms, 0, 0.1),
    ),
  },
  sorpresa: {
    dur: 1200, entra: 60, mano: 'abierta', manoIzq: 'abierta', emocion: 'sorpresa',
    muestra: claves([
      [0, { x: 0, y: 0, aplasta: 0.1, inclina: 0, brHombro: 20, izHombro: 20 }],
      [120, { x: -0.07, y: -0.1, aplasta: -0.16, inclina: -9, brHombro: 125, brCodo: 55, izHombro: 150, izCodo: 95, cejaI: 1, cejaD: 1 }], // la izquierda, junto a la cara (no se sale de escena)
      [330, { y: 0, aplasta: 0.08 }],
      [450, { aplasta: 0 }],
      [900, { x: -0.07, inclina: -5, brHombro: 110, izHombro: 140 }],
      [1200, { x: 0, inclina: 0 }],
    ]),
  },
  falsa: {
    dur: 2300, mano: 'senala', emocion: (ms) => (ms < 1700 ? 'pena' : 'alegre'),
    muestra: (ms) => ({
      cabGiro: ms < 1100 ? 0.45 * osc(ms, 360) : 0,
      brHombro: 72, brCodo: 112 + 16 * osc(ms, 300),
      izHombro: 42, izCodo: 118, // mano en la cadera
      cejaI: -0.6, cejaD: -0.6, y: 0.025, inclina: 3,
    }),
  },
  tension: {
    dur: 2800, mano: 'puno', manoIzq: 'puno', emocion: 'tensa',
    muestra: (ms) => ({
      brHombro: 22, brCodo: 128 + 7 * osc(ms, 160), izHombro: 22, izCodo: 128 - 7 * osc(ms, 160),
      mirX: 0.15 + 0.7 * Math.sin(ms / 700), mirY: 0.35, cabGiro: 0.25 * Math.sin(ms / 700 - 0.4),
      inclina: 4, cejaI: 0.7, cejaD: -0.2,
    }),
  },
  encoger: {
    dur: 1700, mano: 'palma', manoIzq: 'palma', emocion: 'neutra',
    muestra: claves([
      [0, { brHombro: 10, brCodo: 22, izHombro: 10, izCodo: 22, y: 0, cabInclina: 0 }],
      [220, { brHombro: 58, brCodo: 98, izHombro: 58, izCodo: 98, y: -0.025, cabInclina: 13, cejaI: 0.9, cejaD: 0.9 }],
      [1200, { brHombro: 56, brCodo: 96, izHombro: 56, izCodo: 96, y: -0.02, cabInclina: 11 }],
      [1700, { brHombro: 10, brCodo: 22, izHombro: 10, izCodo: 22, y: 0, cabInclina: 0, cejaI: 0, cejaD: 0 }],
    ]),
  },
  presentar: {
    dur: 1600, mano: 'palma', emocion: 'alegre',
    muestra: claves([
      [0, { giro: 0, brHombro: 10, brCodo: 22, mirX: 0, cabGiro: 0 }],
      [200, { giro: 0.3, brHombro: 78, brCodo: 18, mirX: 0.85, mirY: -0.3, cabGiro: 0.35 }],
      [950, { giro: 0.3, mirX: 0.85, cabGiro: 0.35 }],
      [1150, { mirX: 0, mirY: 0, cabGiro: 0, cejaI: 0.6, cejaD: 0.6 }],
      [1600, { giro: 0, brHombro: 60, brCodo: 30, cejaI: 0, cejaD: 0 }],
    ]),
  },
  reir: {
    dur: 1300, emocion: 'risa',
    muestra: (ms) => ({ y: -0.012 * Math.abs(osc(ms, 300)), cabInclina: -6 + 3 * osc(ms, 300), inclina: 2 * osc(ms, 300), brHombro: 18, brCodo: 70, izHombro: 18, izCodo: 74 }),
  },
  /** Cuenta atrás: mira la bola y se frota las manos (hasta que salga el número). */
  anticipar: {
    dur: Infinity, entra: 200, sale: 160, mano: 'puno', manoIzq: 'puno', emocion: 'tensa',
    muestra: (ms) => ({ brHombro: 20, brCodo: 126 + 8 * osc(ms, 170), izHombro: 20, izCodo: 126 - 8 * osc(ms, 170), inclina: 5, cejaI: 0.6, cejaD: 0.6, aplasta: 0.02 * osc(ms, 600) }),
  },
  /** Durante un vídeo o audio: a un lado, agachado, mirando la pantalla. */
  agachado: {
    dur: Infinity, entra: 350, sale: 350,
    muestra: (ms) => ({ y: 1.05, giro: 0.45, cabGiro: 0.55, mirX: 0.9, mirY: -0.5, cabInclina: -5, cabNod: 2 * Math.max(0, osc(ms, 2600)) }),
  },
  // tics de reposo
  pajarita: {
    dur: 1300, mano: 'puno', emocion: 'neutra',
    muestra: (ms) => ({ brHombro: 14, brCodo: 150 + 6 * osc(ms, 240), cabInclina: -6, mirY: 0.45, cabNod: 3 }),
  },
  /** Aplaude un par de veces (como quien anima al público). */
  aplaudir: {
    dur: 1300, mano: 'palma', manoIzq: 'palma', emocion: 'alegre',
    muestra: (ms) => ({ brHombro: 28, brCodo: 112 + 12 * Math.max(0, osc(ms, 260)), izHombro: 28, izCodo: 112 + 12 * Math.max(0, osc(ms, 260)), cabNod: 3 * Math.max(0, osc(ms, 260)), cejaI: 0.4, cejaD: 0.4 }),
  },
  balanceo: {
    dur: 2400, emocion: 'alegre',
    muestra: (ms) => ({ inclina: 5 * osc(ms, 1200), paso: 0.5 * osc(ms, 1200), cabInclina: -7 * osc(ms, 1200, 0.5), brHombro: 18 + 8 * osc(ms, 1200) }),
  },
  reloj: {
    dur: 1500, mano: 'puno',
    muestra: claves([
      [0, { brHombro: 10, brCodo: 22, mirX: 0, mirY: 0 }],
      [250, { brHombro: 32, brCodo: 132, mirX: 0.45, mirY: 0.65, cabInclina: 9, cabNod: 4 }],
      [1000, { brHombro: 32, brCodo: 132, mirX: 0.45, mirY: 0.65, cejaI: 0.8, cejaD: 0.8 }],
      [1500, { brHombro: 10, brCodo: 22, mirX: 0, mirY: 0, cabInclina: 0, cabNod: 0, cejaI: 0, cejaD: 0 }],
    ]),
  },
  guino: {
    dur: 800, emocion: 'alegre',
    muestra: (ms) => ({ cabInclina: 10 * campana(ms, 800), cejaD: -0.6 * campana(ms, 800), cejaI: 0.6 * campana(ms, 800), brHombro: 40 * campana(ms, 800), brCodo: 80, cabNod: 3 * campana(ms, 400) }),
    mano: 'pulgar',
  },
} satisfies Record<string, Clip>;
export type Accion = keyof typeof ACCIONES;
const TICS: Accion[] = ['pajarita', 'aplaudir', 'balanceo', 'reloj', 'guino'];

// ---------- habla ----------

export interface Palabra {
  texto: string;
  /** Inicio y fin estimados (ms desde que empieza la frase). */
  ms: number;
  fin: number;
  numero: boolean;
  nombre: boolean;
  enfasis: boolean;
  pregunta: boolean;
}

/** Palabras de una frase con su momento estimado (mismo cálculo que la boca) y su papel. */
export function palabras(texto: string, o: { rate?: number; nombre?: string } = {}): Palabra[] {
  const rate = o.rate ?? 1;
  const pasos = visemas(texto);
  const ini: number[] = [];
  let acc = 0;
  for (const p of pasos) { ini.push(acc); acc += p.ms / rate; }
  const en = (i: number) => { const j = pasos.findIndex((p) => p.i >= i); return j < 0 ? acc : ini[j]; };
  const nombre = o.nombre?.trim().split(/\s+/)[0]?.toLowerCase();
  const out: Palabra[] = [];
  // Por oraciones: exclamativas (énfasis) e interrogativas.
  for (const seg of texto.matchAll(/[^.!?…]+[.!?…]*/g)) {
    const s = seg[0];
    const excl = /[¡!]/.test(s), preg = /[¿?]/.test(s);
    const ws = [...s.matchAll(/[\p{L}\p{N}]+/gu)];
    ws.forEach((m, k) => {
      const i = seg.index! + m.index!;
      const w = m[0];
      const numero = /\p{N}/u.test(w);
      const esNombre = !!nombre && w.toLowerCase() === nombre;
      const contenido = w.length >= 4 || numero;
      out.push({
        texto: w, ms: en(i), fin: en(i + w.length), numero, nombre: esNombre, pregunta: preg && k === ws.length - 1,
        // En una exclamación: el número, el nombre, la primera palabra con contenido y la última.
        enfasis: excl && (numero || esNombre || k === ws.length - 1 || (contenido && !ws.slice(0, k).some((x) => x[0].length >= 4))),
      });
    });
  }
  return out;
}

export type TipoGesto = 'deictico' | 'beat' | 'pregunta';
export interface GestoHabla { tipo: TipoGesto; ms: number; a?: 'numero' | 'nombre' | 'publico'; enfasis: boolean }

/**
 * Gestos de una frase (reglas tipo BEAT): señalar al decir el número o el nombre si hay a dónde
 * señalar; si la frase «señala» sin objetivo, al público; «beats» en las palabras con énfasis y en
 * algunas con contenido, separados según la energía; palmas arriba al final de una pregunta.
 */
export function planGestos(ps: Palabra[], o: { energia?: number; numero?: boolean; nombre?: boolean; senalar?: boolean } = {}): GestoHabla[] {
  const e = clamp(o.energia ?? 0.5, 0, 1);
  const hueco = 700 - 300 * e;
  const out: GestoHabla[] = [];
  let libre = -Infinity; // el brazo está ocupado hasta aquí
  let num = false, nom = false;
  for (const w of ps) {
    if (w.numero && o.numero && !num) { num = true; out.push({ tipo: 'deictico', a: 'numero', ms: w.ms, enfasis: true }); libre = w.ms + 900; continue; }
    if (w.nombre && o.nombre && !nom) { nom = true; out.push({ tipo: 'deictico', a: 'nombre', ms: w.ms, enfasis: true }); libre = w.ms + 900; continue; }
    if (w.pregunta) { if (w.ms >= libre - 300) { out.push({ tipo: 'pregunta', ms: w.ms, enfasis: true }); libre = w.ms + 700; } continue; }
    if (w.ms < libre) continue;
    const contenido = w.texto.length >= 4 || w.numero || w.nombre;
    if (w.enfasis || contenido) { out.push({ tipo: 'beat', ms: w.ms, enfasis: w.enfasis }); libre = w.ms + hueco; }
  }
  if (o.senalar && !out.some((g) => g.tipo === 'deictico')) {
    const b = out.findIndex((g) => g.tipo === 'beat');
    if (b >= 0) out[b] = { ...out[b], tipo: 'deictico', a: 'publico' };
  }
  return out;
}

// ---------- actor ----------

interface ClipActivo { nombre: string; c: Clip; t0: number; fin: number }
interface Habla {
  t0: number;
  gestos: GestoHabla[];
  finEst: number;
  cierre: number | null;
  numero?: Punto;
  nombre?: Punto;
}
interface Paseo { x0: number; x1: number; t0: number; dur: number; luego?: () => void }

export interface OpcionesActor {
  ahora?: () => number;
  rng?: () => number;
  /** Movimiento reducido (prefers-reduced-motion): sin saltos ni paseos, gestos más contenidos. */
  calma?: boolean;
}

/** El presentador: recibe órdenes de la partida y devuelve su postura en cada instante. */
export class Actor {
  boca: Visema = 'X';
  /** 0..1: anima los gestos (más amplios y frecuentes); sube con los cantos y baja sola. */
  energia = 0.5;
  /** Dónde puede estar, en anchos: fuera de escena (entrada), máximo hacia el centro y sitio durante los vídeos. */
  limites = { fuera: -1.5, max: 1.5, apartado: -0.35 };
  /** Puntos de interés del escenario. */
  puntos: { bola?: Punto; fila?: Punto; pantalla?: Punto } = {};

  private ahora: () => number;
  private rng: () => number;
  private calma: boolean;
  private t: number;
  private clips: ClipActivo[] = [];
  private habla: Habla | null = null;
  private paseo: Paseo | null = null;
  private xPos = 0;
  private aterrizaje = -Infinity;
  private apartado = false;
  // atención: a dónde mira (null = a cámara) y desde cuándo; los ojos llegan antes que la cabeza y esta antes que el cuerpo
  private foco: Punto | null = null;
  private focoT = -Infinity;
  private focoHasta = Infinity;
  private ojo = { x: 0, y: 0 };
  private cab = { giro: 0, inc: 0 };
  private cuerpo = 0;
  private sacada = { x: 0, y: 0, hasta: 0 };
  private parpadeo = { desde: -Infinity, doble: false, proximo: 0 };
  private proximoTic: number;
  private ultimoTic: Accion | null = null;
  private ultimoVistazo = -Infinity;

  constructor(o: OpcionesActor = {}) {
    this.ahora = o.ahora ?? (() => performance.now());
    this.rng = o.rng ?? Math.random;
    this.calma = !!o.calma;
    this.t = this.ahora();
    this.parpadeo.proximo = this.t + 1500 + this.rng() * 2500;
    this.proximoTic = this.t + 5000 + this.rng() * 5000;
  }

  // ----- órdenes básicas -----

  /** Lanza una acción (si ya estaba, empieza de nuevo). Devuelve su duración. */
  hacer(nombre: Accion): number {
    const t = this.ahora();
    const c: Clip = ACCIONES[nombre];
    this.clips = this.clips.filter((a) => a.nombre !== nombre);
    this.clips.push({ nombre, c, t0: t, fin: t + c.dur });
    return c.dur;
  }
  /** Termina una acción (con su salida suave). */
  parar(nombre: Accion) {
    const t = this.ahora();
    for (const a of this.clips) if (a.nombre === nombre && a.fin > t) a.fin = t;
  }
  haciendo(nombre: Accion) { const t = this.ahora(); return this.clips.some((a) => a.nombre === nombre && a.fin > t); }

  /** Anda hasta x (en anchos; 0 = su sitio). */
  irA(x: number, luego?: () => void) {
    const t = this.ahora();
    const x1 = clamp(x, this.limites.fuera, this.limites.max);
    const x0 = this.posX(t);
    const dist = Math.abs(x1 - x0);
    if (this.calma || dist < 0.02) { this.xPos = x1; this.paseo = null; luego?.(); return; }
    this.paseo = { x0, x1, t0: t, dur: Math.max(300, (dist / 1.9) * 1000), luego };
  }
  get x() { return this.posX(this.ahora()); }
  get andando() { return !!this.paseo; }

  /** Mira un punto (null: a cámara). `ms`: durante cuánto tiempo; luego vuelve a cámara. */
  mirar(p: Punto | null, ms = Infinity) {
    const t = this.ahora();
    const cambio = !p || !this.foco || Math.hypot(p.dx - this.foco.dx, p.dy - this.foco.dy) > 0.3;
    this.foco = p;
    this.focoT = t;
    this.focoHasta = t + ms;
    // Un cambio grande de mirada suele ir con un parpadeo.
    if (cambio && this.rng() < 0.5) this.parpadear(t);
  }

  /** Empieza a hablar: planifica los gestos de la frase. Hay que llamar a `finHabla` cuando calle. */
  hablar(texto: string, o: { gesto?: Gesto; rate?: number; numero?: Punto; nombre?: { texto: string; punto?: Punto } } = {}) {
    const t = this.ahora();
    const ps = palabras(texto, { rate: o.rate ?? 1.05, nombre: o.nombre?.texto });
    const gestos = planGestos(ps, {
      energia: this.energia, numero: !!o.numero, nombre: !!o.nombre?.punto, senalar: o.gesto === 'senala',
    });
    const finEst = ps.length ? ps[ps.length - 1].fin : 600;
    this.habla = { t0: t, gestos, finEst, cierre: null, numero: o.numero, nombre: o.nombre?.punto };
    this.parpadear(t); // parpadea antes de hablar
    // El gesto de la frase, salvo si ya está actuando (p. ej., la celebración del bingo).
    const actuando = this.clips.some((a) => a.fin > t && Number.isFinite(a.c.dur));
    if (!actuando && o.gesto === 'celebra') this.hacer('celebrar');
    else if (!actuando && o.gesto === 'sorpresa') this.hacer('sorpresa');
  }
  /** La voz ha terminado (o se ha cortado). */
  finHabla() {
    if (this.habla && this.habla.cierre == null) this.habla.cierre = this.ahora();
  }
  get hablando() { return !!this.habla && this.habla.cierre == null; }

  subirEnergia(d: number) { this.energia = clamp(this.energia + d, 0, 1); }

  // ----- actuaciones de la partida -----

  /** Entra en escena desde fuera, a saltitos, y saluda. */
  entrar() {
    this.xPos = this.limites.fuera;
    this.paseo = null;
    this.irA(0, () => this.hacer('saludar'));
  }
  /** Cuenta atrás: vuelve a su sitio, mira la bola y se frota las manos. */
  cuentaAtras() {
    if (this.apartado) this.volver();
    else if (Math.abs(this.x) > 0.05) this.irA(0);
    this.mirar(this.puntos.bola ?? null);
    this.hacer('anticipar');
  }
  /** Sale la bola: deja de frotarse (el anuncio lo hace `hablar` señalando la bola). */
  bola() {
    this.parar('anticipar');
    this.mirar(null);
    this.subirEnergia(0.02);
  }
  /** Alguien canta: salto de sorpresa, mira a la persona y se acerca un poco. */
  canto(p?: Punto) {
    this.parar('anticipar');
    this.hacer('sorpresa');
    this.subirEnergia(0.2);
    if (p) { this.mirar(p, 2200); this.irA(clamp(p.dx - 1, 0, this.limites.max * 0.6)); }
  }
  linea(p?: Punto) {
    this.hacer('linea');
    this.subirEnergia(0.3);
    if (p) { this.mirar(p, 1600); this.irA(clamp(p.dx - 0.9, 0, this.limites.max)); }
  }
  bingo(p?: Punto) {
    this.hacer('bingo');
    this.energia = 1;
    if (p) { this.mirar(p, 1400); this.irA(clamp(p.dx - 0.9, 0, this.limites.max)); }
  }
  falsa() {
    this.hacer('falsa');
    this.irA(0);
  }
  aUna() { this.hacer('tension'); this.subirEnergia(0.15); }
  sequia() { this.hacer('encoger'); }
  revelado() { this.hacer('presentar'); }
  /** Vídeo o audio: se aparta y lo mira agachado (el contenido manda). */
  apartarse() {
    this.apartado = true;
    this.parar('anticipar');
    this.irA(this.limites.apartado);
    this.hacer('agachado');
  }
  volver() {
    if (!this.apartado) return;
    this.apartado = false;
    this.parar('agachado');
    this.irA(0);
  }
  /** Alguien toca su personaje en el móvil: de vez en cuando le echa un vistazo. */
  notarToque(p: Punto) {
    const t = this.ahora();
    if (this.habla || this.apartado || t - this.ultimoVistazo < 4500) return;
    this.ultimoVistazo = t;
    this.mirar(p, 900);
    if (this.rng() < 0.3) this.hacer('reir');
  }

  // ----- muestreo -----

  private posX(t: number): number {
    const p = this.paseo;
    if (!p) return this.xPos;
    const u = (t - p.t0) / p.dur;
    if (u >= 1) {
      this.xPos = p.x1;
      this.paseo = null;
      this.aterrizaje = p.t0 + p.dur;
      p.luego?.();
      return this.xPos;
    }
    return lerp(p.x0, p.x1, u);
  }

  private parpadear(t: number) {
    if (t - this.parpadeo.desde < 250) return;
    this.parpadeo.desde = t;
    this.parpadeo.doble = this.rng() < 0.15;
    this.parpadeo.proximo = t + 2000 + this.rng() * 4000;
  }

  /** Postura en el instante `ahora` (por defecto, el reloj del actor). */
  update(ahora = this.ahora()): Postura {
    const t = ahora;
    const dt = clamp(t - this.t, 0, 250);
    this.t = t;
    this.clips = this.clips.filter((a) => t < a.fin + (a.c.sale ?? 200));
    if (this.habla && this.habla.cierre == null && t - this.habla.t0 > this.habla.finEst * 2 + 4000) this.habla.cierre = t;
    if (this.habla?.cierre != null && t - this.habla.cierre > 400) this.habla = null;
    this.energia += (0.5 - this.energia) * (1 - Math.exp(-dt / 45000));
    const e = this.energia;
    const k = this.calma ? 0.35 : 1;

    const p: Num = { ...BASE };
    let mano: Mano = 'abierta';
    let manoIzq: Mano = 'abierta';
    let emocion: Emocion = 'alegre';

    // 3. desplazamiento a saltitos
    p.x = this.posX(t);
    const andando = this.paseo;
    if (andando && !this.calma) {
      const pasoT = (t - andando.t0) / 300; // un saltito cada 300 ms
      const fase = pasoT % 1;
      const dir = Math.sign(andando.x1 - andando.x0);
      p.y -= 0.045 * Math.sin(Math.PI * fase);
      p.paso = Math.floor(pasoT) % 2 ? 0.8 : -0.8;
      p.inclina += 5 * dir;
      // braceo alterno al saltar
      p.brHombro += 22; p.brCodo += 30 * Math.sin(Math.PI * fase);
      p.izHombro += 22; p.izCodo += 30 * Math.sin(Math.PI * (fase + 0.5));
    }
    if (!this.calma) p.aplasta += 0.12 * campana(t - this.aterrizaje, 200);

    // 2. reposo: respiración, balanceo, peso
    p.respira = 0.5 + 0.5 * Math.sin((2 * Math.PI * t) / (3600 - 900 * e));
    p.inclina += k * (1.6 + 2 * e) * ruido(t / 2300, 1);
    p.paso += k * 0.25 * Math.sin((2 * Math.PI * t) / 6500);
    p.cabInclina += k * (2.5 + 2 * e) * ruido(t / 1700, 2);
    p.brHombro += k * 4 * ruido(t / 1900, 3);
    p.izHombro += k * 3 * ruido(t / 2100, 4);

    // atención: mirada (sacadas a cámara o vistazos a la fila / la bola)
    if (t > this.focoHasta) { this.foco = null; this.focoT = t; this.focoHasta = Infinity; }
    if (!this.foco && t > this.sacada.hasta) {
      const r = this.rng();
      const q = r < 0.15 ? this.puntos.fila : r < 0.22 ? this.puntos.bola : undefined;
      if (q && !this.habla && !this.apartado) {
        this.mirar(q, 700 + this.rng() * 500);
        this.sacada = { x: 0, y: 0, hasta: t + 900 };
      } else {
        this.sacada = { x: (this.rng() * 2 - 1) * 0.28, y: (this.rng() * 2 - 1) * 0.16, hasta: t + 1200 + this.rng() * 2300 };
      }
    }
    let ojoX = this.sacada.x, ojoY = this.sacada.y, cabG = 0, cabI = 0, cuerpoG = 0;
    if (this.foco) {
      const vx = this.foco.dx - p.x, vy = this.foco.dy - (p.y + OJOS_Y);
      const n = Math.max(0.6, Math.hypot(vx, vy));
      ojoX = clamp((vx / n) * 1.1, -1, 1); ojoY = clamp((vy / n) * 1.1, -1, 1);
      cabG = clamp(vx * 0.3, -0.7, 0.7);
      cabI = clamp(-vy * 4, -8, 8) * Math.sign(vx || 1);
      // El cuerpo solo acompaña si el giro es grande y se mantiene (150 ms después que la cabeza).
      cuerpoG = Math.abs(vx) > 1.2 && t - this.focoT > 150 ? clamp(vx * 0.12, -0.45, 0.45) : 0;
    } else if (this.paseo) {
      const dir = Math.sign(this.paseo.x1 - this.paseo.x0);
      cabG = 0.55 * dir; cuerpoG = t - this.paseo.t0 > 150 ? 0.4 * dir : 0;
      ojoX = 0.8 * dir;
    }
    // Suavizado con distinta prisa: ojos (40 ms) antes que cabeza (110 ms) y esta antes que cuerpo (260 ms).
    const sigue = (v: number, obj: number, tau: number) => v + (obj - v) * (1 - Math.exp(-dt / tau));
    this.ojo.x = sigue(this.ojo.x, ojoX, 40); this.ojo.y = sigue(this.ojo.y, ojoY, 40);
    this.cab.giro = sigue(this.cab.giro, cabG, 110); this.cab.inc = sigue(this.cab.inc, cabI, 110);
    this.cuerpo = sigue(this.cuerpo, cuerpoG, 260);
    p.mirX += this.ojo.x; p.mirY += this.ojo.y;
    p.cabGiro += this.cab.giro; p.cabInclina += this.cab.inc;
    p.giro += this.cuerpo;

    // parpadeo (2 fotogramas cerrado; a veces doble)
    if (t >= this.parpadeo.proximo) this.parpadear(t);
    const pb = t - this.parpadeo.desde;
    p.parpado = pb < 170 || (this.parpadeo.doble && pb > 300 && pb < 470) ? 1 : 0;

    // tics de reposo cada pocos segundos (más a menudo con energía)
    const ocupado = this.habla || this.paseo || this.apartado || this.clips.some((a) => a.fin > t);
    if (ocupado) this.proximoTic = Math.max(this.proximoTic, t + 2500);
    else if (t >= this.proximoTic && !this.calma) {
      const opciones = TICS.filter((x) => x !== this.ultimoTic);
      const tic = opciones[Math.floor(this.rng() * opciones.length)];
      this.ultimoTic = tic;
      this.hacer(tic);
      this.proximoTic = t + (6000 + this.rng() * 7000) * (1.3 - 0.6 * e);
    }

    // 4. habla
    const h = this.habla;
    if (h) {
      const tau = t - h.t0;
      const wm = rampa(tau, 0, 150) * (h.cierre != null ? 1 - rampa(t - h.cierre, 0, 300) : 1);
      // las manos se adelantan un poco mientras habla
      p.izHombro = lerp(p.izHombro, HABLA_IZ.izHombro, wm);
      p.izCodo = lerp(p.izCodo, HABLA_IZ.izCodo, wm);
      p.cabInclina += k * 2.5 * Math.sin(tau / 230) * wm;
      const cortado = h.cierre != null ? 1 - rampa(t - h.cierre, 0, 300) : 1;
      for (const g of h.gestos) {
        const r = tau - g.ms;
        // cabeceo y cejas con el golpe
        if (g.tipo !== 'pregunta') p.cabNod += k * (3 + 4 * e) * campana(r, 260);
        if (g.enfasis) { const c = 0.8 * campana(r + 60, 420); p.cejaI += c; p.cejaD += c; }
        const brazo = this.gestoBrazo(g, r, p, h);
        if (!brazo) continue;
        const w = brazo.w * cortado;
        p.brHombro = lerp(p.brHombro, brazo.hombro, w);
        p.brCodo = lerp(p.brCodo, brazo.codo, w);
        if (w > 0.5) mano = brazo.mano;
        // Habla con las dos manos: la izquierda acompaña golpes y preguntas (algo menos),
        // pero no los deícticos, que son solo de la derecha.
        if (g.tipo !== 'deictico') {
          p.izHombro = lerp(p.izHombro, brazo.hombro * 0.9, w);
          p.izCodo = lerp(p.izCodo, brazo.codo, w);
          if (w > 0.5) manoIzq = brazo.mano;
        }
        if (brazo.mira && w > 0.3) {
          // durante un deíctico mira lo que señala y luego vuelve a cámara
          if (this.foco !== brazo.mira) this.mirar(brazo.mira, Math.max(300, 700 - r));
        }
      }
    }

    // estado de ánimo por defecto según la energía
    if (e > 0.85) emocion = 'risa';

    // 5. acciones
    for (const a of this.clips) {
      const ms = t - a.t0;
      const sale = a.c.sale ?? 200;
      const w = Math.min(rampa(ms, 0, a.c.entra ?? 120), 1 - rampa(t, a.fin, a.fin + sale));
      if (w <= 0) continue;
      const v = a.c.muestra(Math.min(ms, a.c.dur));
      for (const c of Object.keys(v) as Canal[]) {
        if (ADITIVOS.has(c)) p[c] += v[c]! * w * (c === 'y' && this.calma ? 0.2 : 1);
        else p[c] = lerp(p[c], v[c]!, w);
      }
      if (w > 0.5) {
        const m = typeof a.c.mano === 'function' ? a.c.mano(ms) : a.c.mano;
        const em = typeof a.c.emocion === 'function' ? a.c.emocion(ms) : a.c.emocion;
        if (m) mano = m;
        if (a.c.manoIzq) manoIzq = a.c.manoIzq;
        if (em) emocion = em;
      }
    }

    if (this.calma) { p.aplasta *= 0.3; p.paso *= 0.3; }
    for (const c of CANALES) p[c] = clamp(p[c], LIMITES[c][0], LIMITES[c][1]);
    return { ...p, emocion, mano, manoIzq, boca: this.boca, hablando: this.hablando };
  }

  /** Brazo libre para un gesto del habla, `r` ms respecto a su golpe. */
  private gestoBrazo(g: GestoHabla, r: number, p: Num, h: Habla): { hombro: number; codo: number; mano: Mano; w: number; mira?: Punto } | null {
    if (g.tipo === 'deictico') {
      // preparación 220 ms antes del golpe, mantiene 750 ms, se retira en 300 ms
      const w = Math.min(rampa(r, -220, -40), 1 - rampa(r, 750, 1050));
      if (w <= 0) return null;
      const punto = g.a === 'numero' ? h.numero : g.a === 'nombre' ? h.nombre : undefined;
      if (!punto) return { hombro: 48, codo: 62 + 6 * campana(r, 200), mano: 'senala', w };
      const vx = punto.dx - p.x - HOMBRO_X, vy = punto.dy - p.y;
      return { hombro: clamp(deg(Math.atan2(vx, vy)), -20, 175), codo: 6 + 10 * campana(r, 200), mano: 'senala', w, mira: punto };
    }
    if (g.tipo === 'pregunta') {
      const w = Math.min(rampa(r, -200, 0), 1 - rampa(r, 600, 900));
      return w > 0 ? { hombro: 56, codo: 96, mano: 'palma', w } : null;
    }
    // beat: sube (preparación), golpe hacia abajo en la palabra, mantiene y se retira
    const w = Math.min(rampa(r, -170, -40), 1 - rampa(r, 300, 600));
    if (w <= 0) return null;
    const golpe = rampa(r, -40, 80);
    const amp = 0.7 + 0.6 * this.energia;
    return { hombro: lerp(52 * amp, 36, golpe), codo: lerp(105, 62, golpe), mano: g.enfasis ? 'puno' : 'palma', w };
  }
}
