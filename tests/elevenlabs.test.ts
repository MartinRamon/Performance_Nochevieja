import { describe, expect, it, vi } from 'vitest';
import { TOTAL_BALLS } from '../src/lib/cards';
import { cacheKeyEleven, frasesPrecarga, isElevenReady, listarVocesEleven, sintetizarEleven, type ElevenConfig } from '../src/lib/elevenlabs';

const cfg: ElevenConfig = {
  apiKey: 'sk_test_123',
  voiceId: 'voice_abc',
  model: 'eleven_flash_v2_5',
  stability: 0.45,
};

describe('elevenlabs', () => {
  it('valida la configuración mínima necesaria', () => {
    expect(isElevenReady(cfg)).toBe(true);
    expect(isElevenReady({ ...cfg, apiKey: '   ' })).toBe(false);
    expect(isElevenReady({ ...cfg, voiceId: '' })).toBe(false);
    expect(isElevenReady(null)).toBe(false);
  });

  it('normaliza la clave de caché por voz, modelo, velocidad y texto sin distinguir mayúsculas', () => {
    expect(cacheKeyEleven('v1', 'eleven_flash_v2_5', '  ¡El 15!  ')).toBe('tts:el:v1:eleven_flash_v2_5:86:¡el 15!');
    expect(cacheKeyEleven('v1', 'eleven_flash_v2_5', '¡El 15! La niña bonita.')).toBe(
      cacheKeyEleven('v1', 'eleven_flash_v2_5', '¡El 15! la niña bonita.'),
    );
    expect(cacheKeyEleven('v1', 'eleven_multilingual_v2', '¡El 15!')).not.toBe(
      cacheKeyEleven('v1', 'eleven_flash_v2_5', '¡El 15!'),
    );
    expect(cacheKeyEleven('v1', 'eleven_flash_v2_5', '¡El 15!', 0.8)).not.toBe(
      cacheKeyEleven('v1', 'eleven_flash_v2_5', '¡El 15!', 1.0),
    );
  });

  it('genera la lista de precarga con las 50 bolas y las frases fijas del guion', () => {
    const lista = frasesPrecarga();
    expect(lista.length).toBeGreaterThan(TOTAL_BALLS);
    expect(lista.some((t) => /quince/i.test(t) && /niña bonita/i.test(t))).toBe(true);
    expect(lista.some((t) => /cincuenta/i.test(t) && /chiste cuenta/i.test(t))).toBe(true);
    expect(lista.every((t) => !t.includes('{'))).toBe(true);
  });

  it('lista voces priorizando los clones propios', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      voices: [
        { voice_id: '2', name: 'Carlos', category: 'premade' },
        { voice_id: '1', name: 'Amigo Clonado', category: 'cloned' },
      ],
    }), { status: 200 })) as unknown as typeof fetch;

    const voces = await listarVocesEleven('sk_test', fetchMock);
    expect(voces.map((v) => v.name)).toEqual(['Amigo Clonado', 'Carlos']);
  });

  it('llama al endpoint TTS con la cabecera xi-api-key y devuelve el MP3', async () => {
    const audio = new Blob(['mp3-bytes'], { type: 'audio/mpeg' });
    const fetchMock = vi.fn(async () => new Response(audio, { status: 200 })) as unknown as typeof fetch;

    const blob = await sintetizarEleven('¡El 12! Las uvas.', cfg, { fetchImpl: fetchMock, useCache: false });
    expect(blob.size).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = (fetchMock as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(String(url)).toContain('/text-to-speech/voice_abc?output_format=mp3_44100_128');
    expect((init.headers as Record<string, string>)['xi-api-key']).toBe('sk_test_123');
    expect(JSON.parse(init.body).model_id).toBe('eleven_flash_v2_5');
  });

  it('informa con claridad ante clave inválida (401) o cuota agotada (429)', async () => {
    const f401 = vi.fn(async () => new Response('', { status: 401 })) as unknown as typeof fetch;
    const f429 = vi.fn(async () => new Response('', { status: 429 })) as unknown as typeof fetch;
    await expect(sintetizarEleven('Hola', cfg, { fetchImpl: f401, useCache: false })).rejects.toThrow('401');
    await expect(sintetizarEleven('Hola', cfg, { fetchImpl: f429, useCache: false })).rejects.toThrow('429');
  });
});
