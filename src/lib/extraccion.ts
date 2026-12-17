// Puesta en escena de cada bola al salir del bombo: varios estilos de entrada que se alternan
// (73 extracciones por partida: si todas fueran iguales, cansarían) y cinemáticas propias para
// unos pocos números con apodo. Ver docs/IDEAS_FRONTEND.md §4.

/** Cómo llega la bola desde la boca del tubo al centro. */
export type Entrada = 'salto' | 'rueda' | 'zoom';
export const ENTRADAS: Entrada[] = ['salto', 'rueda', 'zoom'];

/** Números con cinemática propia (ilustración original, sin reproducir emisiones de TV). */
export type Especial = 'uvas' | 'bonita' | 'patitos' | 'seVa' | 'llega' | 'nochevieja' | 'arribaAbajo' | 'abuelo';
export const ESPECIALES: Record<number, Especial> = {
  12: 'uvas', 15: 'bonita', 22: 'patitos', 26: 'seVa', 27: 'llega', 31: 'nochevieja', 69: 'arribaAbajo', 90: 'abuelo',
};

/** Tiempo que la bola se queda en el centro tras salir del tubo (ms). */
export const DURACION = { especial: 3400, conContenido: 1700, sinContenido: 1000 };

export function duracionSalida(n: number, conContenido: boolean): number {
  if (ESPECIALES[n]) return DURACION.especial;
  return conContenido ? DURACION.conContenido : DURACION.sinContenido;
}

/** Estilo de entrada para la próxima bola: al azar, sin repetir el anterior. */
export function siguienteEntrada(anterior: Entrada | null, rng: () => number = Math.random): Entrada {
  const opciones = ENTRADAS.filter((e) => e !== anterior);
  return opciones[Math.floor(rng() * opciones.length) % opciones.length];
}
