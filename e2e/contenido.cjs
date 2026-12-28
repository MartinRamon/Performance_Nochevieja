// De la bola al contenido, en modo demo: la bola gira, enseña lo que lleva dentro (sin delatar las
// canciones) y se abre. Una foto, un vídeo, un audio y un texto.
// Uso: npm run build && node e2e/contenido.cjs   (BASE: servidor ya abierto; necesita e2e/media, ver README)
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
const MEDIA = path.join(__dirname, 'media');
const OUT = path.join(__dirname, 'out');
const PORT = 4184;
const BASE = process.env.BASE || `http://localhost:${PORT}/`;
const SLUG = 'contenido-test';
fs.mkdirSync(OUT, { recursive: true });
const errors = [];
function check(cond, msg) { if (!cond) throw new Error('FALLO: ' + msg); console.log('· OK', msg); }

(async () => {
  const server = process.env.BASE ? null : spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 75; i++) { if (await fetch(BASE).then(() => true, () => false)) break; await new Promise((r) => setTimeout(r, 200)); }
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: Number(process.env.SCALE || 1) });
  ctx.on('page', (p) => {
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('dialog', (d) => d.accept());
  });
  ctx.setDefaultTimeout(15000);
  const tv = await ctx.newPage();
  const shot = (n) => tv.screenshot({ path: path.join(OUT, `contenido-${n}.png`) });
  const caja = (sel) => tv.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; }, sel);
  // Detiene las animaciones de un bloque en un instante exacto, para medir sin depender de la velocidad del equipo
  const congelar = (sel, t) => tv.evaluate(([s, t]) => {
    for (const a of document.getAnimations()) if (a.effect?.target?.closest?.(s)) { a.pause(); a.currentTime = t; }
  }, [sel, t]);

  try {
    // ---- Evento con un contenido de cada tipo ----
    await tv.goto(BASE + '#/admin');
    await tv.fill('#nn', 'Contenido'); await tv.fill('#ns', 'No Válido');
    check(await tv.evaluate(() => !document.querySelector('#ns').checkValidity()), 'el panel avisa de un identificador no válido');
    await tv.fill('#ns', SLUG);
    await tv.click('text=Crear');
    await tv.waitForURL(/config/);
    for (const [id, v] of [['countdownSeconds', 1], ['imageSeconds', 30], ['textSeconds', 30], ['revealSeconds', 30], ['numberSeconds', 2]]) await tv.fill('#' + id, String(v));
    await tv.click('button:has-text("Guardar")');
    await tv.waitForSelector('text=Guardado.');
    const enlace = await tv.inputValue('input[aria-label="Enlace de subida"]');
    const movil = await ctx.newPage();
    await movil.setViewportSize({ width: 390, height: 844 });
    await movil.goto(enlace);
    await movil.fill('#name', 'Ana');
    const TITULOS = { foto: 'La cena de todos en 2019', video: 'El brindis', audio: 'La abuela cantando', texto: 'Lo dijo el tío Paco en Nochevieja' };
    let n = 0;
    for (const [tipo, fichero] of [['foto', 'img0.png'], ['video', 'vid0.webm'], ['audio', 'aud0.mp3'], ['texto', null]]) {
      if (fichero) {
        await movil.click('button:has-text("Foto, vídeo o audio")');
        await movil.setInputFiles('input[type=file]', path.join(MEDIA, fichero));
        if (tipo !== 'foto') await movil.waitForSelector('text=Recorte');
      } else {
        await movil.click('button:has-text("Texto")');
        await movil.fill('#txt', 'Este año no bebo más que agua, zumo, y lo que buenamente vaya saliendo de la nevera.');
      }
      await movil.fill('#title', TITULOS[tipo]);
      await movil.click('button:has-text("Enviar")');
      await movil.waitForSelector(`text=Tus envíos (${++n})`, { timeout: 20000 });
    }
    await movil.close();
    await tv.goto(BASE + `#/admin/${SLUG}/moderacion`);
    await tv.waitForTimeout(1500); // metadatos de vídeo y audio
    await tv.click('button:has-text("reproducibles")');
    await tv.waitForSelector('text=Aprobados (4)');
    await tv.goto(BASE + `#/admin/${SLUG}/cartones`);
    await tv.fill('#nc', '6');
    await tv.click('button:has-text("Generar cartones")');
    await tv.waitForSelector('.ballgrid');
    await tv.goto(BASE + `#/admin/${SLUG}/moderacion`);
    await tv.click('button:has-text("Aprobados")');
    await tv.waitForSelector('input.ball');
    const bolas = await tv.evaluate((titulos) => Object.fromEntries(Object.entries(titulos).map(([tipo, t]) => {
      for (const i of document.querySelectorAll('input.ball')) {
        let e = i;
        while (e.parentElement && e.parentElement.querySelectorAll('input.ball').length === 1) e = e.parentElement;
        if ([...e.querySelectorAll('input')].some((x) => x.value === t)) return [tipo, Number(i.value)];
      }
      return [tipo, null];
    })), TITULOS);
    check(Object.values(bolas).every(Boolean), `cuatro contenidos con su bola (${JSON.stringify(bolas)})`);

    // ---- Partida con esas cuatro bolas al principio ----
    const orden = ['foto', 'video', 'audio', 'texto'];
    await tv.goto(BASE + `#/bombo/${SLUG}`);
    await tv.waitForSelector('.start');
    await tv.waitForFunction(() => !document.querySelector('.toast')); // los avisos del panel tapan el botón unos segundos
    await tv.click('.start', { force: true }); // late: nunca está «quieto»
    await tv.waitForSelector('.count, .sale');
    await tv.evaluate(([clave, primeras]) => {
      const g = JSON.parse(localStorage.getItem(clave));
      g.order = [...primeras, ...g.order.filter((x) => !primeras.includes(x))]; g.index = 0;
      localStorage.setItem(clave, JSON.stringify(g));
    }, [`bingo:game:${SLUG}`, orden.map((t) => bolas[t])]);
    await tv.reload();
    await tv.waitForSelector('.start');
    await tv.evaluate(() => { Math.random = () => 0.2; }); // el presentador siempre comenta el revelado
    await tv.click('.start', { force: true });

    for (const tipo of orden) {
      console.log(tipo);
      await tv.waitForSelector('.sale');
      check(await tv.locator('.girada').count() === 0 && (await tv.locator('.sale .cara .num').innerText()) === String(bolas[tipo]), 'la bola sale con su número');
      await tv.waitForSelector('.girada');
      await congelar('.giro', 620);
      const dentro = await tv.evaluate(() => {
        const d = document.querySelector('.sale .dorso');
        return { img: d.querySelector('img')?.naturalWidth ?? 0, vinilo: !!d.querySelector('.vinilo'), comillas: !!d.querySelector('.motivo'), n: d.querySelector('.badge')?.textContent, letra: parseFloat(getComputedStyle(d.querySelector('.badge')).fontSize), texto: d.textContent };
      });
      check(dentro.n === String(bolas[tipo]) && dentro.letra >= 24, `al girar, el número sigue a la vista (letra de ${Math.round(dentro.letra)} px)`);
      if (tipo === 'foto' || tipo === 'video') check(dentro.img > 0, 'y se ve su imagen');
      else check(!dentro.img && (tipo === 'audio' ? dentro.vinilo : dentro.comillas), tipo === 'audio' ? 'y se ve un vinilo, sin portada' : 'y se ven unas comillas, sin la frase');
      await shot(`${tipo}-1-gira`);
      const ventana = await caja('.sale .dorso .window');
      // El vídeo se pausa en el mismo instante en que aparece la escena, vaya como vaya de rápido el equipo
      if (tipo === 'video') await tv.evaluate(() => {
        const alAbrir = (_, o) => { if (!document.querySelector('.media')) return; o?.disconnect(); window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' })); };
        if (document.querySelector('.media')) alAbrir(); else new MutationObserver(alAbrir).observe(document.body, { childList: true, subtree: true });
      });

      await tv.waitForSelector('.media');
      await congelar('.media', 0);
      if (tipo === 'foto' || tipo === 'video') {
        // La imagen grande, encogida, coincide con la miniatura que se acaba de ver en la bola
        const sel = tipo === 'foto' ? '.media .kenburns' : '.media .tapa';
        const im = await tv.evaluate((s) => {
          const e = document.querySelector(s), r = e.getBoundingClientRect(), k = Math.min(r.width / e.naturalWidth, r.height / e.naturalHeight);
          return { cx: r.x + r.width / 2, cy: r.y + r.height / 2, corto: Math.min(e.naturalWidth, e.naturalHeight) * k };
        }, sel);
        check(Math.hypot(im.cx - ventana.cx, im.cy - ventana.cy) < 2 && im.corto >= ventana.w - 1 && im.corto < ventana.w * 1.06,
          `la imagen nace donde estaba la miniatura (a ${Math.hypot(im.cx - ventana.cx, im.cy - ventana.cy).toFixed(1)} px)`);
      }
      if (tipo === 'video') {
        const v = await tv.evaluate(() => { const e = document.querySelector('.media video'); return { oculto: getComputedStyle(e).visibility === 'hidden', quieto: e.paused }; });
        check(v.oculto && v.quieto, 'el vídeo espera a que la escena se abra');
        await congelar('.media', 460); await shot('video-2-crece');
        // En pausa desde que apareció la escena: la apertura (0,9 s) no avanza; al reanudar, el vídeo arranca
        await tv.waitForTimeout(1200);
        const pausa = await tv.evaluate(() => { const e = document.querySelector('.media video'); return { quieto: e.paused, oculto: getComputedStyle(e).visibility === 'hidden', aviso: !!document.querySelector('.pause-overlay') }; });
        check(pausa.quieto && pausa.oculto && pausa.aviso, `en pausa, la apertura también espera (${JSON.stringify(pausa)})`);
        await tv.keyboard.press(' ');
        await tv.waitForFunction(() => { const e = document.querySelector('.media video'); return e && getComputedStyle(e).visibility === 'visible' && !e.paused && e.currentTime > 0.1; });
        check(true, 'y arranca al terminar');
      } else { await congelar('.media', 460); await shot(`${tipo}-2-crece`); }
      if (tipo === 'audio') {
        await tv.waitForFunction(() => { const e = document.querySelector('.media audio'); return e && !e.paused && e.currentTime > 0.1; });
        check(true, 'el audio suena');
      }
      if (tipo === 'texto') check(await tv.locator('.presentador .bocadillo').count() === 0, 'el presentador calla y no tapa el texto');
      await tv.waitForTimeout(700);
      await congelar('.media', 5000); await shot(`${tipo}-3-contenido`);
      const esquina = await caja('.corner');
      check(esquina.cx < 160 && esquina.cy < 200 && await tv.evaluate(() => Number(getComputedStyle(document.querySelector('.corner')).opacity)) === 1, 'la bola queda en la esquina con su número');

      await tv.keyboard.press('ArrowRight');
      await tv.waitForSelector('.reveal .title');
      await tv.waitForSelector('.presentador .bocadillo');
      await tv.waitForTimeout(900);
      const tapa = await tv.evaluate(() => {
        const g = document.querySelector('.presentador .bocadillo')?.getBoundingClientRect(), r = document.createRange();
        r.selectNodeContents(document.querySelector('.reveal .title'));
        const t = r.getBoundingClientRect();
        return g ? Math.max(0, Math.min(g.right, t.right) - Math.max(g.left, t.left)) * Math.max(0, Math.min(g.bottom, t.bottom) - Math.max(g.top, t.top)) : 0;
      });
      check(tapa === 0, 'el bocadillo del presentador no tapa el título revelado');
      await shot(`${tipo}-4-revelado`);
      if (tipo === 'video') {
        await tv.keyboard.press('r');
        await tv.waitForFunction(() => { const e = document.querySelector('.media video'); return e && getComputedStyle(e).visibility === 'visible' && !e.paused && e.currentTime > 0.1; });
        check(true, 'al repetirlo, el vídeo vuelve a sonar desde el principio');
        await tv.keyboard.press('ArrowRight');
        await tv.waitForSelector('.reveal .title');
      }
      await tv.keyboard.press('ArrowRight');
    }

    await tv.waitForSelector('.sale');
    check(await tv.locator('.sale .dorso').count() === 0, 'una bola sin contenido no gira');
    console.log('Errores de consola:', errors.length, errors);
    if (errors.length) process.exitCode = 1;
  } catch (e) {
    console.error(e.message);
    await shot('FALLO').catch(() => {});
    console.log('Errores de consola:', errors.length, errors);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server?.kill();
  }
})();
