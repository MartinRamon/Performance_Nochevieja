import { describe, expect, it } from 'vitest';
import { sfx } from '../src/lib/sfx';

describe('sfx (motor de sonido Web Audio)', () => {
  it('es seguro sin AudioContext en entorno Node y respeta silencio', () => {
    sfx.setMuted(false);
    expect(sfx.muted).toBe(false);
    expect(() => {
      sfx.unlock();
      sfx.tick(3, false);
      sfx.tick(1, true);
      sfx.breakShot();
      sfx.pop(false);
      sfx.pop(true);
      sfx.portal();
      sfx.reveal();
      sfx.canto();
      sfx.linea();
      sfx.bingo();
      sfx.falsa();
      sfx.sobre();
      sfx.premio();
    }).not.toThrow();
    expect(sfx.toggle()).toBe(true);
    expect(sfx.muted).toBe(true);
    expect(sfx.toggle()).toBe(false);
  });
});
