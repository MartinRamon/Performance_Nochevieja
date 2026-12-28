// Reintento con espera exponencial para errores transitorios de red, 429 o 5xx en subidas por lotes.

const TRANSIENT_RE = /failed to fetch|network|load failed|timeout|timed out|abort|50[0234]|429|too many requests|rate limit|temporarily unavailable|connection/i;

export function isTransientError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const status = (err as { status?: unknown; statusCode?: unknown }).status
    ?? (err as { statusCode?: unknown }).statusCode;
  if (typeof status === 'number') {
    if (status === 429 || status === 408 || status >= 500) return true;
    if (status >= 400 && status < 500) return false;
  }
  const msg = err instanceof Error ? err.message : String((err as { message?: unknown }).message ?? '');
  return TRANSIENT_RE.test(msg);
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  delaysMs: readonly number[] = [600, 1500],
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i <= delaysMs.length; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i === delaysMs.length || !isTransientError(err)) throw err;
      await sleep(delaysMs[i]);
    }
  }
  throw lastErr;
}
