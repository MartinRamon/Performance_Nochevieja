// Canciones de Deezer: búsqueda y fragmentos de 30 s de su API pública (sin clave).
//
// - La API no envía cabeceras CORS, solo JSONP (un <script> suyo que ejecuta código). Se carga en un
//   iframe aislado (sandbox, origen opaco): no puede leer la sesión del organizador ni tocar la página.
// - El enlace de cada fragmento caduca a los 15 minutos, así que en la base de datos solo se guarda el
//   identificador de la canción y se pide un enlace nuevo antes de reproducirla.
// - El audio se reproduce desde Deezer: sus condiciones no permiten guardar copias.

const API = 'https://api.deezer.com';
/** Margen sobre los 15 minutos que dura el enlace de un fragmento. */
export const ENLACE_MS = 10 * 60_000;
/** Espera entre peticiones: no hay cuota oficial publicada; se cita ~50 cada 5 s por IP. */
const ESPACIADO_MS = 130;
const TIEMPO_MAX_MS = 8_000;

export interface Cancion {
  id: number;
  titulo: string;
  artista: string;
  portada: string | null;
  portadaGrande: string | null;
  /** Fragmento de ~30 s; null si Deezer no lo ofrece (p. ej. en este país). */
  fragmento: string | null;
  /** Momento en que se obtuvo el enlace del fragmento (caduca). */
  obtenida: number;
}

/** Sin conexión con Deezer (distinto de que la canción no exista). */
export class SinConexion extends Error {}
export class DeezerError extends Error {
  constructor(message: string, readonly code: number | null = null) { super(message); }
}

