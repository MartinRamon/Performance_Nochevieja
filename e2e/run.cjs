// Prueba de extremo a extremo en modo demo (sin Supabase).
// Uso: npm run build && node e2e/run.cjs   (requiere ffmpeg para generar e2e/media)
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
const MEDIA = path.join(__dirname, 'media');
const OUT = path.join(__dirname, 'out');
const PORT = 4179;
const BASE = process.env.BASE || `http://localhost:${PORT}/`; // BASE: servidor ya abierto
const SLUG = 'fiesta-test';
const SCALE = Number(process.env.SCALE || 1);
fs.mkdirSync(OUT, { recursive: true });

const errors = [];
const log = (...a) => console.log('·', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function check(cond, msg) { if (!cond) throw new Error('FALLO: ' + msg); log('OK', msg); }
// Las tarjetas de moderación tienen el título en un <input> con bind:value (propiedad, no atributo).
async function modCard(page, title) {
  const arts = page.locator('article.mod');
  const n = await arts.count();
  for (let i = 0; i < n; i++) {
    const a = arts.nth(i);
    if ((await a.locator('input').first().inputValue().catch(() => '')) === title) return a;
  }
  return null;
}
const ballOf = async (art) => Number((await art.locator('.ballchip').innerText()).replace(/\D/g, ''));

(async () => {
  const server = process.env.BASE ? null : spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 }, deviceScaleFactor: SCALE });
  ctx.on('page', (p) => watch(p));
  const page = await ctx.newPage();
  function watch(p) {
    p.on('console', (m) => { if (m.type() === 'error') errors.push(`[console] ${m.text()}`); });
    p.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
    p.on('dialog', (d) => d.accept());
  }
  const shot = (p, name) => p.screenshot({ path: path.join(OUT, name + '.png') });

  try {
    // ---- Crear evento ----
    await page.goto(BASE + '#/');
    await shot(page, '01-inicio');
    await page.goto(BASE + '#/admin');
    await page.fill('#nn', 'Nochevieja en familia');
    await page.fill('#ns', SLUG);
    await page.click('text=Crear');
    await page.waitForURL(/config/);
    check(!(await page.locator('text=Categorías').count()), 'no queda rastro de categorías en el panel');

    // ---- Configuración: tiempos cortos para la prueba ----
    for (const [id, v] of [['countdownSeconds', 1], ['imageSeconds', 2], ['textSeconds', 2], ['revealSeconds', 2], ['numberSeconds', 2]]) await page.fill('#' + id, String(v));
    await page.click('button:has-text("Guardar")');
    await page.waitForSelector('text=Guardado.');
    await shot(page, '02-admin-config');
    const uploadUrl = await page.inputValue('input[aria-label="Enlace de subida"]');
    check(uploadUrl.includes(`#/subir/${SLUG}?c=`), 'enlace de subida con código');

    // ---- Subidas ----
    const mobile = await ctx.newPage();
    await mobile.setViewportSize({ width: 400, height: 860 });
    await mobile.goto(uploadUrl);
    await mobile.fill('#name', 'Ana');
    const plan = [];
    check(!(await mobile.locator('#cat').count()), 'la subida ya no pide categoría');
    for (let i = 0; i < 18; i++) {
      if (i < 6) plan.push({ file: `img${i}.png`, title: `Foto ${i}` });
      else if (i < 10) plan.push({ file: `vid${i - 6}.webm`, title: `Vídeo ${i - 6}`, trim: true });
      else if (i < 13) plan.push({ file: `aud${i - 10}.mp3`, title: `Audio ${i - 10}` });
      else plan.push({ text: `Texto de prueba número ${i}: ¿quién dijo esto en la cena?`, title: `Frase ${i}` });
    }
    plan.push({ file: 'h264.mp4', title: 'Vídeo H.264' });
    let n = 0;
    for (const it of plan) {
      if (it.text) {
        await mobile.click('button:has-text("Texto")');
        await mobile.fill('#txt', it.text);
      } else {
        await mobile.click('button:has-text("Foto, vídeo o audio")');
        await mobile.setInputFiles('input[type=file]', path.join(MEDIA, it.file));
        if (it.file.endsWith('.webm') || it.file.endsWith('.mp3')) await mobile.waitForSelector('text=Recorte');
        if (it.trim) {
          await mobile.locator('#cs').fill('1');
          await mobile.locator('#ce').fill('5');
        }
        if (n === 6) await shot(mobile, '03-subida-recorte');
      }
      await mobile.fill('#title', it.title);
      await mobile.click('button:has-text("Enviar")');
      n++;
      await mobile.waitForSelector(`text=Tus envíos (${n})`, { timeout: 20000 });
    }
    await shot(mobile, '04-subida-enviados');
    check(n === plan.length, `${n} elementos enviados`);

    // ---- Moderación ----
    await page.goto(BASE + `#/admin/${SLUG}/moderacion`);
    await page.waitForSelector('text=Pendientes (19)');
    await sleep(2500); // dejar que cada vídeo/audio cargue sus metadatos
    await shot(page, '05-moderacion');
    const h264 = await modCard(page, 'Vídeo H.264');
    log('Vídeo H.264 marcado como no reproducible en este Chromium:', h264 ? (await h264.locator('.bad').count()) > 0 : '¿no encontrado?');
    await page.click('button:has-text("reproducibles")');
    await page.waitForSelector('text=/Aprobados \\(1[89]\\)/');
    const approved = await page.locator('button:has-text("Aprobados")').innerText();
    const nApproved = Number(approved.replace(/\D/g, ''));
    check(true, 'aprobación masiva: ' + approved);
    check(!(await page.locator('.ballchip').count()), 'sin cartones generados todavía no hay números de bola');

    // ---- Cartones ----
    await page.goto(BASE + `#/admin/${SLUG}/cartones`);
    await page.fill('#nc', '12');
    await page.click('button:has-text("Generar cartones")');
    await page.waitForSelector('text=Cartones generados');
    await page.waitForSelector('.ballgrid');
    const withContent = await page.locator('.ballgrid .b.has').count();
    check((await page.locator('.ballgrid .b').count()) === 50 && withContent === nApproved, `tablero de 50 bolas con ${withContent} números con contenido`);
    await shot(page, '06a-admin-bolas');

    // Reasignación manual: «Foto 0» toma el número de «Foto 1» (se intercambian)
    await page.goto(BASE + `#/admin/${SLUG}/moderacion`);
    await page.click('button:has-text("Aprobados")');
    await sleep(800);
    let f0 = await modCard(page, 'Foto 0'), f1 = await modCard(page, 'Foto 1');
    const n0 = await ballOf(f0), n1 = await ballOf(f1);
    await f0.locator('input.ball').fill(String(n1));
    await f0.locator('input.ball').press('Tab');
    await sleep(1200);
    f0 = await modCard(page, 'Foto 0'); f1 = await modCard(page, 'Foto 1');
    check((await ballOf(f0)) === n1 && (await ballOf(f1)) === n0, `intercambio de números: Foto 0 ${n0}→${n1}, Foto 1 ${n1}→${n0}`);
    await shot(page, '06b-moderacion-numeros');

    await page.goto(BASE + `#/admin/${SLUG}/cartones`);
    await page.waitForSelector('text=Cartones generados');
    await page.fill('#pf', '1'); await page.fill('#pt', '6');
    const [print] = await Promise.all([ctx.waitForEvent('page'), page.click('button:has-text("Reservar e imprimir")')]);
    await print.waitForSelector('.slot');
    await sleep(500);
    log('URL impresión:', print.url(), 'slots:', await print.locator('.slot').count());
    check((await print.locator('.slot').count()) === 6, 'página de impresión con 6 cartones (una serie)');
    const seriesNums = await print.locator('.card .cell:not(.empty)').allInnerTexts();
    check(seriesNums.length === 72 && new Set(seriesNums).size === 50, 'los 6 cartones impresos cubren los 50 números');
    await shot(print, '06-imprimir');
    const pdfPath = path.join(OUT, 'cartones.pdf');
    await print.emulateMedia({ media: 'print' });
    await print.pdf({ path: pdfPath, format: 'A4', printBackground: true, preferCSSPageSize: true });
    const pages = Number(require('child_process').execSync(`pdfinfo "${pdfPath}"`).toString().match(/Pages:\s+(\d+)/)[1]);
    check(pages === 1, `PDF: 6 cartones en ${pages} hoja(s) A4`);
    await print.close();
    // Tótem para un cartón impreso (así su jugador también sale en la grada)
    const sel3 = page.locator('select[aria-label="Tótem del cartón nº 3"]');
    await sel3.waitFor();
    await sel3.selectOption('gato');
    await page.waitForSelector('.arow .pj');
    await page.reload();
    await page.waitForSelector('select[aria-label="Tótem del cartón nº 3"]');
    check((await page.locator('select[aria-label="Tótem del cartón nº 3"]').inputValue()) === 'gato', 'el organizador asigna un tótem a un cartón impreso');
    await shot(page, '07-admin-cartones');

    // ---- Jugador ----
    await mobile.goto(BASE + `#/carton/${SLUG}`);
    await mobile.fill('#pn', 'Luis');
    check(await mobile.locator('button[type=submit]').isDisabled(), 'sin tótem elegido no se puede pedir cartón');
    await mobile.click('.picker label:has-text("Cassalla del tomás")');
    await shot(mobile, '07b-jugador-elige-totem');
    await mobile.click('button:has-text("Dame un cartón")');
    await mobile.waitForSelector('.card .num');
    check(await mobile.locator('.me .pj').count() === 1, 'el jugador ve su personaje junto al cartón');
    const myNum = Number((await mobile.locator('.card .num').innerText()).replace(/\D/g, ''));
    check(myNum === 7, `jugador recibe el cartón nº ${myNum} (1–6 reservados para imprimir)`);
    check((await mobile.locator('.card .cell').count()) === 15 && (await mobile.locator('.card .cell:not(.empty)').count()) === 12, 'cartón digital 3×5 con 12 números');
    await mobile.locator('.card .cell:not(.empty)').nth(0).click();
    await mobile.locator('.card .cell:not(.empty)').nth(3).click();
    check((await mobile.locator('.card .cell.marked').count()) === 2, 'marcado manual de 2 números');
    await shot(mobile, '08-jugador-carton');
    await mobile.click('button:has-text("Cambiar tótem")');
    await mobile.click('.modal .picker label:has-text("Tercio de fontana")');
    await mobile.click('button:has-text("Guardar tótem")');
    await mobile.waitForSelector('.modal', { state: 'detached' });
    check(await mobile.locator('.me [aria-label="Tercio de fontana"]').count() === 1, 'el jugador cambia su tótem desde el móvil');
    check(await mobile.locator('.cell.marked [data-totem="cerveza"]').count() === 2, 'y las marcas de su cartón pasan a ser ese tótem');

    // ---- Bombo ----
    await page.goto(BASE + `#/bombo/${SLUG}`);
    await page.waitForSelector('button.start', { timeout: 30000 });
    await page.waitForSelector('.live-ready.on', { timeout: 10000 });
    check(true, 'el bombo abre el canal en directo');
    await shot(page, '09-bombo-listo');
    check((await page.locator('.fila .sitio').count()) === 2, `la fila del escenario muestra los 2 personajes asignados (${await page.locator('.fila .sitio').count()})`);
    check(await page.locator('.presentador .pres svg').count() === 1, 'el presentador aparece por defecto en el bombo');
    check(await page.locator('.fila [aria-label="Luis, cartón nº 7"]').count() === 1 && (await page.locator('.fila [data-card="7"] .nombre').innerText()) === 'Luis',
      'el personaje del jugador digital lleva su nombre');
    await page.locator('button.start').click({ force: true });
    await page.waitForSelector('.count'); await shot(page, '10-bombo-cuenta-atras');
    await page.waitForSelector('.ballno'); await sleep(900); await shot(page, '11-bombo-extraccion');

    // ---- Tiempo real (en demo, BroadcastChannel entre pestañas) ----
    // El bombo sigue avanzando solo: se compara lo que ve el móvil con el contador del bombo hasta que coinciden.
    const drawnNow = async () => Number((await page.locator('.counter').innerText()).match(/Bola (\d+)/)[1]);
    const phoneDrawn = async (p) => Number(((await p.locator('.live.on').textContent({ timeout: 200 }).catch(() => '')) || '').match(/han salido (\d+)/)?.[1] ?? -1);
    async function synced(p) {
      for (let k = 0; k < 25; k++) { const n = await drawnNow(); if ((await phoneDrawn(p)) === n) return n; await sleep(200); }
      return null;
    }
    let nDrawn = await synced(mobile);
    check(nDrawn > 0, `el móvil recibe en directo las bolas extraídas (${nDrawn})`);
    await shot(mobile, '11b-movil-directo');
    // Toque: el personaje reacciona al momento en el móvil y en la pantalla
    await mobile.click('button.tap');
    check(await mobile.locator('.me .act.reacting').count() === 1, 'el personaje reacciona en el móvil al tocarlo');
    await page.waitForSelector('.fila [data-card="7"] .act.reacting', { timeout: 5000 });
    check(true, 'tocar el personaje en el móvil lo hace reaccionar en la pantalla');
    // Varios toques seguidos: sin espera para el jugador; llegan agrupados y la reacción es más grande
    for (let k = 0; k < 5; k++) { await mobile.click('button.tap'); await sleep(60); }
    check(!(await mobile.locator('text=Espera').count()), 'sin enfriamiento visible en el móvil');
    await page.waitForSelector('.fila [data-card="7"] .act.reacting.big', { timeout: 4000 });
    check(true, 'los toques seguidos llegan agrupados y la reacción es mayor');
    await sleep(350); await shot(page, '11a-bombo-fila-toque'); await shot(mobile, '11a-movil-toque');
    await mobile.click('button:has-text("¡LÍNEA!")');
    await page.waitForSelector('.canto:has-text("Cartón nº 7 · Luis canta ¡LÍNEA!")', { timeout: 5000 });
    await mobile.waitForSelector('text=Aviso enviado a la pantalla');
    check(true, 'el canto del móvil aparece en la pantalla del bombo');
    await page.waitForSelector('.modal #vn');
    check((await page.locator('#vn').inputValue()) === '7' && (await page.locator('.pause-overlay').count()) === 0 && (await page.locator('.bombo.paused').count()) === 1,
      'el canto pausa el bombo y abre la comprobación con el cartón 7');
    await sleep(600); await shot(page, '11c-bombo-canto');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.modal', { state: 'detached' });
    check((await page.locator('.bombo.paused').count()) === 0, 'al cerrar la comprobación la partida se reanuda');
    await mobile.locator('button.shout').click();
    // Un móvil que entra a mitad de partida se pone al día sin esperar al latido (saludo → reenvío)
    // Con el bombo en pausa no hay extracciones: solo el saludo del móvil puede ponerlo al día antes del latido (15 s).
    for (let k = 0; k < 3; k++) { await page.keyboard.press('ArrowRight'); await sleep(200); }
    await page.keyboard.press(' ');
    await page.waitForSelector('.pause-overlay');
    const late = await ctx.newPage();
    await late.setViewportSize({ width: 400, height: 860 });
    const t0 = Date.now();
    await late.goto(BASE + `#/carton/${SLUG}/3`);
    nDrawn = await synced(late);
    check(nDrawn >= 1 && Date.now() - t0 < 6000, `un móvil que entra tarde recibe el estado sin esperar al latido (${nDrawn} bolas, ${Date.now() - t0} ms)`);
    await late.close();
    await page.keyboard.press(' ');
    await page.waitForSelector('.pause-overlay', { state: 'detached' });
    // Avanzar hasta la primera bola sin contenido y la primera con contenido
    let shotEmpty = false, shotMedia = false;
    for (let k = 0; k < 400 && !(shotEmpty && shotMedia); k++) {
      if (!shotMedia && await page.locator('.media').count()) {
        await sleep(700); await shot(page, '12-bombo-reproduccion');
        check(await page.locator('.fila.agachados').count() === 1, 'durante la reproducción la fila se agacha para no tapar el contenido');
        const av = await page.locator('.media video, .media audio').count() > 0;
        check(await page.locator('.presentador .pres.agachado').count() === (av ? 1 : 0), av ? 'durante un vídeo o audio el presentador se aparta agachado' : 'con imagen o texto el presentador sigue en escena');
        await page.keyboard.press('ArrowRight');
        await page.waitForSelector('.reveal .title'); await sleep(1300); await shot(page, '13-bombo-revelado');
        check(true, 'bola con contenido: número → reproducción → título');
        shotMedia = true;
      } else if (!shotEmpty && await page.locator('.rotulo:has-text("¡A marcar!")').count()) {
        await sleep(400); await shot(page, '13b-bombo-solo-numero');
        check(true, 'bola sin contenido: solo número');
        shotEmpty = true;
      }
      await page.keyboard.press('ArrowRight');
      await sleep(150);
    }
    check(shotEmpty && shotMedia, 'se han visto bolas con y sin contenido');

    // Avanzar rápido hasta que algún cartón tenga línea
    const winners = async () => {
      await page.keyboard.press('v');
      await page.waitForSelector('.modal');
      const t = await page.locator('details summary').innerText();
      const list = (await page.locator('details').evaluate((d) => { d.open = true; return d.textContent; })).replace(/^.*\)\s*/s, '');
      await page.keyboard.press('Escape');
      await page.waitForSelector('.modal', { state: 'detached' });
      return Number(t.match(/\((\d+)\)/)[1]) > 0 ? list.split(',').map((x) => Number(x.trim())) : [];
    };
    let w = [];
    for (let k = 0; k < 600 && !w.length; k++) {
      await page.keyboard.press('ArrowRight');
      await sleep(150);
      if (await page.locator('.reveal, .rotulo').count()) w = await winners();
    }
    check(w.length > 0, `hay línea en cartón(es) ${w.join(', ')}`);
    await page.keyboard.press('v');
    await page.fill('#vn', String(w[0]));
    await page.waitForSelector('text=Línea correcta');
    await shot(page, '14-verificacion-linea');
    await page.click('button:has-text("Dar línea por buena")');
    await page.waitForSelector('.celebration'); await shot(page, '15-celebracion-linea');
    await page.waitForSelector('.celebration', { state: 'detached', timeout: 10000 });
    check((await page.locator('.playing').innerText()).includes('BINGO'), 'tras la línea se juega a BINGO');

    // Persistencia: recargar a mitad de partida y continuar
    const before = await page.locator('.counter').innerText();
    await page.reload();
    await page.waitForSelector('button.start', { timeout: 30000 });
    check((await page.locator('button.start').innerText()).includes('Continuar'), `la partida se recupera tras recargar (${before})`);
    await page.locator('button.start').click({ force: true });

    let b = [];
    for (let k = 0; k < 900 && !b.length; k++) {
      await page.keyboard.press('ArrowRight');
      await sleep(120);
      if (await page.locator('.reveal, .rotulo').count()) b = await winners();
      if (await page.locator('text=Se han acabado las bolas').count()) break;
    }
    check(b.length > 0, `hay bingo en cartón(es) ${b.join(', ')}`);
    await page.keyboard.press('v');
    await page.fill('#vn', String(b[0]));
    await page.waitForSelector('text=¡Bingo correcto!');
    await page.click('button:has-text("Dar bingo por bueno")');
    await page.waitForSelector('text=¡Feliz Año Nuevo!');
    await sleep(1500);
    await shot(page, '16-bingo-final');
    check(true, 'partida completa hasta el bingo');
  } catch (e) {
    console.error(e);
    await shot(page, 'zz-error').catch(() => {});
    process.exitCode = 1;
  } finally {
    const real = errors.filter((e) => !/Failed to load resource/.test(e));
    console.log(`Errores de consola: ${real.length}`);
    real.slice(0, 20).forEach((e) => console.log('  ', e));
    if (real.length) process.exitCode = 1;
    await browser.close();
    server?.kill();
  }
})();
