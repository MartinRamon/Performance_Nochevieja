// Enrutado por hash (#/ruta): compatible con GitHub Pages sin configuración de servidor.
export const route = $state({ path: [] as string[], query: {} as Record<string, string> });

function safeDecode(s: string): string {
  try { return decodeURIComponent(s); } catch { return s; }
}

function parse() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [p, q = ''] = raw.split('?');
  route.path = p.split('/').filter(Boolean).map(safeDecode);
  route.query = Object.fromEntries(new URLSearchParams(q));
}
window.addEventListener('hashchange', parse);
parse();

export function href(parts: (string | number)[], query?: Record<string, string | number>): string {
  const q = query ? '?' + new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)])).toString() : '';
  return '#/' + parts.map((x) => encodeURIComponent(String(x))).join('/') + q;
}

/** URL absoluta para compartir/QR. */
export function absoluteUrl(hash: string): string {
  return location.origin + location.pathname + hash;
}

export function navigate(hash: string) {
  location.hash = hash;
}
