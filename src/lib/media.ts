import type { ItemKind } from './types';

export const ACCEPT = 'image/*,video/*,audio/*';
export const THUMB_SIDE = 480;
export const IMAGE_MAX_SIDE = 1920;

export function kindOf(file: File): ItemKind | null {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('audio/')) return 'audio';
  // Algunos navegadores no informan el tipo: deducir por extensión.
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic'].includes(ext)) return 'image';
  if (['mp4', 'mov', 'webm', 'm4v'].includes(ext)) return 'video';
  if (['mp3', 'm4a', 'aac', 'ogg', 'wav', 'opus'].includes(ext)) return 'audio';
  return null;
}

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
  'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac',
  'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/webm': 'webm',
};
const MIME_BY_EXT: Record<string, string> = {
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', wav: 'audio/wav', opus: 'audio/ogg',
};

/** Tipo MIME admitido por el bucket y extensión para el fichero. */
export function normalizeMime(file: File): { mime: string; ext: string } | null {
  let mime = file.type;
  if (!EXT_BY_MIME[mime]) {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    mime = MIME_BY_EXT[ext] ?? '';
  }
  const ext = EXT_BY_MIME[mime];
  return ext ? { mime, ext } : null;
}

async function decodeImage(src: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(src, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(src);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function drawScaled(source: CanvasImageSource, w: number, h: number, maxSide: number): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo codificar la imagen'))), 'image/jpeg', quality));
}

/** Redimensiona la imagen (máx. 1920 px) y genera miniatura (480 px), ambas JPEG.
 * Los GIF se conservan tal cual para mantener la animación. */
export async function processImage(file: File): Promise<{ main: Blob; mainMime: string; mainExt: string; thumb: Blob }> {
  let bmp: ImageBitmap | HTMLImageElement;
  try {
    bmp = await decodeImage(file);
  } catch {
    throw new Error('Este navegador no puede leer la imagen (¿formato HEIC?). Prueba a exportarla como JPG.');
  }
  const w = 'naturalWidth' in bmp ? bmp.naturalWidth : bmp.width;
  const h = 'naturalHeight' in bmp ? bmp.naturalHeight : bmp.height;
  const thumb = await toBlob(drawScaled(bmp, w, h, THUMB_SIDE), 0.8);
  if (file.type === 'image/gif') return { main: file, mainMime: 'image/gif', mainExt: 'gif', thumb };
  const main = await toBlob(drawScaled(bmp, w, h, IMAGE_MAX_SIDE), 0.85);
  return { main, mainMime: 'image/jpeg', mainExt: 'jpg', thumb };
}

function waitEvent(el: HTMLMediaElement, ok: string, timeoutMs = 15000): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => { cleanup(); reject(new Error('Tiempo de espera agotado')); }, timeoutMs);
    const onOk = () => { cleanup(); resolve(); };
    const onErr = () => { cleanup(); reject(new Error('El navegador no puede reproducir este fichero')); };
    const cleanup = () => { clearTimeout(t); el.removeEventListener(ok, onOk); el.removeEventListener('error', onErr); };
    el.addEventListener(ok, onOk);
    el.addEventListener('error', onErr);
  });
}

/** Duración en segundos; lanza error si el navegador no puede decodificarlo
 * (en vídeo, también si sólo puede decodificar el audio). */
export async function probeDuration(url: string, kind: 'video' | 'audio'): Promise<number> {
  const el = document.createElement(kind);
  el.preload = 'metadata';
  el.muted = true;
  const p = waitEvent(el, 'loadedmetadata');
  el.src = url;
  await p;
  // Con un códec de vídeo no soportado (p. ej. HEVC en Chromium sin decodificador) el navegador
  // sigue cargando la pista de audio sin disparar 'error': sólo se detecta por videoWidth === 0.
  if (kind === 'video' && (el as HTMLVideoElement).videoWidth === 0) {
    el.removeAttribute('src');
    el.load();
    throw new Error('El navegador no puede decodificar la imagen de este vídeo');
  }
  let d = el.duration;
  if (!Number.isFinite(d)) {
    // Algunos WebM sin duración en cabecera: forzar cálculo.
    el.currentTime = 1e7;
    await waitEvent(el, 'seeked').catch(() => {});
    d = el.duration;
  }
  el.removeAttribute('src');
  el.load();
  return Number.isFinite(d) ? d : 0;
}

/** Fotograma del vídeo en `at` segundos como miniatura JPEG. */
export async function videoThumbnail(url: string, at: number): Promise<Blob> {
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  v.preload = 'auto';
  const meta = waitEvent(v, 'loadeddata');
  v.src = url;
  await meta;
  const seek = waitEvent(v, 'seeked');
  v.currentTime = Math.min(Math.max(0, at), Math.max(0, v.duration - 0.1));
  await seek;
  const blob = await toBlob(drawScaled(v, v.videoWidth, v.videoHeight, THUMB_SIDE), 0.8);
  v.removeAttribute('src');
  v.load();
  return blob;
}

/** Comprueba que el fichero se puede reproducir en ESTE navegador (pantalla anfitrión). */
export async function canPlay(url: string, kind: 'video' | 'audio'): Promise<boolean> {
  const el = document.createElement(kind);
  el.preload = 'auto';
  el.muted = true;
  const p = waitEvent(el, 'canplay', 20000);
  el.src = url;
  try {
    await p;
    if (kind === 'video' && (el as HTMLVideoElement).videoWidth === 0) return false;
    return true;
  } catch {
    return false;
  } finally {
    el.removeAttribute('src');
    el.load();
  }
}

export function formatBytes(n: number): string {
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function formatSeconds(s: number): string {
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}
