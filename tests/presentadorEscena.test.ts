import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Actor } from '../src/lib/actuacion';
import { Escena } from '../src/lib/presentadorEscena';
import { varsBola } from '../src/lib/presentador';

describe('Escena (evita cortes a mitad de frase)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('no interrumpe una frase en curso por otra de igual prioridad, pero sí por una más urgente', () => {
    const dichas: (string | null)[] = [];
    const escena = new Escena(new Actor({ calma: true }), () => ({ mudo: true }), (t) => dichas.push(t));

    const primera = escena.frase('bola', varsBola(15), { prioridad: 1 });
    expect(primera).toBeTruthy();
    expect(escena.hablando).toBe(true);

    // Un comentario de la misma prioridad (antesClip, aUna, otra bola…) no la pisa.
    expect(escena.frase('antesClip', {}, { prioridad: 1 })).toBeNull();
    expect(escena.frase('aUna', { k: 3 }, { prioridad: 1 })).toBeNull();
    expect(dichas.at(-1)).toBe(primera);

    // Un canto (prioridad 2) sí tiene derecho a interrumpir.
    const urgente = escena.frase('canto', { nombre: 'Marta' }, { prioridad: 2 });
    expect(urgente).toBeTruthy();
    expect(dichas.at(-1)).toBe(urgente);

    escena.destruir();
  });

  it('cuandoCalle espera a que acabe la frase actual y se ejecuta al instante si está en silencio', () => {
    const escena = new Escena(new Actor({ calma: true }), () => ({ mudo: true }), () => {});
    const inmediato = vi.fn();
    escena.cuandoCalle(inmediato);
    expect(inmediato).toHaveBeenCalledTimes(1);

    escena.frase('bola', varsBola(1), { prioridad: 1 });
    const alTerminar = vi.fn();
    escena.cuandoCalle(alTerminar);
    expect(alTerminar).not.toHaveBeenCalled();

    vi.advanceTimersByTime(10_000);
    expect(escena.hablando).toBe(false);
    expect(alTerminar).toHaveBeenCalledTimes(1);

    escena.destruir();
  });
});
