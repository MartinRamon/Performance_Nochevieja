// Une guion, voz y actor: elige la frase, la dice (o la muestra sin sonido), mueve la boca y
// lanza los gestos del habla. Lo usan el bombo y la página de pruebas del presentador.

import type { Actor, Punto } from './actuacion';
import type { ElevenConfig } from './elevenlabs';
import { Guion, type Disparador, type Gesto, type Vars } from './presentador';
import { elevenConfigDe, type ConfigPresentador } from './presentadorConfig';
import { decir } from './voz';

const RATE = 1.05;
/** Tiempo que el bocadillo sigue a la vista cuando el presentador calla. */
const BOCADILLO_MS = 1800;

export type OpcionesVozEscena = Partial<ConfigPresentador> & { eleven?: ElevenConfig | null };

export class Escena {
  private cortar: (() => void) | null = null;
  private prioridad = 0;
  private bocadillo: ReturnType<typeof setTimeout> | undefined;

  constructor(
    readonly actor: Actor,
    private opciones: () => OpcionesVozEscena,
    private onDice: (texto: string | null) => void,
    readonly guion = new Guion(),
  ) {}

  /**
   * Dice una frase del guion. Una frase no corta a otra de más prioridad (celebraciones > avisos > bolas).
   * `numero` y `nombre`: a dónde señalar al decir el número de la bola o el nombre de la persona.
   */
  frase(on: Disparador, v: Vars = {}, o: { prioridad?: number; numero?: Punto; nombre?: Punto } = {}): string | null {
    const prioridad = o.prioridad ?? 1;
    if (prioridad < this.prioridad) return null;
    const r = this.guion.elegir(on, v);
    if (!r) return null;
    this.decir(r.texto, r.gesto, { prioridad, numero: o.numero, nombre: v.nombre && o.nombre ? { texto: v.nombre, punto: o.nombre } : undefined });
    return r.texto;
  }

  /** Dice un texto libre. */
  decir(texto: string, gesto: Gesto = 'habla', o: { prioridad?: number; numero?: Punto; nombre?: { texto: string; punto?: Punto } } = {}) {
    this.cortar?.();
    clearTimeout(this.bocadillo);
    this.prioridad = o.prioridad ?? 1;
    this.onDice(texto);
    this.actor.hablar(texto, { gesto, rate: RATE, numero: o.numero, nombre: o.nombre });
    const op = this.opciones();
    this.cortar = decir(texto, {
      voz: op.voz,
      eleven: op.eleven ?? elevenConfigDe(op),
      mudo: op.mudo,
      rate: RATE,
      onVisema: (b) => (this.actor.boca = b),
      onFin: () => {
        this.cortar = null;
        this.prioridad = 0;
        this.actor.finHabla();
        this.bocadillo = setTimeout(() => { if (!this.cortar) this.onDice(null); }, BOCADILLO_MS);
      },
    });
  }

  get hablando() { return !!this.cortar; }

  /** Calla (p. ej., antes de un vídeo o audio: el contenido manda). */
  callar() {
    this.cortar?.();
    clearTimeout(this.bocadillo);
    this.onDice(null);
  }

  destruir() { this.callar(); }
}
