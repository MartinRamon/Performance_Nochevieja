// Presentador: apodos de los números, guion de frases y bocas para la animación.
// Solo lógica (sin DOM), para poder probarla. Ver docs/IDEAS_FRONTEND.md §3.

/**
 * Apodos tradicionales (varían por región) y propios de esta fiesta (26, 27, 31, 12).
 * El grupo puede añadir los suyos: el valor está en los apodos internos.
 */
export const APODOS: Record<number, string> = {
  1: 'el galán', 10: 'la rosa', 12: 'las uvas', 13: 'la mala pata', 14: 'la cerveza', 15: 'la niña bonita',
  22: 'los dos patitos', 25: 'Navidad', 26: 'el que se va', 27: 'el que llega', 31: 'Nochevieja',
  33: 'la edad de Cristo', 55: 'los civiles', 69: 'arriba y abajo', 75: 'besos', 90: 'el abuelo',
};

export type Disparador =
  | 'inicio' | 'bola' | 'antesClip' | 'revelado' | 'canto' | 'linea' | 'bingo' | 'falsa' | 'aUna' | 'sequia'
  | 'premios' | 'premioAUna' | 'premioGafe' | 'premioPesado' | 'premioContenido' | 'premiosFin';

/** Variables que puede usar una frase. Una frase que pide una variable ausente no se elige. */
export interface Vars { n?: number; apodo?: string; quien?: string; nombre?: string; k?: number }

export interface Frase {
  id: string;
  on: Disparador;
  t: string; // plantilla: {n} {apodo} {quien} {nombre} {k}
  peso?: number;
  gesto?: Gesto;
}

export type Gesto = 'habla' | 'senala' | 'celebra' | 'sorpresa';

export const FRASES: Frase[] = [
  { id: 'ini1', on: 'inicio', t: '¡Buenas noches, familia! Cartones en mano, que empezamos.', gesto: 'celebra' },
  { id: 'ini2', on: 'inicio', t: 'Bienvenidos al bingo de Nochevieja. Esto no es la tele, pero casi.', gesto: 'senala' },

  { id: 'bApodo1', on: 'bola', t: '¡El {n}! {apodo}.', peso: 4, gesto: 'senala' },
  { id: 'bApodo2', on: 'bola', t: '¡{apodo}! El {n}.', peso: 2, gesto: 'senala' },
  { id: 'b1', on: 'bola', t: '¡El {n}!', peso: 3 },
  { id: 'b2', on: 'bola', t: 'Ha salido el {n}.', peso: 2 },
  { id: 'b3', on: 'bola', t: '¡{n}! El {n}.', peso: 2, gesto: 'senala' },
  { id: 'b4', on: 'bola', t: 'Atentos: el {n}.', peso: 1 },

  { id: 'clip1', on: 'antesClip', t: 'A ver quién sabe esto…', gesto: 'senala' },
  { id: 'clip2', on: 'antesClip', t: 'Atentos, que esto tiene miga.' },
  { id: 'clip3', on: 'antesClip', t: '¿Quién se atreve con este?', gesto: 'sorpresa' },

  { id: 'rev1', on: 'revelado', t: '¡Esto lo ha subido {quien}!', gesto: 'senala' },
  { id: 'rev2', on: 'revelado', t: 'Gentileza de {quien}. Sin comentarios.' },
  { id: 'rev3', on: 'revelado', t: '{quien}, tenemos que hablar.', gesto: 'sorpresa' },

  { id: 'can1', on: 'canto', t: '¡Alto todo! {nombre} dice que canta.', gesto: 'sorpresa' },
  { id: 'can2', on: 'canto', t: 'Un momento, que tenemos un cartón valiente.', gesto: 'sorpresa' },

  { id: 'lin1', on: 'linea', t: '¡Línea para {nombre}! Que no se le suba a la cabeza.', gesto: 'celebra' },
  { id: 'lin2', on: 'linea', t: '¡Línea! {nombre} ya ha hecho más que el año pasado.', gesto: 'celebra' },
  { id: 'lin3', on: 'linea', t: '¡Línea! Seguimos, que ahora vamos a por el bingo.', gesto: 'celebra' },

  { id: 'bin1', on: 'bingo', t: '¡Bingo! ¡{nombre} se lleva la noche!', gesto: 'celebra' },
  { id: 'bin2', on: 'bingo', t: '¡Bingo para {nombre}! Que alguien le guarde las uvas.', gesto: 'celebra' },

  { id: 'fal1', on: 'falsa', t: '¡Falsa alarma! Ese cartón no cuela.', gesto: 'sorpresa' },
  { id: 'fal2', on: 'falsa', t: 'Casi. Pero no. Seguimos.' },

  { id: 'una1', on: 'aUna', t: 'Hay {k} a una… silencio en la sala.', gesto: 'sorpresa' },
  { id: 'una2', on: 'aUna', t: '¡{k} a una! Aquí no respira nadie.', gesto: 'sorpresa' },

  { id: 'seq1', on: 'sequia', t: '¿Pero aquí nadie juega o qué?', gesto: 'sorpresa' },
  { id: 'seq2', on: 'sequia', t: 'Treinta bolas y ni una línea. Qué nivel.' },

  // Premios: pueden ir a varias personas a la vez («Ana y Luis»), así que evitan concordar con el nombre.
  { id: 'pre1', on: 'premios', t: '¡Que nadie se vaya! Quedan los premios que nadie ha pedido.', gesto: 'senala' },
  { id: 'pre2', on: 'premios', t: 'Se acabó el bingo. Ahora, lo serio: los premios de la noche.', gesto: 'senala' },
  { id: 'pun1', on: 'premioAUna', t: '¡{nombre}! {k} bolas a una, y nada. Hay amores más cortos.', gesto: 'sorpresa' },
  { id: 'pun2', on: 'premioAUna', t: 'Para {nombre}: {k} bolas rozando la gloria. Rozando.', gesto: 'senala' },
  { id: 'pga1', on: 'premioGafe', t: '{nombre}: {k} bolas seguidas sin tachar nada. Eso hay que entrenarlo.', gesto: 'sorpresa' },
  { id: 'pga2', on: 'premioGafe', t: 'El gafe es para {nombre}. Mañana, nada de lotería a medias.', gesto: 'senala' },
  { id: 'ppe1', on: 'premioPesado', t: '{nombre}: {k} toques al pobre muñeco. Ha pedido la baja.', gesto: 'sorpresa' },
  { id: 'ppe2', on: 'premioPesado', t: 'Para {nombre}, con {k} toques. El muñeco todavía tiembla.', gesto: 'senala' },
  { id: 'pco1', on: 'premioContenido', t: '{nombre}: {k} contenidos subidos. ¿Queda algo de batería?', gesto: 'sorpresa' },
  { id: 'pco2', on: 'premioContenido', t: 'Gracias, {nombre}. Con {k} contenidos, media noche lleva esa firma.', gesto: 'senala' },
  { id: 'pfi1', on: 'premiosFin', t: '¡Y esto es todo, familia! Un aplauso, que me lo he ganado.', gesto: 'celebra' },
];

