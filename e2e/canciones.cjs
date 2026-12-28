// Canciones de Deezer, de la subida al bombo, en modo demo.
// Uso: VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npm run build && node e2e/canciones.cjs
//   REAL=1  usa Deezer de verdad (comprueba también que su API sigue respondiendo igual).
//   Sin REAL, Deezer se simula y se prueban además los fallos de red y los enlaces caducados.
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'out');
const REAL = !!process.env.REAL;
const PORT = 4181;
// BASE: usar un servidor ya abierto (Vite solo admite uno por proyecto), p. ej. para lanzar varias pruebas a la vez.
const BASE = process.env.BASE || `http://localhost:${PORT}/`;
const SLUG = 'canciones-test';
fs.mkdirSync(OUT, { recursive: true });

const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function check(cond, msg) { if (!cond) throw new Error('FALLO: ' + msg); console.log('· OK', msg); }
async function hasta(f, ms = 8000) { for (const t = Date.now(); Date.now() - t < ms;) { const v = await f(); if (v) return v; await sleep(100); } return null; }

// ---------- Deezer simulado ----------
const CATALOGO = [[101, 'Mi gran noche', 'Raphael'], [102, 'Macarena', 'Los Del Río'], [103, 'Un año más', 'Mecano'], [104, 'Sin fragmento', 'Nadie']];
const red = { api: true, audio: true, espera: 0 };
const pedidas = [];
let nEnlace = 0;
const pista = ([id, title, name]) => ({
  id, title, artist: { name }, preview: id === 104 ? '' : `https://cdnt-preview.dzcdn.net/${id}.mp3?v=${++nEnlace}`,
  album: { cover_medium: `https://cdn-images.dzcdn.net/${id}/m.svg`, cover_big: `https://cdn-images.dzcdn.net/${id}/g.svg` },
});
async function simular(ctx) {
  const mp3 = path.join(OUT, 'fragmento.mp3');
  if (!fs.existsSync(mp3)) execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=30', '-c:a', 'libmp3lame', '-b:a', '128k', mp3]);
  const audio = fs.readFileSync(mp3);
  await ctx.route('https://api.deezer.com/**', (route) => {
    const u = new URL(route.request().url());
    pedidas.push(u.pathname + (u.searchParams.get('q') ? `?q=${u.searchParams.get('q')}` : ''));
    if (!red.api) return route.abort('internetdisconnected');
    const q = (u.searchParams.get('q') || '').toLowerCase();
    const t = CATALOGO.find((x) => u.pathname === `/track/${x[0]}`);
    const datos = u.pathname === '/search'
      ? { data: CATALOGO.filter((x) => `${x[1]} ${x[2]}`.toLowerCase().includes(q) || q === 'todo').map(pista) }
      : t ? pista(t) : { error: { type: 'DataException', message: 'no data', code: 800 } };
    route.fulfill({ contentType: 'application/javascript', body: `${u.searchParams.get('callback')}(${JSON.stringify(datos)})` });
  });
  await ctx.route('https://cdnt-preview.dzcdn.net/**', async (route) => {
    if (red.espera) await sleep(red.espera);
    if (!red.audio) return route.abort('internetdisconnected');
    const m = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range || '');
    const a = m ? +m[1] : 0, b = m && m[2] ? +m[2] : audio.length - 1;
    route.fulfill({ status: m ? 206 : 200, body: audio.subarray(a, b + 1), contentType: 'audio/mpeg',
      headers: { 'accept-ranges': 'bytes', ...(m ? { 'content-range': `bytes ${a}-${b}/${audio.length}` } : {}) } });
  });
  await ctx.route('https://cdn-images.dzcdn.net/**', (route) => {
    const id = +/\/(\d+)\//.exec(route.request().url())[1];
    route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="hsl(${id * 77} 70% 45%)"/><circle cx="5" cy="5" r="3" fill="#fff"/></svg>` });
  });
}

(async () => {
  const server = process.env.BASE ? null : spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  let listo = false;
  for (let i = 0; i < 75 && !listo; i++) { listo = await fetch(BASE).then(() => true, () => false); if (!listo) await sleep(200); }
  if (!listo) { console.error('El servidor de pruebas no arranca en', BASE); server?.kill(); process.exit(1); }
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 }, deviceScaleFactor: Number(process.env.SCALE || 1) });
  if (!REAL) await simular(ctx);
  // Guarda cada reproductor creado para poder ver qué suena.
  await ctx.addInitScript(() => {
    window.__sonido = null;
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { window.__sonido = this; return window.__mudo ? Promise.resolve() : play.call(this); };
  });
  ctx.on('page', (p) => {
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('dialog', (d) => d.accept());
  });
  const page = await ctx.newPage();
  const shot = (p, n) => p.screenshot({ path: path.join(OUT, `canciones-${REAL ? 'real-' : ''}${n}.png`) });
  const suena = (p) => p.evaluate(() => window.__sonido && !window.__sonido.paused ? { t: window.__sonido.currentTime, src: window.__sonido.src } : null);

  try {
    await page.goto(BASE + '#/admin');
    await page.fill('#nn', 'Canciones'); await page.fill('#ns', SLUG);
    await page.click('text=Crear');
    await page.waitForURL(/config/);
    for (const [id, v] of [['countdownSeconds', 1], ['revealSeconds', 4], ['numberSeconds', 2]]) await page.fill('#' + id, String(v));
    await page.click('button:has-text("Guardar")');
    await page.waitForSelector('text=Guardado.');
    const enlace = await page.inputValue('input[aria-label="Enlace de subida"]');

    // ---- Subida ----
    const movil = await ctx.newPage();
    await movil.setViewportSize({ width: 390, height: 844 });
    await movil.goto(enlace);
    await movil.fill('#name', 'Ana');
    await movil.click('button:has-text("Canción")');
    const buscar = async (t) => {
      await movil.fill('input[type=search]', t);
      await movil.waitForSelector('.estado:has-text("Buscando")');
      await movil.waitForSelector('.estado:not(:has-text("Buscando"))', { state: 'attached', timeout: 10000 });
      await movil.waitForSelector('.lista li');
    };
    await buscar(REAL ? 'raphael' : 'todo');
    const n = await movil.locator('.lista li').count();
    check(REAL ? n >= 5 : n === 3, `el buscador muestra ${n} canciones${REAL ? '' : ' (descarta la que no tiene fragmento)'}`);
    await movil.locator('.lista .escuchar').first().click();
    check(await hasta(() => suena(movil)), 'se puede escuchar una canción desde la lista');
    await sleep(500); await shot(movil, '1-buscador');
    await movil.locator('.lista .escuchar').first().click();
    check(!(await suena(movil)), 'y pararla');

    if (!REAL) {
      red.espera = 1500;
      await movil.locator('.lista .escuchar').nth(1).click(); await sleep(300);
      await movil.locator('.lista .escuchar').nth(1).click(); await sleep(1800);
      check(!(await suena(movil)) && await movil.locator('.lista li.activa').count() === 0, 'si aún está cargando, volver a pulsar la cancela');
      red.espera = 0;
    }

    if (REAL) await buscar('raphael mi gran noche');
    await movil.locator('.lista .cual').first().click();
    await movil.waitForSelector('.elegida');
    const s0 = await hasta(() => suena(movil));
    check(s0 && s0.t < 3, 'al elegirla suena el tramo desde el principio');
    const propuesto = await movil.inputValue('#title');
    check(REAL ? /gran noche.* – raphael/i.test(propuesto) : propuesto === 'Mi gran noche – Raphael', `propone el título «${propuesto}»`);
    const rango = movil.locator('.pista input');
    await sleep(700);
    check(Math.abs(Number(await rango.getAttribute('max')) - 10) < 0.11, 'deja mover el inicio 10 s (20 de 30)');
    // Arrastrar la ventana hasta el final
    const caja = await rango.boundingBox();
    await movil.mouse.move(caja.x + 60, caja.y + 20); await movil.mouse.down();
    await movil.mouse.move(caja.x + caja.width * 0.5, caja.y + 20, { steps: 6 }); await movil.mouse.up();
    const ini = Number(await rango.inputValue());
    check(ini > 3, `al arrastrar cambia el inicio (${ini} s)`);
    const s1 = await hasta(async () => { const s = await suena(movil); return s && s.t >= ini - 0.2 ? s : null; });
    check(s1 && s1.t < ini + 3, 'y se escucha desde el nuevo inicio');
    await sleep(600); await shot(movil, '2-tramo');
    await movil.click('button:has-text("Aleatorio")');
    const az = Number(await rango.inputValue());
    check(az >= 0 && az <= 10, `«Aleatorio» elige un inicio (${az} s)`);
    await movil.click('button:has-text("Desde el principio")');
    check(Number(await rango.inputValue()) === 0, '«Desde el principio» vuelve a 0');
    await rango.focus(); for (let i = 0; i < 50; i++) await movil.keyboard.press('ArrowRight');
    check(Number(await rango.inputValue()) === 5, 'también se mueve con el teclado (5 s)');
    if (!REAL) {
      // Lista abierta más de 15 min: el enlace guardado ya no sirve y se pide otro.
      await movil.evaluate(() => { const d = Date.now; Date.now = () => d() + 11 * 60_000; });
      const antes = pedidas.length;
      await movil.click('.atajos button:first-child'); if (!(await hasta(() => suena(movil), 1500))) await movil.click('.atajos button:first-child');
      check(await hasta(() => suena(movil)) && pedidas.slice(antes).includes('/track/101'), 'con el enlace caducado pide otro y suena');
    }
    await movil.click('button:has-text("Enviar")');
    await movil.waitForSelector('text=Tus envíos (1)');
    await sleep(300);
    check(!(await suena(movil)) && await movil.locator('input[type=search]').count() === 1, 'al enviar deja de sonar y vuelve al buscador');
    await buscar('macarena');
    await movil.locator('.lista .cual').first().click();
    await movil.fill('#title', 'La que siempre baila la abuela');
    await movil.click('button:has-text("Enviar")');
    await movil.waitForSelector('text=Tus envíos (2)');
    await buscar(REAL ? 'mecano un año más' : 'mecano');
    await movil.locator('.lista .cual').first().click();
    await movil.click('button:has-text("Enviar")');
    await movil.waitForSelector('text=Tus envíos (3)');
    if (!REAL) {
      red.api = false;
      await movil.fill('input[type=search]', 'raphael');
      await movil.waitForSelector('text=No se ha podido buscar en Deezer');
      check(true, 'sin conexión el buscador lo explica');
      red.api = true;
    }

    // ---- Moderación ----
    await page.goto(BASE + `#/admin/${SLUG}/moderacion`);
    await page.waitForSelector('text=Pendientes (3)');
    await page.waitForSelector('button:has-text("Aprobar 3 reproducibles")', { timeout: 15000 });
    check(await page.locator('text=/Canción: .*Macarena/i').count() === 1, 'moderación muestra qué canción es cuando el título no lo dice');
    await page.locator('article.mod').first().locator('button[aria-label="Escuchar el recorte"]').click();
    const m = await hasta(async () => { const s = await suena(page); return s && s.t > 0 ? s : null; });
    check(m && m.t >= 4.9, `moderación reproduce el recorte (desde ${m && m.t.toFixed(1)} s)`);
    await sleep(500); await shot(page, '3-moderacion');
    await page.click('button:has-text("reproducibles")');
    await page.waitForSelector('text=Aprobados (3)');

    // ---- Cartones y partida: las tres canciones salen las primeras ----
    await page.goto(BASE + `#/admin/${SLUG}/cartones`);
    await page.fill('#nc', '6');
    await page.click('button:has-text("Generar cartones")');
    await page.waitForSelector('text=Cartones generados');
    await page.goto(BASE + `#/admin/${SLUG}/moderacion`);
    await page.click('button:has-text("Todos")');
    await page.waitForSelector('.ballchip');
    const bolas = await page.locator('article.mod').evaluateAll((l) => l.map((a) => ({ t: a.querySelector('input').value, n: Number(a.querySelector('.ballchip').textContent.replace(/\D/g, '')) })));
    const [b1, b2, b3] = ['gran noche', 'abuela', 'mecano'].map((k) => bolas.find((b) => b.t.toLowerCase().includes(k)).n);
    // Un jugador con personaje: la pantalla se prueba con su fila de personajes
    await movil.goto(BASE + `#/carton/${SLUG}`);
    await movil.fill('#pn', 'Luis'); await movil.click('.picker label:has-text("Cassalla del tomás")');
    await movil.click('button:has-text("Dame un cartón")');
    await movil.waitForSelector('.card .num');
    const bombo = await ctx.newPage();
    await bombo.setViewportSize({ width: 1920, height: 1080 });
    await bombo.goto(BASE + `#/bombo/${SLUG}`);
    await bombo.waitForSelector('button.start', { timeout: 20000 });
    check(await bombo.locator('text=/Hay 3 canciones de Deezer/').count() === 1, 'la portada avisa de que las canciones necesitan internet');
    await bombo.locator('button.start').click({ force: true });
    await sleep(300);
    await bombo.evaluate(([slug, primeras]) => {
      const k = Object.keys(localStorage).find((x) => { try { return JSON.parse(localStorage[x]).order?.length === 50; } catch { return false; } });
      const g = JSON.parse(localStorage[k]);
      g.order = [...primeras, ...g.order.filter((x) => !primeras.includes(x))]; g.index = 0;
      window.__clave = [k, JSON.stringify(g)];
    }, [SLUG, [b1, b2, b3]]);
    const [clave, valor] = await bombo.evaluate(() => window.__clave);
    await bombo.goto('about:blank');
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [clave, valor]);
    const pedidasAntes = pedidas.length;
    await bombo.goto(BASE + `#/bombo/${SLUG}`);
    await bombo.waitForSelector('button.start', { timeout: 20000 });
    await bombo.locator('button.start').click({ force: true });

    // Bola 1: la bola enseña un vinilo; suena el tramo elegido, sin pistas, y al final se desvela.
    await bombo.waitForSelector('.girada', { timeout: 15000 });
    check(await bombo.locator('.sale .dorso .vinilo').count() === 1 && await bombo.locator('.stage img[src*="cdn-images"], .side img').count() === 0, 'la bola enseña un vinilo, nunca la portada');
    await bombo.waitForSelector('.media .question', { timeout: 15000 });
    const p0 = Date.now();
    const t1 = await hasta(async () => { const s = await suena(bombo); return s && s.t > 0 ? s : null; });
    check(t1 && t1.t >= 4.9 && t1.t < 7, `la canción suena desde el segundo elegido (${t1 && t1.t.toFixed(1)} s, a los ${Date.now() - p0} ms)`);
    const texto = (await bombo.locator('.stage').innerText()).toLowerCase();
    check(!texto.includes('raphael') && !texto.includes('gran noche') && await bombo.locator('.stage img[src*="cdn-images"]').count() === 0 && await bombo.locator('.side img').count() === 0,
      'mientras suena no se ve título, artista ni portada');
    check(await bombo.locator('.sello img[alt="Deezer"]').count() === 1, 'el logotipo de Deezer está visible');
    await sleep(1500); await shot(bombo, '4-suena');
    await bombo.keyboard.press(' '); await sleep(300);
    check(!(await suena(bombo)), 'la pausa detiene la canción');
    await bombo.keyboard.press(' ');
    check(await hasta(() => suena(bombo)), 'y al continuar sigue sonando');
    if (!REAL) {
      await bombo.evaluate(() => { window.__sonido.currentTime = 23.5; });
      await bombo.waitForSelector('.reveal .title', { timeout: 4000 });
      check((await bombo.evaluate(() => window.__sonido.currentTime)) < 26, 'para a los 20 s elegidos (segundo 25) y pasa al revelado');
    } else await bombo.keyboard.press('ArrowRight');
    await bombo.waitForSelector('.reveal .disco img');
    check((await bombo.locator('.reveal .title').innerText()).toLowerCase().includes('raphael') && await bombo.locator('.reveal .pista').count() === 0, 'revelado con título y portada, sin repetir la canción');
    await sleep(1300); await shot(bombo, '5-revelado');

    // Bola 2: título propio del invitado → se añade qué canción era.
    await bombo.waitForSelector('.media .question', { timeout: 15000 });
    check(await hasta(() => suena(bombo)), 'la segunda canción también suena');
    if (!REAL) {
      // El sonido se queda parado a mitad (corte de red): no se cuelga la partida.
      await bombo.evaluate(() => { window.__mudo = true; window.__sonido.pause(); });
      const c0 = Date.now();
      await bombo.waitForSelector('.reveal .title', { timeout: 12000 });
      check(Date.now() - c0 < 9000, `si la canción se corta, pasa sola al revelado (${((Date.now() - c0) / 1000).toFixed(1)} s)`);
      red.api = red.audio = false; // sin internet para la siguiente
    } else await bombo.keyboard.press('ArrowRight');
    await bombo.waitForSelector('.reveal .pista');
    check(/macarena/i.test(await bombo.locator('.reveal .pista').innerText()), 'con un título propio, el revelado añade la canción y el artista');
    await sleep(1300); await shot(bombo, '6-revelado-titulo-propio');

    if (!REAL) {
      // Bola 3: sin red desde antes de salir. Se borra la memoria de enlaces adelantando el reloj.
      await bombo.evaluate(() => { window.__mudo = false; const d = Date.now; Date.now = () => d() + 11 * 60_000; });
      await bombo.waitForSelector('.reveal .title:has-text("Mecano")', { timeout: 20000 });
      check(await bombo.locator('text=No se ha podido reproducir la canción').count() === 1, 'sin internet la bola sale sin música, con su título');
      await sleep(900); await shot(bombo, '7-sin-red');
      await bombo.waitForSelector('.reveal .ballno, .count', { timeout: 15000 });
      check(true, 'y la partida continúa');
      check(pedidas.slice(pedidasAntes).filter((x) => x === '/track/103').length >= 2, 'el enlace se pide de nuevo antes de cada canción si no es reciente');
      // Abrir el bombo sin conexión con Deezer
      await bombo.reload();
      const r0 = Date.now();
      await bombo.waitForSelector('text=/Sin conexión con Deezer/', { timeout: 15000 });
      check(true, `el bombo abre sin conexión con Deezer y lo avisa (${Date.now() - r0} ms)`);
    }
  } catch (e) {
    console.error(e);
    for (const [i, p] of ctx.pages().entries()) await shot(p, `zz-error-${i}`).catch(() => {});
    process.exitCode = 1;
  } finally {
    const real = errors.filter((e) => !/Failed to load resource/.test(e));
    console.log(`Errores de consola: ${real.length}`);
    real.slice(0, 10).forEach((e) => console.log('  ', e));
    if (real.length) process.exitCode = 1;
    await browser.close(); server?.kill();
  }
})();
