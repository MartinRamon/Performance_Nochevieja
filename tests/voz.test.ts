import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decir } from '../src/lib/voz';
import { duracion, visemas, type Visema } from '../src/lib/presentador';

/** Síntesis falsa: responde a `speak` con el error indicado (como Chrome sin voces: «synthesis-failed»). */
function instalarSintesis(error: string | null) {
  class Utt { text: string; voice = null; lang = ''; rate = 1; pitch = 1; onstart?: () => void; onend?: () => void; onerror?: (e: { error: string }) => void; onboundary?: () => void; constructor(t: string) { this.text = t; } }
  const synth = {
    speaking: false,
    getVoices: () => [],
    cancel: vi.fn(),
    speak: (u: Utt) => { if (error) queueMicrotask(() => u.onerror?.({ error })); },
  };
  vi.stubGlobal('SpeechSynthesisUtterance', Utt);
  vi.stubGlobal('speechSynthesis', synth);
  return synth;
}

describe('decir', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('si la voz falla, la frase sigue sin sonido el tiempo calculado', async () => {
    instalarSintesis('synthesis-failed');
    const bocas: Visema[] = [];
    const fin = vi.fn();
    decir('¡El 75! Ha salido el setenta y cinco.', { onVisema: (v) => bocas.push(v), onFin: fin });
    await vi.advanceTimersByTimeAsync(50);
    expect(fin).not.toHaveBeenCalled();
    const total = duracion(visemas('¡El 75! Ha salido el setenta y cinco.')) / 1.05;
    await vi.advanceTimersByTimeAsync(total * 0.5);
    expect(fin).not.toHaveBeenCalled();
    expect(new Set(bocas).size).toBeGreaterThan(2); // la boca se mueve
    await vi.advanceTimersByTimeAsync(total);
    expect(fin).toHaveBeenCalledTimes(1);
  });

  it('si la cortamos (otra frase), termina en el acto', async () => {
    instalarSintesis('interrupted');
    const fin = vi.fn();
    decir('Una frase larga que no llega a decirse entera.', { onVisema: () => {}, onFin: fin });
    await vi.advanceTimersByTimeAsync(10);
    expect(fin).toHaveBeenCalledTimes(1);
  });
});
