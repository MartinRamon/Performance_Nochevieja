import { describe, expect, it, vi } from 'vitest';
import { isTransientError, withRetry } from '../src/lib/backend/retry';

describe('retry (reintentos transitorios en subidas)', () => {
  it('distingue errores de red/5xx/429 de errores de validación o límite', () => {
    expect(isTransientError(new Error('Failed to fetch'))).toBe(true);
    expect(isTransientError({ message: 'Too Many Requests', status: 429 })).toBe(true);
    expect(isTransientError({ message: 'Bad Gateway', status: 502 })).toBe(true);
    expect(isTransientError({ message: 'Payload too large', status: 413 })).toBe(false);
    expect(isTransientError(new Error('Has alcanzado el máximo de 50 envíos'))).toBe(false);
    expect(isTransientError(new Error('Evento o código incorrecto'))).toBe(false);
  });

  it('reintenta fallos transitorios y devuelve el resultado cuando se recupera', async () => {
    let calls = 0;
    const sleep = vi.fn(async () => {});
    const res = await withRetry(async () => {
      calls++;
      if (calls < 3) throw new Error('Failed to fetch');
      return 'ok';
    }, [100, 200], sleep);
    expect(res).toBe('ok');
    expect(calls).toBe(3);
    expect(sleep).toHaveBeenNthCalledWith(1, 100);
    expect(sleep).toHaveBeenNthCalledWith(2, 200);
  });

  it('no reintenta errores permanentes', async () => {
    let calls = 0;
    const sleep = vi.fn(async () => {});
    await expect(withRetry(async () => {
      calls++;
      throw new Error('Has alcanzado el máximo de 50 envíos');
    }, [100, 200], sleep)).rejects.toThrow('máximo de 50');
    expect(calls).toBe(1);
    expect(sleep).not.toHaveBeenCalled();
  });
});
