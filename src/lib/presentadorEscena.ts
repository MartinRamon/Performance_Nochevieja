// Une guion, voz y actor: elige la frase, la dice (o la muestra sin sonido), mueve la boca y
// lanza los gestos del habla. Lo usan el bombo y la página de pruebas del presentador.

import type { Actor, Punto } from './actuacion';
import type { ElevenConfig } from './elevenlabs';
import { Guion, type Disparador, type Gesto, type Vars } from './presentador';
import { elevenConfigDe, type ConfigPresentador } from './presentadorConfig';
import { decir } from './voz';

const RATE = 0.88;
/** Tiempo que el bocadillo sigue a la vista cuando el presentador calla. */
const BOCADILLO_MS = 2200;

export type OpcionesVozEscena = Partial<ConfigPresentador> & { eleven?: ElevenConfig | null };

export class Escena {
  private cortar: (() => void) | null = null;
  private prioridad = 0;
  private bocadillo: ReturnType<typeof setTimeout> | undefined;
  private esperas = new Set<() => void>();

  constructor(
    readonly actor: Actor,
    private opciones: () => OpcionesVozEscena,
    private onDice: (texto: string | null) => void,
    readonly guion = new Guion(),
  ) {}

  private avisarSilencio() {
    if (!this.esperas.size) return;
    const cbs = [...this.esperas];
    this.esperas.clear();
    for (const cb of cbs) cb();
  }

  /**
   * Dice una frase del guion. Mientras ya está hablando, solo una frase de prioridad
   * ESTRICTAMENTE superior (celebraciones > avisos > bolas) la interrumpe: así nunca se
   * atropella ni corta un chiste a mitad por otro comentario de la misma prioridad.
   */
  frase(on: Disparador, v: Vars = {}, o: { prioridad?: number; numero?: Punto; nombre?: Punto } = {}): string | null {
    const prioridad = o.prioridad ?? 1;
    if (this.hablando && prioridad <= this.prioridad) return null;
    const r = this.guion.elegir(on, v);
    if (!r) return null;
    this.decir(r.texto, r.gesto, { prioridad, numero: o.numero, nombre: v.nombre && o.nombre ? { texto: v.nombre, punto: o.nombre } : undefined });
    return r.texto;
  }

  /** Dice un texto libre. */
  decir(texto: string, gesto: Gesto = 'habla', o: { prioridad?: number; numero?: Punto; nombre?: { texto: string; punto?: Punto } } = {}) {
    const prev = this.cortar;
    this.cortar = null;
    prev?.();
    clearTimeout(this.bocadillo);
    this.prioridad = o.prioridad ?? 1;
    this.onDice(texto);
    this.actor.hablar(texto, { gesto, rate: RATE, numero: o.numero, nombre: o.nombre });
    const op = this.opciones();
    const cancel = decir(texto, {
      voz: op.voz,
      eleven: op.eleven ?? elevenConfigDe(op),
      mudo: op.mudo,
      rate: RATE,
      onVisema: (b) => (this.actor.boca = b),
      onFin: () => {
        if (this.cortar !== cancel) return;
        this.cortar = null;
        this.prioridad = 0;
        this.actor.finHabla();
        this.avisarSilencio();
        this.bocadillo = setTimeout(() => { if (!this.cortar) this.onDice(null); }, BOCADILLO_MS);
      },
    });
    this.cortar = cancel;
  }

  get hablando() { return !!this.cortar; }

  /** Ejecuta `cb` en cuanto termine la frase actual (o al momento si ya está callado). */
  cuandoCalle(cb: () => void): () => void {
    if (!this.hablando) { cb(); return () => {}; }
    this.esperas.add(cb);
    return () => { this.esperas.delete(cb); };
  }

  /** Calla (p. ej., antes de un vídeo o audio: el contenido manda). */
  callar() {
    const prev = this.cortar;
    this.cortar = null;
    this.prioridad = 0;
    prev?.();
    clearTimeout(this.bocadillo);
    this.onDice(null);
    this.avisarSilencio();
  }

  destruir() { this.callar(); }
}
