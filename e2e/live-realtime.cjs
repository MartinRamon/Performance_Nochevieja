// Comprueba el canal en tiempo real contra el proyecto de Supabase real (tras ejecutar
// supabase/schema.sql). No abre navegador: usa supabase-js desde Node (≥ 22, WebSocket nativo).
//
// Uso:
//   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_KEY=sb_publishable_... node e2e/live-realtime.cjs [slug]
// Opcional, para probar también la entrega TV ↔ móvil (no escribir la contraseña en ficheros):
//   ADMIN_EMAIL=... ADMIN_PASSWORD=... (en la misma línea)
//
// Efectos en el proyecto: crea un usuario anónimo por ejecución (sin datos) y gasta un inicio
// de sesión anónimo del límite por IP. No toca eventos, cartones ni contenido.
const { createClient } = require('@supabase/supabase-js');

const URL_ = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_KEY;
const SLUG = process.argv[2] || 'prueba-realtime';
if (!URL_ || !KEY) { console.error('Faltan SUPABASE_URL y SUPABASE_KEY'); process.exit(2); }

let failures = 0;
const check = (ok, msg) => { console.log(ok ? '· OK' : '· FALLO', msg); if (!ok) failures++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const client = () => createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } });

/** Intenta unirse a un canal privado; devuelve el estado final y el error, si lo hay. */
function join(sb, topic, onMsg) {
  return new Promise((resolve) => {
    const ch = sb.channel(topic, { config: { private: true } });
    if (onMsg) ch.on('broadcast', { event: '*' }, (m) => onMsg(m));
    const t = setTimeout(() => resolve({ ch, status: 'SIN_RESPUESTA' }), 10000);
    ch.subscribe((status, err) => {
      if (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        clearTimeout(t); resolve({ ch, status, err: err?.message });
      }
    });
  });
}
const httpSend = (sb, topic, event, payload) =>
  sb.channel(topic, { config: { private: true } }).httpSend(event, payload).then(() => 'aceptado', (e) => `rechazado (${e.message})`);

(async () => {
  // ---- Móvil: sesión anónima ----
  const phone = client();
  const anon = await phone.auth.signInAnonymously();
  check(!anon.error, `sesión anónima del móvil${anon.error ? `: ${anon.error.message}` : ''}`);
  if (anon.error) process.exit(1);
  await phone.realtime.setAuth();

  const received = [];
  const b = await join(phone, `bombo:${SLUG}`, (m) => received.push(m));
  check(b.status === 'SUBSCRIBED', `el móvil se une al canal del bombo (${b.status}${b.err ? `: ${b.err}` : ''})`);
  const s = await join(phone, `sala:${SLUG}`);
  check(s.status !== 'SUBSCRIBED', `el móvil NO puede escuchar la sala (${s.status})`);
  await phone.removeChannel(s.ch);
  const toSala = await httpSend(phone, `sala:${SLUG}`, 'hola', {});
  check(toSala === 'aceptado', `el móvil envía a la sala por REST: ${toSala}`);
  const toBombo = await httpSend(phone, `bombo:${SLUG}`, 'estado', { falso: true });
  check(toBombo !== 'aceptado', `el móvil NO puede publicar en el bombo: ${toBombo}`);

  // ---- TV (organizador) ----
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const tv = client();
    const login = await tv.auth.signInWithPassword({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
    check(!login.error, `sesión del organizador${login.error ? `: ${login.error.message}` : ''}`);
    if (!login.error) {
      await tv.realtime.setAuth();
      const salaMsgs = [];
      const ts = await join(tv, `sala:${SLUG}`, (m) => salaMsgs.push(m));
      check(ts.status === 'SUBSCRIBED', `la TV escucha la sala (${ts.status}${ts.err ? `: ${ts.err}` : ''})`);
      const tb = await join(tv, `bombo:${SLUG}`);
      check(tb.status === 'SUBSCRIBED', `la TV se une al canal del bombo (${tb.status})`);
      const estado = { v: 1, seed: 'prueba', game: new Date().toISOString(), drawn: [7, 15], line: [], bingo: [], phase: 'playing', at: Date.now() };
      const r = await tb.ch.send({ type: 'broadcast', event: 'estado', payload: estado });
      check(r === 'ok', `la TV publica el estado (${r})`);
      await httpSend(phone, `sala:${SLUG}`, 'canto', { card: 1, kind: 'linea' });
      await sleep(3000);
      check(received.some((m) => m.event === 'estado' && m.payload?.drawn?.join() === '7,15'), 'el móvil recibe el estado publicado por la TV');
      check(salaMsgs.some((m) => m.event === 'canto' && m.payload?.card === 1), 'la TV recibe el canto del móvil');
      await tv.removeAllChannels();
      await tv.auth.signOut();
    }
  } else {
    console.log('· (sin ADMIN_EMAIL/ADMIN_PASSWORD: no se prueba la entrega TV ↔ móvil)');
  }

  await phone.removeAllChannels();
  await phone.auth.signOut();
  console.log(failures ? `${failures} fallo(s)` : 'Todo correcto');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
