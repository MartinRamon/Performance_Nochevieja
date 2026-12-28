import { describe, expect, it } from 'vitest';
import { fillEmptyTitles, partitionBatchFiles } from '../src/lib/batch';

const fakeFile = (name: string, type: string, size = 1024) => {
  const f = new File(['x'], name, { type });
  Object.defineProperty(f, 'size', { value: size });
  return f;
};

describe('batch (subida por lotes)', () => {
  it('separa ficheros válidos, rechaza formatos/tamaños y respeta el límite de lote', () => {
    const files = [
      fakeFile('a.jpg', 'image/jpeg', 500_000),
      fakeFile('b.mp4', 'video/mp4', 2_000_000),
      fakeFile('doc.pdf', 'application/pdf', 1000),
      fakeFile('gigante.mp4', 'video/mp4', 80_000_000),
      fakeFile('c.png', 'image/png', 100_000),
      fakeFile('d.png', 'image/png', 100_000),
    ];
    const r = partitionBatchFiles(files, 1, 50_000_000, 4);
    expect(r.accepted.map((x) => [x.file.name, x.kind])).toEqual([
      ['a.jpg', 'image'],
      ['b.mp4', 'video'],
      ['c.png', 'image'],
    ]);
    expect(r.rejected.map((x) => x.name)).toEqual(['doc.pdf', 'gigante.mp4']);
    expect(r.truncated).toBe(1);
  });

  it('rellena solo los títulos vacíos respetando los ya escritos y el máximo de caracteres', () => {
    expect(fillEmptyTitles(['', 'Ya escrito', ''], 'Cena de empresa')).toEqual([
      'Cena de empresa (1)',
      'Ya escrito',
      'Cena de empresa (2)',
    ]);
    expect(fillEmptyTitles(['Uno', ''], 'Solo este')).toEqual(['Uno', 'Solo este']);
    const largo = fillEmptyTitles(['', ''], 'A'.repeat(60), 60);
    expect(largo[0].length).toBeLessThanOrEqual(60);
    expect(largo[0].endsWith(' (1)')).toBe(true);
  });
});
