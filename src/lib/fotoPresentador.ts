// Procesamiento de la foto del presentador: detecta si la imagen trae fondo transparente
// (PNG/WebP recortado), recorta márgenes vacíos para que la cara llene el encuadre y conserva
// la transparencia al guardarla en el navegador.

export type RecorteFoto = 'silueta' | 'ovalo';

export interface CajaRecorte {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AnalisisTransparencia {
  tieneTransparencia: boolean;
  recorte: CajaRecorte;
}

/** Umbral mínimo de alfa para considerar un píxel parte de la silueta. */
const ALFA_SILUETA = 16;
/** Píxeles por debajo de este alfa cuentan como fondo transparente. */
const ALFA_FONDO = 245;
/** Fracción mínima de píxeles transparentes para tratar la foto como silueta sin fondo. */
const FRACCION_MIN_TRANSPARENTE = 0.02;

/**
 * Inspecciona un búfer RGBA para saber si la foto tiene fondo transparente real y calcular
 * el rectángulo ajustado de la silueta (con un pequeño margen del 3 % para no morder el pelo).
 */
export function analizarTransparencia(rgba: Uint8ClampedArray, width: number, height: number): AnalisisTransparencia {
  const full: CajaRecorte = { x: 0, y: 0, width, height };
  const total = width * height;
  if (width <= 0 || height <= 0 || rgba.length < total * 4) {
    return { tieneTransparencia: false, recorte: full };
  }

  let transparentes = 0;
  let minX = width, minY = height, maxX = -1, maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = rgba[(y * width + x) * 4 + 3];
      if (a < ALFA_FONDO) transparentes++;
      if (a > ALFA_SILUETA) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const tieneTransparencia = transparentes / total >= FRACCION_MIN_TRANSPARENTE && maxX >= minX && maxY >= minY;
  if (!tieneTransparencia) {
    return { tieneTransparencia: false, recorte: full };
  }

  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const pad = Math.round(Math.max(bw, bh) * 0.03);
  const x = Math.max(0, minX - pad);
  const y = Math.max(0, minY - pad);
  const x2 = Math.min(width, maxX + 1 + pad);
  const y2 = Math.min(height, maxY + 1 + pad);
  return {
    tieneTransparencia: true,
    recorte: { x, y, width: x2 - x, height: y2 - y },
  };
}

/** Indica si un data URL guardado corresponde a un formato capaz de llevar transparencia. */
export function esFotoConAlfa(dataUrl: string | null | undefined): boolean {
  return typeof dataUrl === 'string' && /^data:image\/(png|webp|svg\+xml)[;,]/i.test(dataUrl);
}

/**
 * Redimensiona y prepara una imagen subida por el usuario para `localStorage`:
 * - Si trae fondo transparente, recorta los márgenes vacíos y la guarda en WebP/PNG con alfa (`silueta`).
 * - Si es opaca, la guarda en JPEG ligero para recorte en óvalo (`ovalo`).
 */
export async function procesarFotoPresentador(
  file: Blob,
  opts: { maxDim?: number } = {},
): Promise<{ dataUrl: string; recorte: RecorteFoto }> {
  const maxDim = opts.maxDim ?? 480;
  let img: ImageBitmap | null = null;
  try {
    img = await createImageBitmap(file);
    // Análisis a como mucho 1024 px para que fotos muy grandes no frenen el navegador.
    const ka = Math.min(1, 1024 / Math.max(img.width, img.height));
    const aw = Math.max(1, Math.round(img.width * ka));
    const ah = Math.max(1, Math.round(img.height * ka));
    const probe = document.createElement('canvas');
    probe.width = aw;
    probe.height = ah;
    const pctx = probe.getContext('2d', { willReadFrequently: true })!;
    pctx.drawImage(img, 0, 0, aw, ah);
    const { tieneTransparencia, recorte } = analizarTransparencia(pctx.getImageData(0, 0, aw, ah).data, aw, ah);

    // Pasamos la caja recortada a coordenadas originales de la imagen.
    const sx = recorte.x / ka;
    const sy = recorte.y / ka;
    const sw = recorte.width / ka;
    const sh = recorte.height / ka;

    const k = Math.min(1, maxDim / Math.max(sw, sh));
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(sw * k));
    out.height = Math.max(1, Math.round(sh * k));
    out.getContext('2d')!.drawImage(img, sx, sy, sw, sh, 0, 0, out.width, out.height);

    if (tieneTransparencia) {
      const webp = out.toDataURL('image/webp', 0.9);
      const dataUrl = webp.startsWith('data:image/webp') ? webp : out.toDataURL('image/png');
      return { dataUrl, recorte: 'silueta' };
    }
    return { dataUrl: out.toDataURL('image/jpeg', 0.85), recorte: 'ovalo' };
  } finally {
    img?.close();
  }
}
