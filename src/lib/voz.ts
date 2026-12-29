// Voz del presentador y movimiento de la boca.
//
// Soporta dos modos:
//  1. ElevenLabs (voz clonada / realista): MP3 servido desde caché local (IndexedDB) o por
//     API, con la boca sincronizada al volumen real del audio (`bocaDeAudio`) a ~12 fps.
//     Si falla la red o la cuota, cae automáticamente a la voz del navegador.
//  2. Síntesis del navegador (Web Speech) como opción gratuita local y respaldo:
//     - Las voces remotas de Chrome («Google …») no emiten eventos `boundary` y en Windows
//       pueden no emitir `end`; las voces locales (Microsoft Helena/Pablo) sí.
//     - Chrome exige interacción previa del usuario para hablar (botón «¡Comenzar!»).
import { isElevenReady, sintetizarEleven, type ElevenConfig } from './elevenlabs';
import { duracion, visemaPorVolumen, visemas, type Visema } from './presentador';

const RELLENO: Visema[] = ['E', 'X', 'A', 'M', 'O', 'X'];

export function vocesEs(): SpeechSynthesisVoice[] {
  if (typeof speechSynthesis === 'undefined') return [];
  return speechSynthesis.getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith('es'))
    .sort((a, b) => Number(b.localService) - Number(a.localService) || Number(b.lang === 'es-ES') - Number(a.lang === 'es-ES'));
}

export interface OpcionesVoz {
  /** Nombre de la voz del navegador (de `vocesEs`); si no está, la primera local en español. */
  voz?: string | null;
  /** Configuración activa de ElevenLabs (si está lista y no está mudo, se usa con prioridad). */
  eleven?: ElevenConfig | null;
  /** Sin sonido: la boca se mueve igual (útil sin voz o para probar). */
  mudo?: boolean;
  rate?: number;
  pitch?: number;
  onVisema: (v: Visema) => void;
  onFin?: () => void;
}

/** Reproductor único reutilizable para ElevenLabs (evita recrear MediaElementAudioSourceNode). */
let elAudio: HTMLAudioElement | null = null;
function reproductorEleven(): HTMLAudioElement {
  if (!elAudio) {
    elAudio = new Audio();
    elAudio.preload = 'auto';
  }
  return elAudio;
}

function decirNavegador(texto: string, o: OpcionesVoz): () => void {
  const pasos = visemas(texto);
  const rate = o.rate ?? 0.88;
  let k = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let done = false;
  let sinVoz = false;
  const total = duracion(pasos) / rate;

  const fin = () => {
    if (done) return;
    done = true;
    if (timer) clearTimeout(timer);
    clearTimeout(tope);
    o.onVisema('X');
    o.onFin?.();
  };
  const step = () => {
    if (done) return;
    if (k >= pasos.length) {
      // La voz va más lenta que lo calculado: la boca sigue hablando hasta que calle.
      if (o.mudo || sinVoz || !speaking()) fin();
      else { o.onVisema(RELLENO[k++ % RELLENO.length]); timer = setTimeout(step, 120); }
      return;
    }
    const p = pasos[k++];
    o.onVisema(p.v);
    timer = setTimeout(step, p.ms / rate);
  };
  // Tope: si la voz no avisa del final, se da por terminada.
  const tope = setTimeout(fin, total * 1.8 + 1500);

  const synth = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;
  const speaking = () => !!synth?.speaking;
  if (o.mudo || !synth) {
    step();
  } else {
    const u = new SpeechSynthesisUtterance(texto);
    const voces = vocesEs();
    u.voice = voces.find((v) => v.name === o.voz) ?? voces[0] ?? null;
    u.lang = u.voice?.lang ?? 'es-ES';
    u.rate = rate;
    u.pitch = o.pitch ?? 1;
    u.onstart = () => { if (k === 0) step(); };
    u.onboundary = (e) => {
      // Resincroniza la boca con la palabra que está diciendo la voz.
      const j = pasos.findIndex((p) => p.i >= e.charIndex);
      if (j >= 0 && Math.abs(j - k) > 1) k = j;
    };
    u.onend = fin;
    // Si la voz falla (p. ej., el equipo no tiene voz en español: Chrome responde «synthesis-failed»
    // al instante), la frase sigue sin sonido: boca, gestos y bocadillo con el tiempo calculado.
    // Solo se corta si la interrumpimos nosotros (otra frase o callar).
    u.onerror = (e) => {
      if (e.error === 'interrupted' || e.error === 'canceled') fin();
      else { sinVoz = true; if (k === 0) step(); }
    };
    synth.cancel(); // una sola frase a la vez
    synth.speak(u);
    // Si `start` no llega (voz remota lenta), la boca arranca igual.
    timer = setTimeout(() => { if (k === 0) step(); }, 400);
  }
  return () => { if (!o.mudo) synth?.cancel(); fin(); };
}

