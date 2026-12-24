import { describe, expect, it } from 'vitest';
import {
  durTramo, inicioAleatorio, leerCancion, leerResultados, tituloBola, tituloCompleto, tramo, urlDeezer,
} from '../src/lib/deezer';

const CDN = 'https://cdnt-preview.dzcdn.net/api/1/1/x.mp3?hdnea=exp=1~hmac=2';
const raw = (over: object = {}) => ({
  id: 990761, title: 'Macarena', preview: CDN, artist: { name: 'Los Del Río' },
  album: { cover_medium: 'https://cdn-images.dzcdn.net/images/cover/a/250x250.jpg', cover_big: 'https://cdn-images.dzcdn.net/images/cover/a/500x500.jpg' },
  ...over,
});

describe('datos de Deezer', () => {
  it('lee una canción y descarta datos incompletos', () => {
    expect(leerCancion(raw(), 5)).toMatchObject({ id: 990761, titulo: 'Macarena', artista: 'Los Del Río', fragmento: CDN, obtenida: 5 });
    expect(leerCancion(raw({ preview: '' }))!.fragmento).toBeNull();
    for (const malo of [null, 'x', {}, raw({ id: '7' }), raw({ id: -1 }), raw({ title: ' ' }), raw({ artist: null })]) expect(leerCancion(malo)).toBeNull();
  });
  it('solo acepta direcciones https de Deezer', () => {
    expect(urlDeezer(CDN)).toBe(CDN);
    for (const mala of ['http://cdnt-preview.dzcdn.net/a.mp3', 'https://dzcdn.net.malo.com/a.mp3', 'https://malodzcdn.net/a', 'javascript:alert(1)', '', null, 3]) expect(urlDeezer(mala)).toBeNull();
  });
  it('en los resultados quita las que no suenan y las repetidas', () => {
    const r = leerResultados({ data: [raw(), raw({ id: 2, title: 'MACARENA' }), raw({ id: 3, title: 'Otra' }), raw({ id: 4, title: 'Muda', preview: '' }), null] });
    expect(r.map((c) => c.id)).toEqual([990761, 3]);
    expect(leerResultados({ error: {} })).toEqual([]);
  });
});

describe('título de la bola', () => {
  it('cabe siempre en 60 caracteres', () => {
    expect(tituloBola({ titulo: 'Mi gran noche', artista: 'Raphael' })).toBe('Mi gran noche – Raphael');
    expect(tituloBola({ titulo: 'Bohemian Rhapsody (Remastered 2011) [Live at Wembley]', artista: 'Queen' })).toBe('Bohemian Rhapsody – Queen');
    expect(tituloBola({ titulo: 'x'.repeat(80), artista: 'Alguien' }).length).toBe(60);
    // Título que empieza por paréntesis: no se queda vacío.
    expect(tituloBola({ titulo: '(I Can\'t Get No) Satisfaction ' + 'y'.repeat(40), artista: 'The Rolling Stones' }).length).toBeLessThanOrEqual(60);
  });
  it('sabe si el título del invitado ya dice la canción', () => {
    const c = { titulo: 'Mi gran noche (Remastered)', artista: 'Raphael' };
    expect(tituloCompleto('mi gran noche - RAPHAEL', c)).toBe(true);
    expect(tituloCompleto('La que canta siempre el abuelo', c)).toBe(false);
  });
});

describe('tramo de 20 s', () => {
  it('nunca se sale del fragmento', () => {
    expect(tramo(0, 29.988, 20)).toEqual({ inicio: 0, fin: 20 });
    expect(tramo(99, 29.988, 20)).toEqual({ inicio: 10, fin: 29.9 });
    expect(tramo(-3, 29.988, 20)).toEqual({ inicio: 0, fin: 20 });
    expect(tramo(4.27, 30, 20)).toEqual({ inicio: 4.3, fin: 24.3 });
    expect(tramo(5, 12, 20)).toEqual({ inicio: 0, fin: 12 }); // fragmento más corto que el máximo
    expect(durTramo(30, 45)).toBe(30);
  });
  it('el inicio aleatorio recorre todo el margen', () => {
    expect(inicioAleatorio(30, 20, () => 0)).toBe(0);
    expect(inicioAleatorio(30, 20, () => 0.999)).toBe(10);
    expect(inicioAleatorio(12, 20, () => 0.5)).toBe(0);
  });
});
