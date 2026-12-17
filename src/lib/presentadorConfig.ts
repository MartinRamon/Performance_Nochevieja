// Configuración del presentador guardada en este navegador (la elige el banco de pruebas
// #/presentador y la usa el bombo). La foto va reducida a 512 px en JPEG (≈ 30–80 kB).
import { AJUSTE_FOTO, type AjusteFoto, type Traje, type Variante } from '../components/Presentador.svelte';

export interface ConfigPresentador {
  variante: Variante;
  traje: Traje;
  foto: string | null;
  ajuste: AjusteFoto;
  voz: string | null;
  mudo: boolean;
}

const KEY = 'bingo:presentador';
export const CONFIG_INICIAL: ConfigPresentador = { variante: 'cartulina', traje: 'lentejuelas', foto: null, ajuste: { ...AJUSTE_FOTO }, voz: null, mudo: false };

export function cargarConfig(): ConfigPresentador {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!c || typeof c !== 'object') return { ...CONFIG_INICIAL };
    return {
      variante: c.variante === 'foto' && typeof c.foto === 'string' ? 'foto' : 'cartulina',
      traje: c.traje === 'esmoquin' ? 'esmoquin' : 'lentejuelas',
      foto: typeof c.foto === 'string' && c.foto.startsWith('data:image/') ? c.foto : null,
      ajuste: { ...AJUSTE_FOTO, ...(c.ajuste ?? {}) },
      voz: typeof c.voz === 'string' ? c.voz : null,
      mudo: !!c.mudo,
    };
  } catch {
    return { ...CONFIG_INICIAL };
  }
}

export function guardarConfig(c: ConfigPresentador) {
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* sin espacio: se queda en memoria */ }
}
