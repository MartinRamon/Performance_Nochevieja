// Configuración del presentador guardada en este navegador (la elige el banco de pruebas
// #/presentador y la usa el bombo). La foto va reducida a 512 px en JPEG (≈ 30–80 kB).
// Si se configura ElevenLabs, la clave queda solo en el localStorage del equipo de la TV.
import { AJUSTE_FOTO, type AjusteFoto, type Traje, type Variante } from '../components/Presentador.svelte';
import { ELEVEN_SPEED_DEFAULT, isElevenReady, type ElevenConfig, type ElevenModel } from './elevenlabs';
import { esFotoConAlfa } from './fotoPresentador';

export type ProveedorVoz = 'navegador' | 'elevenlabs';

export interface ConfigPresentador {
  variante: Variante;
  traje: Traje;
  foto: string | null;
  ajuste: AjusteFoto;
  voz: string | null;
  mudo: boolean;
  proveedor: ProveedorVoz;
  elevenKey: string;
  elevenVoiceId: string;
  elevenModel: ElevenModel;
  elevenStability: number;
  elevenSpeed: number;
}

const KEY = 'bingo:presentador';
export const CONFIG_INICIAL: ConfigPresentador = {
  variante: 'cartulina',
  traje: 'lentejuelas',
  foto: null,
  ajuste: { ...AJUSTE_FOTO },
  voz: null,
  mudo: false,
  proveedor: 'navegador',
  elevenKey: '',
  elevenVoiceId: '',
  elevenModel: 'eleven_flash_v2_5',
  elevenStability: 0.45,
  elevenSpeed: ELEVEN_SPEED_DEFAULT,
};

export function elevenConfigDe(c: Partial<ConfigPresentador> | null | undefined): ElevenConfig | null {
  if (!c || c.proveedor !== 'elevenlabs') return null;
  const candidate: ElevenConfig = {
    apiKey: c.elevenKey ?? '',
    voiceId: c.elevenVoiceId ?? '',
    model: c.elevenModel === 'eleven_multilingual_v2' ? 'eleven_multilingual_v2' : 'eleven_flash_v2_5',
    stability: typeof c.elevenStability === 'number' && Number.isFinite(c.elevenStability) ? c.elevenStability : 0.45,
    speed: typeof c.elevenSpeed === 'number' && Number.isFinite(c.elevenSpeed) ? c.elevenSpeed : ELEVEN_SPEED_DEFAULT,
  };
  return isElevenReady(candidate) ? candidate : null;
}

export function cargarConfig(): ConfigPresentador {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!c || typeof c !== 'object') return { ...CONFIG_INICIAL };
    const foto = typeof c.foto === 'string' && c.foto.startsWith('data:image/') ? c.foto : null;
    const recorte = c.ajuste?.recorte === 'silueta' || c.ajuste?.recorte === 'ovalo'
      ? c.ajuste.recorte
      : (esFotoConAlfa(foto) ? 'silueta' : 'ovalo');
    const ajusteRaw = c.ajuste ?? {};
    const anchoBoca = typeof ajusteRaw.anchoBoca === 'number' && Number.isFinite(ajusteRaw.anchoBoca)
      ? Math.max(0.16, Math.min(1, ajusteRaw.anchoBoca))
      : AJUSTE_FOTO.anchoBoca;
    const bocaX = typeof ajusteRaw.bocaX === 'number' && Number.isFinite(ajusteRaw.bocaX)
      ? Math.max(-45, Math.min(45, ajusteRaw.bocaX))
      : AJUSTE_FOTO.bocaX;
    return {
      variante: c.variante === 'foto' && !!foto ? 'foto' : 'cartulina',
      traje: c.traje === 'esmoquin' ? 'esmoquin' : 'lentejuelas',
      foto,
      ajuste: { ...AJUSTE_FOTO, ...ajusteRaw, recorte, anchoBoca, bocaX },
      voz: typeof c.voz === 'string' ? c.voz : null,
      mudo: !!c.mudo,
      proveedor: c.proveedor === 'elevenlabs' ? 'elevenlabs' : 'navegador',
      elevenKey: typeof c.elevenKey === 'string' ? c.elevenKey : '',
      elevenVoiceId: typeof c.elevenVoiceId === 'string' ? c.elevenVoiceId : '',
      elevenModel: c.elevenModel === 'eleven_multilingual_v2' ? 'eleven_multilingual_v2' : 'eleven_flash_v2_5',
      elevenStability: typeof c.elevenStability === 'number' && Number.isFinite(c.elevenStability)
        ? Math.max(0, Math.min(1, c.elevenStability))
        : 0.45,
      elevenSpeed: typeof c.elevenSpeed === 'number' && Number.isFinite(c.elevenSpeed)
        ? Math.max(0.7, Math.min(1.15, c.elevenSpeed))
        : ELEVEN_SPEED_DEFAULT,
    };
  } catch {
    return { ...CONFIG_INICIAL };
  }
}

export function guardarConfig(c: ConfigPresentador) {
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* sin espacio: se queda en memoria */ }
}
