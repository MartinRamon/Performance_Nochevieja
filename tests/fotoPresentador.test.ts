import { describe, expect, it } from 'vitest';
import { analizarTransparencia, esFotoConAlfa, geometriaMandibula } from '../src/lib/fotoPresentador';

function crearRgba(w: number, h: number, fill: (x: number, y: number) => number): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      buf[i] = 200;
      buf[i + 1] = 150;
      buf[i + 2] = 120;
      buf[i + 3] = fill(x, y);
    }
  }
  return buf;
}

describe('fotoPresentador', () => {
  it('detecta imágenes completamente opacas como sin transparencia', () => {
    const rgba = crearRgba(40, 40, () => 255);
    const r = analizarTransparencia(rgba, 40, 40);
    expect(r.tieneTransparencia).toBe(false);
    expect(r.recorte).toEqual({ x: 0, y: 0, width: 40, height: 40 });
  });

  it('detecta una silueta sin fondo y recorta automáticamente los márgenes transparentes', () => {
    const rgba = crearRgba(100, 100, (x, y) => (x >= 30 && x < 70 && y >= 20 && y < 80 ? 255 : 0));
    const r = analizarTransparencia(rgba, 100, 100);
    expect(r.tieneTransparencia).toBe(true);
    // Caja opaca 40×60 con margen del 3 % (≈2 px)
    expect(r.recorte.x).toBe(28);
    expect(r.recorte.y).toBe(18);
    expect(r.recorte.width).toBe(44);
    expect(r.recorte.height).toBe(64);
  });

  it('ignora píxeles transparentes aislados por debajo del 2 %', () => {
    const rgba = crearRgba(100, 100, (x, y) => (x === 0 && y === 0 ? 0 : 255));
    expect(analizarTransparencia(rgba, 100, 100).tieneTransparencia).toBe(false);
  });

  it('no falla con una imagen totalmente vacía (todo alfa 0)', () => {
    const rgba = crearRgba(20, 20, () => 0);
    const r = analizarTransparencia(rgba, 20, 20);
    expect(r.tieneTransparencia).toBe(false);
    expect(r.recorte).toEqual({ x: 0, y: 0, width: 20, height: 20 });
  });

  it('identifica formatos con canal alfa en data URLs', () => {
    expect(esFotoConAlfa('data:image/png;base64,abc')).toBe(true);
    expect(esFotoConAlfa('data:image/webp;base64,abc')).toBe(true);
    expect(esFotoConAlfa('data:image/svg+xml;utf8,<svg/>')).toBe(true);
    expect(esFotoConAlfa('data:image/jpeg;base64,abc')).toBe(false);
    expect(esFotoConAlfa(null)).toBe(false);
  });

  it('calcula el corte de mandíbula estrechado a la boca y deja los laterales fijos', () => {
    const box = { x: 14, w: 172, cx: 100 };
    const estrecha = geometriaMandibula(box, 120, 0.3, 4);
    expect(estrecha.completo).toBe(false);
    expect(estrecha.cx).toBe(104);
    expect(estrecha.der - estrecha.izq).toBeCloseTo(172 * 0.3, 4);
    expect(estrecha.pathFija).toContain('V 320');
    expect(estrecha.pathFija).toContain(`H ${estrecha.izq}`);
    expect(estrecha.pathFija).toContain(`H ${estrecha.der}`);

    const completa = geometriaMandibula(box, 120, 1, 0);
    expect(completa.completo).toBe(true);
    expect(completa.izq).toBe(-60);
    expect(completa.der).toBe(260);
    expect(completa.pathFija).not.toContain('V 320');
  });
});