// ---------- datos ----------
const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
/** Solo direcciones https de la red de distribución de Deezer. */
export function urlDeezer(v: unknown): string | null {
  if (typeof v !== 'string' || !v) return null;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && /(^|\.)dzcdn\.net$/.test(u.hostname) ? u.href : null;
  } catch { return null; }
}
export function leerCancion(raw: unknown, ahora = Date.now()): Cancion | null {
  const t = raw as any;
  if (!t || !Number.isSafeInteger(t.id) || t.id <= 0) return null;
  const titulo = texto(t.title), artista = texto(t.artist?.name);
  if (!titulo || !artista) return null;
  return {
    id: t.id, titulo, artista,
    portada: urlDeezer(t.album?.cover_medium), portadaGrande: urlDeezer(t.album?.cover_big),
    fragmento: urlDeezer(t.preview), obtenida: ahora,
  };
}
/** Resultados con fragmento, sin repetir la misma canción de discos distintos. */
export function leerResultados(raw: unknown, ahora = Date.now()): Cancion[] {
  const lista = (raw as any)?.data;
  if (!Array.isArray(lista)) return [];
  const vistas = new Set<string>();
  const out: Cancion[] = [];
  for (const x of lista) {
    const c = leerCancion(x, ahora);
    if (!c?.fragmento) continue;
    const k = `${normalizar(c.titulo)}|${normalizar(c.artista)}`;
    if (vistas.has(k)) continue;
    vistas.add(k);
    out.push(c);
  }
  return out;
}
export const normalizar = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Título propuesto para la bola: «Canción – Artista», dentro del máximo de caracteres. */
export function tituloBola(c: Pick<Cancion, 'titulo' | 'artista'>, max = 60): string {
  const entero = `${c.titulo} – ${c.artista}`;
  if (entero.length <= max) return entero;
  // Versiones largas: «Título (Remastered 2011)» → «Título».
  const corto = c.titulo.replace(/\s*[([].*$/, '').trim() || c.titulo;
  const t = `${corto} – ${c.artista}`;
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
}
/** ¿El título que escribió el invitado ya dice qué canción es? */
export function tituloCompleto(titulo: string, c: Pick<Cancion, 'titulo' | 'artista'>): boolean {
  const t = normalizar(titulo);
  const corto = normalizar(c.titulo.replace(/\s*[([].*$/, '')) || normalizar(c.titulo);
  return t.includes(corto) && t.includes(normalizar(c.artista));
}

// ---------- tramo ----------
const decima = (n: number) => Math.round(n * 10) / 10;
export const durTramo = (duracion: number, max: number) => decima(Math.min(duracion, max));
export function tramo(inicio: number, duracion: number, max: number): { inicio: number; fin: number } {
  const len = durTramo(duracion, max);
  const i = decima(Math.min(Math.max(0, inicio), Math.max(0, duracion - len)));
  // Redondear nunca debe pasar del final real del fragmento.
  return { inicio: i, fin: Math.min(decima(i + len), Math.floor(duracion * 10) / 10) };
}
export const inicioAleatorio = (duracion: number, max: number, rnd = Math.random) =>
  decima(rnd() * Math.max(0, duracion - durTramo(duracion, max)));

// ---------- peticiones ----------
// Código del iframe: carga el JSONP y devuelve los datos con postMessage.
const PUENTE = `<!doctype html><script>
addEventListener('message', function (e) {
  if (e.source !== parent) return;
  var id = e.data.id, cb = 'r' + id, s = document.createElement('script');
  function fin(m) { delete window[cb]; s.remove(); m.id = id; parent.postMessage(m, '*'); }
  window[cb] = function (d) { fin({ datos: d }); };
  s.onerror = function () { fin({ fallo: true }); };
  s.src = e.data.url + '&output=jsonp&callback=' + cb;
  document.head.appendChild(s);
});
parent.postMessage({ listo: true }, '*');
<\/script>`;

let puente: Promise<Window> | null = null;
let seq = 0;
const pendientes = new Map<number, (m: { datos?: unknown; fallo?: boolean }) => void>();

function abrirPuente(): Promise<Window> {
  return (puente ??= new Promise((ok) => {
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-scripts');
    f.setAttribute('aria-hidden', 'true');
    f.title = 'Deezer';
    f.style.display = 'none';
    f.srcdoc = PUENTE;
    addEventListener('message', (e) => {
      if (e.source !== f.contentWindow || !e.data) return;
      if (e.data.listo) { ok(f.contentWindow!); return; }
      pendientes.get(e.data.id)?.(e.data);
    });
    document.body.append(f);
  }));
}

let turno = 0;
/** Separa las peticiones para no superar la cuota. */
async function esperarTurno() {
  const ahora = Date.now();
  turno = Math.max(ahora, turno + ESPACIADO_MS);
  if (turno > ahora) await new Promise((r) => setTimeout(r, turno - ahora));
}

async function pedir(ruta: string, params: Record<string, string> = {}): Promise<any> {
  for (let intento = 0; ; intento++) {
    await esperarTurno();
    const w = await abrirPuente();
    const id = ++seq;
    const m = await new Promise<{ datos?: unknown; fallo?: boolean }>((ok) => {
      const t = setTimeout(() => ok({ fallo: true }), TIEMPO_MAX_MS);
      pendientes.set(id, (r) => { clearTimeout(t); ok(r); });
      w.postMessage({ id, url: `${API}${ruta}?${new URLSearchParams(params)}` }, '*');
    });
    pendientes.delete(id);
    if (m.fallo) throw new SinConexion('No hay conexión con Deezer.');
    const err = (m.datos as any)?.error;
    if (!err) return m.datos;
    // Código 4: demasiadas peticiones seguidas.
    if (err.code === 4 && intento < 2) { await new Promise((r) => setTimeout(r, 1500)); continue; }
    throw new DeezerError(texto(err.message) || 'Error de Deezer', Number(err.code) || null);
  }
}

export async function buscarCanciones(q: string): Promise<Cancion[]> {
  return leerResultados(await pedir('/search', { q, limit: '25' }));
}

const memoria = new Map<number, Promise<Cancion | null>>();
/** Datos de una canción con un enlace reciente al fragmento; null si ya no existe en Deezer.
 * Lanza SinConexion si no se puede consultar. */
export async function cancion(id: number): Promise<Cancion | null> {
  const previa = await memoria.get(id)?.catch(() => null);
  if (previa && Date.now() - previa.obtenida < ENLACE_MS) return previa;
  const p = pedir(`/track/${id}`).then((d) => leerCancion(d), (e) => {
    if (e instanceof DeezerError && e.code === 800) return null; // «no data»: no existe
    throw e;
  });
  memoria.set(id, p);
  return p;
}