function decirEleven(texto: string, cfg: ElevenConfig, o: OpcionesVoz): () => void {
  let cancelled = false;
  let done = false;
  let blobUrl: string | null = null;
  let pararBoca: (() => void) | null = null;
  let pararRespaldo: (() => void) | null = null;
  const ac = new AbortController();
  const el = reproductorEleven();

  const limpiarAudio = () => {
    pararBoca?.();
    pararBoca = null;
    el.onended = null;
    el.onerror = null;
    el.pause();
    if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = null; }
  };

  const fin = () => {
    if (done) return;
    done = true;
    clearTimeout(tope);
    limpiarAudio();
    o.onVisema('X');
    o.onFin?.();
  };

  const respaldo = () => {
    if (cancelled || done) return;
    clearTimeout(tope);
    limpiarAudio();
    pararRespaldo = decirNavegador(texto, { ...o, eleven: null });
  };

  // Tope defensivo por si el audio nunca termina.
  const tope = setTimeout(fin, Math.max(8000, duracion(visemas(texto)) * 2.4 + 4000));

  sintetizarEleven(texto, cfg, { signal: ac.signal })
    .then(async (blob) => {
      if (cancelled || done) return;
      blobUrl = URL.createObjectURL(blob);
      el.src = blobUrl;
      el.currentTime = 0;
      el.onended = fin;
      el.onerror = respaldo;
      try {
        pararBoca = bocaDeAudio(el, o.onVisema);
      } catch {
        // Si Web Audio falla, seguimos reproduciendo con animación por texto
        pararBoca = null;
      }
      await el.play();
    })
    .catch(() => {
      if (!cancelled && !done) respaldo();
    });

  return () => {
    cancelled = true;
    ac.abort();
    if (pararRespaldo) {
      pararRespaldo();
      pararRespaldo = null;
      done = true;
      clearTimeout(tope);
      return;
    }
    fin();
  };
}

/** Dice un texto moviendo la boca. Devuelve una función para cortarlo. */
export function decir(texto: string, o: OpcionesVoz): () => void {
  if (!o.mudo && typeof Audio !== 'undefined' && isElevenReady(o.eleven)) {
    return decirEleven(texto, o.eleven, o);
  }
  return decirNavegador(texto, o);
}

/**
 * Mueve la boca según el volumen de un audio o vídeo (voz grabada o ElevenLabs).
 * Un elemento solo puede conectarse a un AudioContext una vez: se reutiliza.
 */
const conectados = new WeakMap<HTMLMediaElement, AnalyserNode>();
let ctx: AudioContext | null = null;
export function bocaDeAudio(el: HTMLMediaElement, onVisema: (v: Visema) => void): () => void {
  ctx ??= new AudioContext();
  let an = conectados.get(el);
  if (!an) {
    an = ctx.createAnalyser();
    an.fftSize = 1024;
    const src = ctx.createMediaElementSource(el);
    src.connect(an);
    an.connect(ctx.destination);
    conectados.set(el, an);
  }
  ctx.resume().catch(() => {});
  const buf = new Float32Array(an.fftSize);
  let raf = 0, last = 0;
  const loop = (t: number) => {
    raf = requestAnimationFrame(loop);
    if (t - last < 80) return; // ~12 cambios por segundo, como la animación de recortables
    last = t;
    an!.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const x of buf) sum += x * x;
    onVisema(visemaPorVolumen(Math.sqrt(sum / buf.length)));
  };
  raf = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(raf); onVisema('X'); };
}