const VARS = ['n', 'apodo', 'quien', 'nombre', 'k'] as const;
const needs = (t: string) => VARS.filter((v) => t.includes(`{${v}}`));
const fill = (t: string, v: Vars) => t.replace(/\{(\w+)\}/g, (_, k: keyof Vars) => String(v[k] ?? ''));
/** Mayúscula inicial (las plantillas pueden empezar por un apodo en minúscula). */
const cap = (s: string) => s.replace(/^([¡¿"“]*)(\p{Ll})/u, (_, p: string, c: string) => p + c.toUpperCase());

/** Elige frases sin repetir las últimas de cada disparador y respetando las variables disponibles. */
export class Guion {
  private recent = new Map<Disparador, string[]>();

  constructor(private frases: Frase[] = FRASES, private rng: () => number = Math.random, private memoria = 2) {}

  elegir(on: Disparador, v: Vars = {}): { texto: string; gesto: Gesto } | null {
    const ok = this.frases.filter((f) => f.on === on && needs(f.t).every((k) => v[k] != null && v[k] !== ''));
    if (!ok.length) return null;
    const recent = this.recent.get(on) ?? [];
    const fresh = ok.filter((f) => !recent.includes(f.id));
    const pool = fresh.length ? fresh : ok;
    const total = pool.reduce((s, f) => s + (f.peso ?? 1), 0);
    let r = this.rng() * total;
    const f = pool.find((x) => (r -= x.peso ?? 1) < 0) ?? pool[pool.length - 1];
    this.recent.set(on, [...recent, f.id].slice(-Math.min(this.memoria, ok.length - 1)));
    return { texto: cap(fill(f.t, v)), gesto: f.gesto ?? 'habla' };
  }
}

/** Frase de bola con su apodo, si lo tiene. */
export function varsBola(n: number, apodos: Record<number, string> = APODOS): Vars {
  return { n, apodo: apodos[n] };
}

// ---------- bocas ----------

/**
 * Formas de boca, al estilo de la animación de recortables (pocas y muy marcadas):
 * X cerrada · M labios apretados (m, b, p) · E abierta y ancha (e, i) · A muy abierta · O redonda (o, u).
 */
export type Visema = 'X' | 'M' | 'E' | 'A' | 'O';
export interface PasoBoca { v: Visema; ms: number; i: number }

/** Duración aproximada por sílaba hablada (≈ 7–8 sílabas/s en castellano a velocidad normal). */
export const MS_SILABA = 125;

/**
 * Secuencia de bocas para un texto: una por vocal o consonante labial, cierre en espacios y pausas.
 * `i` es la posición en el texto, para resincronizar con los eventos de palabra de la voz.
 */
export function visemas(texto: string): PasoBoca[] {
  const out: PasoBoca[] = [];
  const s = texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    let v: Visema | null = null;
    let ms = MS_SILABA;
    if (c === 'a') v = 'A';
    else if (c === 'e' || c === 'i' || c === 'y') v = 'E';
    else if (c === 'o' || c === 'u') v = 'O';
    else if (c === 'm' || c === 'b' || c === 'p') { v = 'M'; ms = 70; }
    else if (/[.,;:!?…—]/.test(c)) { v = 'X'; ms = 220; }
    else if (c === ' ') { v = 'X'; ms = 40; }
    else if (/\d/.test(c)) { v = 'E'; ms = 260; } // las cifras se leen como palabras
    if (!v) continue;
    // Dos vocales seguidas (diptongo) suenan casi como una
    const prev = out[out.length - 1];
    if (prev && prev.v === v && v !== 'X') { prev.ms += 40; continue; }
    out.push({ v, ms, i });
  }
  out.push({ v: 'X', ms: 0, i: s.length });
  return out;
}

/** Duración estimada de una frase (para el tope si la voz no avisa del final). */
export const duracion = (pasos: PasoBoca[]) => pasos.reduce((s, p) => s + p.ms, 0);

/** Boca según el volumen de un audio grabado (RMS 0..1). */
export function visemaPorVolumen(rms: number): Visema {
  if (rms < 0.02) return 'X';
  if (rms < 0.05) return 'M';
  if (rms < 0.09) return 'E';
  if (rms < 0.15) return 'O';
  return 'A';
}
