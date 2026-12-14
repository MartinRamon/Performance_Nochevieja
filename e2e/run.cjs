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
const BASE = `http://localhost:${PORT}/`;
const SLUG = 'fiesta-test';
const SCALE = Number(process.env.SCALE || 1);
fs.mkdirSync(OUT, { recursive: true });

const CATS = ['Abuela Carmen', 'Tío Paco', 'Prima Lucía', 'Canciones de los 80', 'Viaje a Galicia', 'Cena de 2019',
  'Bodas', 'Mascotas', 'Frases célebres', 'Villancicos', 'Fútbol', 'Bailes', 'Recetas', 'Vacaciones',
  'Cumpleaños', 'Infancia', 'Chistes', 'Películas'];
const errors = [];
const log = (...a) => console.log('·', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function check(cond, msg) { if (!cond) throw new Error('FALLO: ' + msg); log('OK', msg); }

(async () => {
  const server = spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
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
    await page.waitForURL(/categorias/);
    await page.fill('#nc', CATS.join('\n'));
    await page.click('button:has-text("Añadir")');
    await page.waitForSelector(`text=Categorías (${CATS.length})`);
    check(true, `${CATS.length} categorías creadas`);

    // ---- Configuración: tiempos cortos para la prueba ----
    await page.goto(BASE + `#/admin/${SLUG}/config`);
    for (const [id, v] of [['countdownSeconds', 1], ['imageSeconds', 2], ['textSeconds', 2], ['revealSeconds', 2]]) await page.fill('#' + id, String(v));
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
    const files = { img: [0, 1, 2, 3, 4, 5], vid: [0, 1, 2, 3], aud: [0, 1, 2] };
    CATS.forEach((c, i) => {
      if (i < 6) plan.push({ cat: c, file: `img${i}.png`, title: `Foto ${i}` });
      else if (i < 10) plan.push({ cat: c, file: `vid${i - 6}.webm`, title: `Vídeo ${i - 6}`, trim: true });
      else if (i < 13) plan.push({ cat: c, file: `aud${i - 10}.mp3`, title: `Audio ${i - 10}` });
      else plan.push({ cat: c, text: `Texto de prueba número ${i}: ¿quién dijo esto en la cena?`, title: `Frase ${i}` });
    });
    plan.push({ cat: CATS[1], file: 'h264.mp4', title: 'Vídeo H.264' });
    let n = 0;
    for (const it of plan) {
      await mobile.selectOption('#cat', { label: it.cat });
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
    const h264Flag = await page.locator('article:has(input[value="Vídeo H.264"]) .bad').count();
    log('Vídeo H.264 marcado como no reproducible en este Chromium:', h264Flag > 0);
    await page.click('button:has-text("reproducibles")');
    await page.waitForSelector('text=/Aprobados \\(1[89]\\)/');
    const approved = await page.locator('button:has-text("Aprobados")').innerText();
    check(true, 'aprobación masiva: ' + approved);

    // ---- Cartones ----
    await page.goto(BASE + `#/admin/${SLUG}/cartones`);
    await page.fill('#nc', '12');
    await page.click('button:has-text("Generar cartones")');
    await page.waitForSelector('text=Cartones generados');
    await page.fill('#pf', '1'); await page.fill('#pt', '4');
    const [print] = await Promise.all([ctx.waitForEvent('page'), page.click('button:has-text("Reservar e imprimir")')]);
    await print.waitForSelector('.slot');
    await sleep(500);
    log('URL impresión:', print.url(), 'slots:', await print.locator('.slot').count());
    check((await print.locator('.slot').count()) === 4, 'página de impresión con 4 cartones');
    await shot(print, '06-imprimir');
    const pdfPath = path.join(OUT, 'cartones.pdf');
    await print.emulateMedia({ media: 'print' });
    await print.pdf({ path: pdfPath, format: 'A4', printBackground: true, preferCSSPageSize: true });
    const pages = Number(require('child_process').execSync(`pdfinfo "${pdfPath}"`).toString().match(/Pages:\s+(\d+)/)[1]);
    check(pages === 1, `PDF: 4 cartones en ${pages} hoja(s) A4`);
    await print.close();
    await shot(page, '07-admin-cartones');

    // ---- Jugador ----
    await mobile.goto(BASE + `#/carton/${SLUG}`);
    await mobile.fill('#pn', 'Luis');
    await mobile.click('button:has-text("Dame un cartón")');
    await mobile.waitForSelector('.card .num');
    const myNum = Number((await mobile.locator('.card .num').innerText()).replace(/\D/g, ''));
    check(myNum === 5, `jugador recibe el cartón nº ${myNum} (1–4 reservados para imprimir)`);
    await mobile.locator('.cell').nth(0).click();
    await mobile.locator('.cell').nth(3).click();
    await shot(mobile, '08-jugador-carton');

    // ---- Bombo ----
    await page.goto(BASE + `#/bombo/${SLUG}`);
    await page.waitForSelector('button.start', { timeout: 30000 });
    await shot(page, '09-bombo-listo');
    await page.locator('button.start').click({ force: true });
    await page.waitForSelector('.count'); await shot(page, '10-bombo-cuenta-atras');
    await page.waitForSelector('.ballno'); await shot(page, '11-bombo-extraccion');
    await page.waitForSelector('.media'); await sleep(600); await shot(page, '12-bombo-reproduccion');
    await page.waitForSelector('.reveal', { timeout: 30000 }); await sleep(1200); await shot(page, '13-bombo-revelado');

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
    for (let k = 0; k < 200 && !w.length; k++) {
      await page.keyboard.press('ArrowRight');
      await sleep(150);
      if (await page.locator('.reveal').count()) w = await winners();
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
    for (let k = 0; k < 400 && !b.length; k++) {
      await page.keyboard.press('ArrowRight');
      await sleep(120);
      if (await page.locator('.reveal').count()) b = await winners();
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
    server.kill();
  }
})();
