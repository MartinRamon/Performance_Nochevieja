// Prueba del comportamiento con vídeos HEVC en un navegador que NO los decodifica
// (modo demo). Uso: VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npm run build && node e2e/hevc.cjs
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const MEDIA = path.join(__dirname, 'media');
const OUT = path.join(__dirname, 'out');

// Las tarjetas de moderación tienen el título en un <input> con bind:value (propiedad, no atributo):
// se localizan comparando inputValue().
async function modCard(page, title) {
  const arts = page.locator('article.mod');
  const n = await arts.count();
  for (let i = 0; i < n; i++) {
    const a = arts.nth(i);
    if ((await a.locator('input').first().inputValue().catch(() => '')) === title) return a;
  }
  return null;
}

const PORT = 4183, BASE = `http://localhost:${PORT}/`, SLUG = 'hevc-test';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log('·', ...a);
const CATS = Array.from({ length: 15 }, (_, i) => `Categoría ${String(i + 1).padStart(2, '0')}`);

(async () => {
  const server = spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 } });
  const errors = [];
  ctx.on('page', (p) => { p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => d.accept()); });
  const page = await ctx.newPage();
  try {
    await page.goto(BASE + '#/admin');
    if (await page.locator('.demo-banner').count() === 0) throw new Error('La compilación no está en modo demo');
    await page.fill('#nn', 'HEVC'); await page.fill('#ns', SLUG); await page.click('text=Crear');
    await page.waitForURL(/categorias/);
    await page.fill('#nc', CATS.join('\n')); await page.click('button:has-text("Añadir")');
    await page.waitForSelector(`text=Categorías (${CATS.length})`);
    await page.goto(BASE + `#/admin/${SLUG}/config`);
    for (const [id, v] of [['countdownSeconds', 1], ['imageSeconds', 2], ['textSeconds', 2], ['revealSeconds', 3]]) await page.fill('#' + id, String(v));
    await page.click('button:has-text("Guardar")'); await page.waitForSelector('text=Guardado.');
    const uploadUrl = await page.inputValue('input[aria-label="Enlace de subida"]');

    // ---- Subida: 2 HEVC + 13 imágenes/vídeos normales ----
    const up = await ctx.newPage(); await up.setViewportSize({ width: 400, height: 900 });
    await up.goto(uploadUrl);
    const plan = CATS.map((c, i) => ({ cat: c, file: i === 0 ? 'hevc_iphone.mov' : i === 1 ? 'hevc.mp4' : i % 2 ? `img${i % 6}.png` : `vid${i % 4}.webm`, title: i === 0 ? 'HEVC iPhone MOV' : i === 1 ? 'HEVC MP4' : `Normal ${i}` }));
    let n = 0;
    for (const it of plan) {
      await up.selectOption('#cat', { label: it.cat });
      await up.setInputFiles('input[type=file]', path.join(MEDIA, it.file));
      if (it.file.startsWith('hevc')) {
        await sleep(2500);
        const warn = await up.locator('.warn').allInnerTexts();
        const trim = await up.locator('text=Recorte').count();
        log(`Subida ${it.file}: aviso=${warn.length ? '«' + warn[0].slice(0, 70) + '…»' : 'ninguno'} | recorte ofrecido=${trim > 0}`);
        await up.screenshot({ path: path.join(OUT, `hevc-subida-${it.file.replace('.', '_')}.png`) });
      } else if (it.file.endsWith('.webm')) await up.waitForSelector('text=Recorte');
      await up.fill('#title', it.title);
      await up.click('button:has-text("Enviar")');
      n++;
      await up.waitForSelector(`text=Tus envíos (${n})`, { timeout: 30000 });
    }
    log(`Enviados ${n}/${plan.length}`);

    // ---- Moderación ----
    await page.goto(BASE + `#/admin/${SLUG}/moderacion`);
    await page.waitForSelector(`text=Pendientes (${plan.length})`);
    await sleep(4000);
    for (const t of ['HEVC iPhone MOV', 'HEVC MP4']) {
      const art = await modCard(page, t);
      log(`Moderación «${t}»: encontrado=${!!art} | marcado no reproducible=${art ? await art.locator('.bad').count() > 0 : 'n/a'}`);
    }
    const bulk = await page.locator('button:has-text("reproducibles")').innerText().catch(() => '(sin botón)');
    log('Botón de aprobación masiva:', bulk);
    await page.screenshot({ path: path.join(OUT, 'hevc-moderacion.png'), fullPage: true });
    await page.click('button:has-text("reproducibles")');
    await sleep(1500);
    // Aprobación manual de los HEVC (el organizador decide)
    for (const t of ['HEVC iPhone MOV', 'HEVC MP4']) {
      const art = await modCard(page, t);
      if (art) { await art.locator('button:has-text("Aprobar")').click(); await sleep(1200); }
      else log(`  ¡No se encontró «${t}» para aprobarlo!`);
    }
    await page.click('button:has-text("Aprobados")');
    log('Aprobados:', await page.locator('button:has-text("Aprobados")').innerText());

    // ---- Cartones y bombo ----
    await page.goto(BASE + `#/admin/${SLUG}/cartones`);
    await page.fill('#nc', '5'); await page.click('button:has-text("Generar cartones")');
    await page.waitForSelector('text=Cartones generados');
    await page.goto(BASE + `#/bombo/${SLUG}`);
    await page.waitForSelector('button.start', { timeout: 60000 });
    log('Aviso en precarga:', (await page.locator('.center .warn').allInnerTexts()).join(' / ') || 'ninguno');
    await page.screenshot({ path: path.join(OUT, 'hevc-bombo-listo.png') });
    await page.locator('button.start').click({ force: true });
    const seen = new Set();
    for (let k = 0; k < 300 && seen.size < 2; k++) {
      if (await page.locator('.media').count()) {
        const reveal = page.locator('.media img, .media p, .media video');
        const html = await page.locator('.media').innerHTML();
        // Avanzar a revelado para saber qué bola es
        await page.keyboard.press('ArrowRight');
        await page.waitForSelector('.reveal', { timeout: 10000 });
        const title = await page.locator('.reveal .title').innerText();
        if (title.includes('HEVC') && !seen.has(title)) {
          seen.add(title);
          const fallback = /sin vista previa|No se puede reproducir/.test(html) ? 'fallback' : /<video/.test(html) ? 'intentó <video>' : 'otro';
          log(`Bombo «${title}»: durante el juego → ${fallback}; revelado con categoría «${await page.locator('.reveal .cat').innerText()}»`);
          await sleep(1800); // fin de la animación de entrada
          await page.screenshot({ path: path.join(OUT, `hevc-bombo-revelado-${seen.size}.png`) });
        }
      }
      await page.keyboard.press('ArrowRight');
      await sleep(150);
    }
    log('Bolas HEVC vistas en el bombo:', seen.size);
  } catch (e) {
    console.error(e); await page.screenshot({ path: path.join(OUT, 'hevc-error.png') }).catch(() => {}); process.exitCode = 1;
  } finally {
    console.log('Errores JS:', errors.length ? errors : 'ninguno');
    await browser.close(); server.kill();
  }
})();
