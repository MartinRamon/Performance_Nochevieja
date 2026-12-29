// Presentador: apodos de los números, guion de frases y bocas para la animación.
// Solo lógica (sin DOM), para poder probarla. Ver docs/IDEAS_FRONTEND.md §3.

/**
 * Cantos personalizados de las 50 bolas: [número tal como se canta, remate/apodo].
 */
export const CANTOS: Record<number, readonly [string, string]> = {
  1: ['El Uno', 'El namber wan.'],
  2: ['Dos', 'En dos collons.'],
  3: ['Tres', 'El tres, me la minyes del revés.'],
  4: ['Quatre', 'Chuplam el cul que tinc chocolate.'],
  5: ['El Cinco', 'Por el culo te la hinco.'],
  6: ['El Sis', 'Iniesta!'],
  7: ['Siete', 'El bicho! SUUU!'],
  8: ['El Ocho', 'Me chupas el chocho'],
  9: ['Nou', "El nou, búfa'm un ou."],
  10: ['Deu', 'Mmmessiiii'],
  11: ['El Once', 'Me como las tetas de beyonce'],
  12: ['Dotze', 'El número de la afició'],
  13: ['Trece', 'Agárramela que me crece'],
  14: ['El Catorce', 'Las que le gustan al pelao.'],
  15: ['El Quince', 'La niña bonita'],
  16: ['Dieciséis', 'Empalmados que me veis.'],
  17: ['Dèsset', 'Pim Pam!'],
  18: ['Dieciocho', 'Me comes el chocho!'],
  19: ['El Diecinueve', 'Tu hermana me la mueve.'],
  20: ['Vint', 'El vint, quin desfici per dins!'],
  21: ['Vint-i-u', 'El aigua pel cul!'],
  22: ['El Veintidós', 'Los dos patitos!'],
  23: ['Veintitrés', 'Como Maic!'],
  24: ['El Veinticuatro', 'Agarrámela un rato!'],
  25: ['Veinticinco', 'La hermana del chipi que está tooo buena!'],
  26: ['Vint-i-sis', 'Pedrosa leyenda!'],
  27: ['Vint-i-set', 'Vint-i-set, quin bon culet!'],
  28: ['El Veintiocho', 'Tu pito está pocho!'],
  29: ['Vint-i-nou', "Vint-i-nou, bufa'm un ou!"],
  30: ['Trenta', 'Trenta, qui no caga reventa!'],
  31: ['El Trenta y uno', 'Te la come el Bruno!'],
  32: ['El Trenta-dos', 'Me folle al teu gos!'],
  33: ['Trenta-tres', 'La edat de Cristo!'],
  34: ['Trenta-quatre', 'Marina se folla a uno de esta edat!'],
  35: ['Trenta-cinc', 'Bona Milf!'],
  36: ['Trenta-sis', 'Cuántos creéis que estarán calvos a esta edad?'],
  37: ['El Trenta y siete', 'El que lo líe que lo pete!'],
  38: ['Trenta y ocho', 'Trenta y ocho son las pajas que me he hecho yo hoy!'],
  39: ['Trenta-nou', "Trenta-nou, bufa'm un ou!"],
  40: ['El Quaranta', 'Quaganta, cagant en francés!'],
  41: ['Quaranta-u', 'Quaranta-u, me cague damunt de tu!'],
  42: ['El cuarenta y dos', 'Esto si que es una buena milf!'],
  43: ['Quaranta-tres', 'Chupito para todos!'],
  44: ['Quaranta-quatre', 'El que lo tenga que haga un brindis!'],
  45: ['Quaranta-cinc', 'Chamada grupal!'],
  46: ['Cuarenta y seis', 'Valentino!'],
  47: ['Quaranta-set', 'Quaranta-set, quin pet!'],
  48: ['Quaranta-huit', 'Que son dos vascos en el cel? Chubascos'],
  49: ['Quaranta-nou', "Quaranta-nou, bufa'm un ou!"],
  50: ['El cincuenta', 'El que lo tenga, un chiste cuenta!'],
};

/** Remate/apodo de cada número para el rótulo bajo la bola en pantalla. */
export const APODOS: Record<number, string> = Object.fromEntries(
  Object.entries(CANTOS).map(([n, [, remate]]) => [Number(n), remate]),
);

/** Frase hablada completa de cada bola (con pausa expresiva para TTS / ElevenLabs). */
export const FRASES_BOLA: Record<number, string> = Object.fromEntries(
  Object.entries(CANTOS).map(([n, [llamada, remate]]) => [Number(n), `${llamada}… ${remate}`]),
);

export type Disparador =
  | 'inicio' | 'bola' | 'antesClip' | 'revelado' | 'canto' | 'linea' | 'bingo' | 'falsa' | 'aUna' | 'sequia' | 'suelta'
  | 'premios' | 'premioAUna' | 'premioGafe' | 'premioPesado' | 'premioContenido' | 'premiosFin';

