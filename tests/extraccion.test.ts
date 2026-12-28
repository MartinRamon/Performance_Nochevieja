import { describe, expect, it } from 'vitest';
import { dentroDe } from '../src/lib/extraccion';
import type { Item } from '../src/lib/types';

const li = (item: Partial<Item>, mediaUrl: string | null = null, thumbUrl: string | null = null) => ({ item: item as Item, mediaUrl, thumbUrl });

describe('lo que enseña la bola antes de abrirse', () => {
  it('foto y vídeo: su miniatura', () => {
    expect(dentroDe(li({ kind: 'image' }, 'grande.jpg', 'mini.jpg'))).toEqual({ tipo: 'imagen', url: 'mini.jpg' });
    expect(dentroDe(li({ kind: 'image' }, 'grande.jpg'))).toEqual({ tipo: 'imagen', url: 'grande.jpg' });
    expect(dentroDe(li({ kind: 'video' }, 'clip.mp4', 'fotograma.jpg'))).toEqual({ tipo: 'imagen', url: 'fotograma.jpg' });
    expect(dentroDe(li({ kind: 'video' }, 'clip.mp4'))).toEqual({ tipo: 'video' });
  });
  it('canción o audio: un vinilo, nunca la portada (es la respuesta)', () => {
    const d = dentroDe(li({ kind: 'audio', deezer_id: 7 }, null, 'portada.jpg'));
    expect(d).toEqual({ tipo: 'vinilo' });
    expect(JSON.stringify(d)).not.toContain('portada');
  });
  it('texto: unas comillas, sin adelantar la frase', () => {
    expect(dentroDe(li({ kind: 'text', text_content: 'Secreto' }))).toEqual({ tipo: 'texto' });
  });
  it('sin contenido o con la imagen sin descargar, la bola no gira', () => {
    expect(dentroDe(null)).toBeNull();
    expect(dentroDe(li({ kind: 'image' }))).toBeNull();
  });
});