/** Variables que puede usar una frase. Una frase que pide una variable ausente no se elige. */
export interface Vars { n?: number; apodo?: string; cantado?: string; quien?: string; nombre?: string; k?: number }

export interface Frase {
  id: string;
  on: Disparador;
  t: string; // plantilla: {n} {apodo} {quien} {nombre} {k}
  peso?: number;
  gesto?: Gesto;
}

export type Gesto = 'habla' | 'senala' | 'celebra' | 'sorpresa';

export const FRASES: Frase[] = [
  // Discursos de presentación (~30 s) sobre la amistad con guiños del grupo: se alternan entre partidas.
  {
    id: 'ini1',
    on: 'inicio',
    t: '¡Buenas noches, familia! Antes de romper el triángulo, brindemos por la amistad de verdad. No es postureo: es cerrar otra Nochevieja juntos bajo el neón del Asunto, entre tercios de Fontana, la cassalla del Tomás y el trombón del Pauer. Es aguantar al José to fumao, vigilar si el Pelao ya ha potao, y dejarle a Fer el móvil solo para el cartón. Reírnos de Cerler o de no coger el coche, sabiendo que siempre estamos ahí. ¡Cartones arriba, que empieza el bingo!',
    gesto: 'celebra',
  },
  {
    id: 'ini2',
    on: 'inicio',
    t: '¡Segunda vuelta, pandilla! ¿Sabéis cuál es el verdadero sentido de la amistad? Que tras tantos años rajando de los árbitros, entre hierba, vape y partidas al Spelunky… seguimos eligiéndonos para despedir el año juntos. Aquí caben la barba del Pep, las pasillas de Tomasín, Felipe, Martín y hasta Lucas cuando no hay concierto del Pove en la tres. Nos damos caña —Chipi, Marina, Ana, Maic y Bruno, va por todos—, pero brindamos como nadie. ¡A por la revancha!',
    gesto: 'senala',
  },

  { id: 'bCantado', on: 'bola', t: '{cantado}', peso: 10, gesto: 'senala' },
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
  { id: 'seq2', on: 'sequia', t: 'Veinte bolas y ni una línea. Qué nivel.' },

  // Frases sueltas del grupo: salen entre turnos cada pocas bolas, sin repetirse hasta haber dicho todas.
  { id: 'sue1', on: 'suelta', t: '¿Sabías que en Barcelona cada 5 minutos atropellan a una persona? Pobrecita eeehhhh.', gesto: 'sorpresa' },
  { id: 'sue2', on: 'suelta', t: 'El puto José va to fumao.', gesto: 'senala' },
  { id: 'sue3', on: 'suelta', t: '¿El Pelao ya ha potao o qué?', gesto: 'sorpresa' },
  { id: 'sue4', on: 'suelta', t: 'Chipi, ¿me das a mí también permiso para follarme a tu hermana?', gesto: 'senala' },
  { id: 'sue5', on: 'suelta', t: 'No me dejéis coger el coche, que ya sabéis cómo acaba.', gesto: 'sorpresa' },
  { id: 'sue6', on: 'suelta', t: 'Tomasín, saca las pasillas.', gesto: 'senala' },
  { id: 'sue7', on: 'suelta', t: '¡Yeeee Fer, deja el móvil! … … Que es broma, que ahora sí que lo tienes que usar.', gesto: 'senala' },
  { id: 'sue8', on: 'suelta', t: 'Martín, es de ser un crack liarte con la novia de tu hermano mayor.', gesto: 'celebra' },
  { id: 'sue9', on: 'suelta', t: 'El Lucas no ha venido porque había concierto del Pove en la tres.', gesto: 'habla' },
  { id: 'sue10', on: 'suelta', t: '¡ANA GUARRA!', gesto: 'celebra' },
  { id: 'sue11', on: 'suelta', t: 'Tinc el piu com el camp del València… … ¡Mestalla!', gesto: 'celebra' },
  { id: 'sue12', on: 'suelta', t: 'El Grinch y sus elfos de la navidad en la rotonda de Cerler repartiendo piruletas y lotería de navidad.', gesto: 'habla' },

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

const VARS = ['n', 'apodo', 'cantado', 'quien', 'nombre', 'k'] as const;
const needs = (t: string) => VARS.filter((v) => t.includes(`{${v}}`));
const fill = (t: string, v: Vars) => t.replace(/\{(\w+)\}/g, (_, k: keyof Vars) => String(v[k] ?? ''));
/** Mayúscula inicial (las plantillas pueden empezar por un apodo en minúscula). */
const cap = (s: string) => s.replace(/^([¡¿"“]*)(\p{Ll})/u, (_, p: string, c: string) => p + c.toUpperCase());

/** Elige frases sin repetir las últimas de cada disparador y respetando las variables disponibles. */
export class Guion {
  private recent = new Map<Disparador, string[]>();

  constructor(private frases: Frase[] = FRASES, private rng: () => number = Math.random, private memoria = 2) {}

  elegir(on: Disparador, v: Vars = {}): { texto: string; gesto: Gesto } | null {
    let ok = this.frases.filter((f) => f.on === on && needs(f.t).every((k) => v[k] != null && v[k] !== ''));
    if (!ok.length) return null;
    // Si la bola trae canto propio (`cantado`), se dice siempre ese canto en lugar de frases genéricas.
    if (v.cantado) {
      const exactas = ok.filter((f) => f.t.includes('{cantado}'));
      if (exactas.length) ok = exactas;
    }
    const recent = this.recent.get(on) ?? [];
    const fresh = ok.filter((f) => !recent.includes(f.id));
    const pool = fresh.length ? fresh : ok;
    const total = pool.reduce((s, f) => s + (f.peso ?? 1), 0);
    let r = this.rng() * total;
    const f = pool.find((x) => (r -= x.peso ?? 1) < 0) ?? pool[pool.length - 1];
    const mem = on === 'suelta' ? Math.max(0, ok.length - 1) : Math.min(this.memoria, ok.length - 1);
    this.recent.set(on, [...recent, f.id].slice(-mem));
    return { texto: cap(fill(f.t, v)), gesto: f.gesto ?? 'habla' };
  }
}

/** Frase de bola con su canto personalizado (si existe) y su apodo. */
export function varsBola(n: number, apodos: Record<number, string> = APODOS, cantados: Record<number, string> = FRASES_BOLA): Vars {
  return { n, apodo: apodos[n], cantado: apodos === APODOS ? cantados[n] : undefined };
}

/**
 * Devuelve el discurso de presentación correspondiente a la partida actual:
 * empieza siempre por `ini1` en la primera partida y alterna a `ini2` en la segunda (y así sucesivamente).
 */
export function siguienteInicio(ultimoId: string | null = null, frases: Frase[] = FRASES): Frase | null {
  const inicios = frases.filter((f) => f.on === 'inicio');
  if (!inicios.length) return null;
  if (!ultimoId) return inicios[0];
  const idx = inicios.findIndex((f) => f.id === ultimoId);
  return inicios[idx >= 0 ? (idx + 1) % inicios.length : 0];
}

/** Número de frases extra del grupo disponibles en el guion. */
export const TOTAL_SUELTAS = FRASES.filter((f) => f.on === 'suelta').length;
/** Bola objetivo para haber dicho ya todas las frases extra antes de que alguien cante bingo. */
const META_BOLA_SUELTAS = 26;

export interface EstadoSueltas {
  /** Bolas extraídas hasta ahora (1..TOTAL_BALLS). */
  bola: number;
  /** Bola en la que se dijo la última frase extra (0 si aún no se ha dicho ninguna). */
  ultimaSuelta: number;
  /** Cuántas frases extra se han dicho ya en esta partida. */
  dichas: number;
  /** Total de frases extra disponibles (por defecto, `TOTAL_SUELTAS`). */
  total?: number;
  /** Mínimo de números que le faltan a algún cartón para cantar bingo (si se conoce). */
  minFaltanBingo?: number | null;
}

/**
 * Decide si toca decir una frase extra al cerrar el turno de esta bola.
 * Reparte las 12 frases en la primera mitad de la partida (cada 2 bolas desde la 2ª) y acelera
 * automáticamente si se saltan turnos o algún cartón se acerca al bingo, para que salgan todas.
 */
export function debeDecirSuelta(e: EstadoSueltas): boolean {
  const total = e.total ?? TOTAL_SUELTAS;
  const restantes = total - e.dichas;
  if (restantes <= 0 || e.bola < 2) return false;
  if (e.minFaltanBingo != null && e.minFaltanBingo <= 2) return true;
  const margenMeta = Math.max(0, META_BOLA_SUELTAS - e.bola);
  const margenBingo = e.minFaltanBingo != null && e.minFaltanBingo <= 4
    ? Math.max(0, (e.minFaltanBingo - 1) * 2)
    : Infinity;
  const margen = Math.min(margenMeta, margenBingo);
  if (margen < restantes) return true;
  const paso = Math.max(1, Math.min(2, Math.floor(margen / restantes)));
  return e.bola - e.ultimaSuelta >= paso;
}

/**
 * Pausa (ms) entre terminar de cantar la bola (o revelar el contenido) y lanzar una frase extra:
 * ligeramente menor que el tiempo habitual entre bolas para evitar un silencio largo antes del chiste.
 */
export function esperaSueltaMs(secs: number): number {
  const base = Math.max(1000, Math.round(secs * 1000));
  return Math.max(1000, Math.min(3500, Math.round(base * 0.6)));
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
