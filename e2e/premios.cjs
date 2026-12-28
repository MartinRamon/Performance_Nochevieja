// Reacciones y premios de extremo a extremo en modo demo: dos móviles y la pantalla del bombo.
// Para no jugar una partida entera, prepara el orden de las bolas en la partida guardada.
// Uso: npm run build && node e2e/premios.cjs   (BASE: servidor ya abierto; SCALE: nitidez de las capturas)
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'out');
const PORT = 4182;
const BASE = process.env.BASE || `http://localhost:${PORT}/`;
const SLUG = 'premios-test';
fs.mkdirSync(OUT, { recursive: true });
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function check(cond, msg) { if (!cond) throw new Error('FALLO: ' + msg); console.log('· OK', msg); }
async function hasta(f, ms = 5000) { const fin = Date.now() + ms; for (;;) { const v = await f(); if (v || Date.now() > fin) return v; await sleep(60); } }

(async () => {
  const server = process.env.BASE ? null : spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 75; i++) { if (await fetch(BASE).then(() => true, () => false)) break; await sleep(200); }
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: Number(process.env.SCALE || 1) });
  ctx.on('page', (p) => {
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('dialog', (d) => d.accept());
  });
  ctx.setDefaultTimeout(8000);
  // Toques que llegan a cada pestaña por el canal de la sala (en la TV: los recibidos), por cartón
  await ctx.addInitScript((slug) => {
    window.__toques = {};
    new BroadcastChannel(`bingo-live:sala:${slug}`).addEventListener('message', (e) => {
      const p = e.data?.payload; if (e.data?.event === 'toque') window.__toques[p.card] = (window.__toques[p.card] ?? 0) + p.n;
    });
  }, SLUG);
  const tv = await ctx.newPage();
  const shot = (p, n) => p.screenshot({ path: path.join(OUT, `premios-${n}.png`) });
  const numeros = async (p) => (await p.locator('.card .cell:not(.empty)').allInnerTexts()).map(Number);
  const emojis = () => tv.locator('.reacciones span').count();

  try {
    // ---- Evento con contenido: Ana sube 3 y Luis 1 ----
    await tv.goto(BASE + '#/admin');
    await tv.fill('#nn', 'Premios'); await tv.fill('#ns', SLUG);
    await tv.click('text=Crear');
    await tv.waitForURL(/config/);
    // La solución se queda 30 s: con menos, en un equipo cargado la bola siguiente sale sola a mitad de los toques
    for (const [id, v] of [['countdownSeconds', 1], ['imageSeconds', 2], ['textSeconds', 2], ['revealSeconds', 30], ['numberSeconds', 2]]) await tv.fill('#' + id, String(v));
    await tv.click('button:has-text("Guardar")');
    await tv.waitForSelector('text=Guardado.');
    const enlace = await tv.inputValue('input[aria-label="Enlace de subida"]');
    const m1 = await ctx.newPage();
    await m1.setViewportSize({ width: 390, height: 844 });
    await m1.goto(enlace);
    const fotos = [];
    for (const c of ['#e0457b', '#2fa8c7', '#d9a520', '#3a9d5d']) {
      await m1.evaluate((c) => { document.documentElement.style.filter = 'none'; document.body.style.background = c; }, c);
      fotos.push(await m1.screenshot());
    }
    await m1.reload();
    let n = 0;
    for (const autor of ['Ana', 'ana ', 'Ana', 'Luis']) {
      await m1.fill('#name', autor);
      await m1.setInputFiles('input[type=file]', { name: `f${n}.png`, mimeType: 'image/png', buffer: fotos[n] });
      await m1.fill('#title', `Foto ${n}`);
      await m1.click('button:has-text("Enviar")');
      await m1.waitForSelector(`text=Tus envíos (${++n})`, { timeout: 15000 });
    }
    await tv.goto(BASE + `#/admin/${SLUG}/moderacion`);
    await tv.click('button:has-text("reproducibles")');
    await tv.waitForSelector('text=Aprobados (4)');
    await tv.goto(BASE + `#/admin/${SLUG}/cartones`);
    await tv.fill('#nc', '12');
    await tv.click('button:has-text("Generar cartones")');
    await tv.waitForSelector('.ballgrid');
    const conContenido = (await tv.locator('.ballgrid .b.has').allInnerTexts()).map((t) => parseInt(t, 10));

    // ---- Dos jugadores ----
    const pedir = async (p, nombre, totem) => {
      await p.goto(BASE + `#/carton/${SLUG}`);
      await p.fill('#pn', nombre);
      await p.click(`.picker label:has-text("${totem}")`);
      await p.click('button:has-text("Dame un cartón")');
      await p.waitForSelector('.card .num');
      return Number((await p.locator('.card .num').innerText()).replace(/\D/g, ''));
    };
    const ana = await pedir(m1, 'Ana García', 'Cassalla del tomás');
    await m1.evaluate((s) => localStorage.removeItem(`bingo:mycard:${s}`), SLUG);
    const m2 = await ctx.newPage();
    await m2.setViewportSize({ width: 390, height: 844 });
    const luis = await pedir(m2, 'Luis', 'Trombón del Pauer');
    check(ana !== luis, `dos jugadores: cartones nº ${ana} y nº ${luis}`);
    // La marca del cartón es el tótem, y el número se sigue leyendo
    const casillas = m1.locator('.card .cell:not(.empty)');
    for (const k of [0, 4, 7, 12]) await casillas.nth(k).click();
    check(await m1.locator('.cell.marked [data-totem="anis"]').count() === 4, 'los números marcados se sellan con el tótem del jugador');
    await sleep(400);
    const marcas = await m1.evaluate(() => [...document.querySelectorAll('.cell.sellada')].map((c) => {
      const e = c.querySelector('.n'), cs = getComputedStyle(e), r = document.createRange(), g = document.createElement('canvas').getContext('2d');
      r.selectNodeContents(e); g.font = `${cs.fontSize} ${cs.fontFamily}`;
      const n = r.getBoundingClientRect(), t = c.querySelector('.totem .art').getBoundingClientRect(), k = c.getBoundingClientRect(), m = g.measureText(e.textContent);
      // Pie de las cifras tal como se dibujan (no el de su línea)
      const pie = n.top + (n.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent + m.actualBoundingBoxDescent;
      return { letra: parseFloat(cs.fontSize), dentro: n.left >= k.left && n.right <= k.right && t.bottom <= k.bottom, hueco: t.top - pie };
    }));
    const hueco = Math.min(...marcas.map((x) => x.hueco));
    check(hueco > 0 && marcas.every((x) => x.dentro && x.letra >= 13), `el número marcado se lee entero, con el tótem debajo (letra de ${marcas[0].letra.toFixed(1)} px, separación mínima ${hueco.toFixed(1)} px)`);
    await shot(m1, '0-carton');
    await casillas.nth(4).click();
    check(await m1.locator('.cell.marked').count() === 3, 'y se puede quitar la marca');
    const reac = (p, i) => p.locator('.emojis button').nth(i);
    check(await reac(m1, 0).isDisabled(), 'antes de empezar no se puede reaccionar');

    // ---- Reacciones ----
    const clave = `bingo:game:${SLUG}`;
    await tv.goto(BASE + `#/bombo/${SLUG}`);
    await tv.waitForSelector('.start');
    await tv.click('.start', { force: true }); // late: nunca está «quieto»
    await tv.waitForSelector('.count, .sale');
    // Orden a medida: primero el contenido y luego lo necesario para que Ana cante bingo en la bola 40.
    const nAna = await numeros(m1), nLuis = await numeros(m2);
    const preparar = (index, extra = {}) => tv.evaluate(({ clave, c, nAna, nLuis, index, extra }) => {
      const g = JSON.parse(localStorage.getItem(clave));
      const ultima = nAna.find((n) => !c.includes(n) && !nLuis.includes(n));
      const usados = new Set([...c, ...nAna]);
      const resto = Array.from({ length: 50 }, (_, i) => i + 1).filter((n) => !usados.has(n));
      const luisNo = resto.filter((n) => !nLuis.includes(n)), luisSi = resto.filter((n) => nLuis.includes(n));
      // A Luis no le sale ninguno en una racha larga: será el gafe
      const antes = [...c, ...nAna.filter((n) => n !== ultima && !c.includes(n)), ...luisNo, ...luisSi].filter((n) => n !== ultima);
      g.order = [...antes.slice(0, 39), ultima, ...antes.slice(39)];
      Object.assign(g, { index }, extra);
      localStorage.setItem(clave, JSON.stringify(g));
      return g.order;
    }, { clave, c: conContenido, nAna, nLuis, index, extra });
    await preparar(0);
    await tv.reload();
    await tv.click('.start', { force: true }); // late: nunca está «quieto»
    await tv.waitForSelector('.media', { timeout: 20000 });
    check(await reac(m1, 0).isDisabled(), 'mientras se ve el contenido, tampoco');
    const alto = (await m1.locator('.card').first().boundingBox()).y;
    await tv.waitForSelector('.reveal .title', { timeout: 10000 });
    check(await hasta(() => reac(m1, 0).isEnabled()) && await hasta(() => reac(m2, 0).isEnabled()), 'al revelarse, se abren en los dos móviles');
    check((await m1.locator('.card').first().boundingBox()).y === alto, 'y el cartón no se mueve de sitio');
    await reac(m1, 0).click();
    check(await hasta(async () => (await tv.locator('.reacciones span').allInnerTexts()).includes('🤣'), 1500), 'una reacción llega a la TV');
    for (let k = 0; k < 6; k++) { await reac(m1, k % 5).click(); await reac(m2, (k + 2) % 5).click(); }
    await shot(m1, '1-movil');
    check(await hasta(async () => (await emojis()) >= 8, 3000), 'las de dos móviles suben a la vez');
    await shot(tv, '2-reacciones');
    const enLineas = await tv.locator('.reveal .title').evaluate((e) => e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).fontSize));
    check(enLineas < 1.8, 'un título corto cabe en una línea');
    // No tapan el texto: están en el lateral y por detrás
    const caja = await tv.locator('.reacciones').boundingBox(), tit = await tv.locator('.reveal .title').boundingBox();
    check(caja.x > tit.x + tit.width, 'suben por el lateral, sin tapar el título');
    for (let k = 0; k < 7; k++) { await m2.locator('.me .tap').click(); }
    for (let k = 0; k < 14; k++) { await m1.locator('.me .tap').click({ delay: 10 }); }
    // La TV guarda el recuento al salir la bola siguiente: antes tienen que haber llegado todos
    check(await hasta(() => tv.evaluate(([a, l]) => window.__toques[a] === 14 && window.__toques[l] === 7, [ana, luis]), 15000), 'los toques llegan a la TV sin perderse');
    await tv.keyboard.press('ArrowRight'); // cuenta atrás
    check(await hasta(() => reac(m1, 0).isDisabled(), 8000), 'al salir la bola siguiente se cierran');
    check(await hasta(async () => (await emojis()) === 0, 8000), 'y la pantalla queda limpia');
    const toques = await tv.evaluate((c) => JSON.parse(localStorage.getItem(c)).toques, clave);
    check(toques[ana] === 14 && toques[luis] === 7, `los toques quedan contados para el premio (${JSON.stringify(toques)})`);

    // ---- Bingo de Ana en la bola 40 ----
    await preparar(39, { lineWinners: [luis], lineAt: 16 });
    await tv.reload();
    await tv.click('.start', { force: true }); // late: nunca está «quieto»
    await tv.waitForSelector('.board .cell.on >> nth=39', { timeout: 15000 });
    await m1.click('.shout-btns button:has-text("¡BINGO!")');
    await tv.waitForSelector('.vcard .cell.marked');
    check(await tv.locator('.vcard [data-totem="anis"]').count() === 12, 'la comprobación en la TV muestra el cartón sellado con su tótem');
    await sleep(500); await shot(tv, '2b-comprobacion');
    await tv.click('button:has-text("Dar bingo por bueno")');
    await tv.waitForSelector('.winners');
    check(await tv.locator('.winners').innerText().then((t) => t.includes(String(ana))), 'bingo dado a Ana');
    check(await reac(m1, 0).isDisabled(), 'con la partida terminada no hay reacciones');

    // ---- Premios ----
    await tv.click('button:has-text("Entregar los premios")', { force: true }); // late, como el de comenzar
    const paso = async (titulo, nombre, dato, captura) => {
      await tv.waitForSelector(`.entrega h1:has-text("${titulo}")`);
      check(await tv.locator('.entrega .quien strong').count() === 0, `«${titulo}»: primero el sobre, sin decir quién`);
      if (captura === 'gafe') { await sleep(1200); await shot(tv, '3-sobre'); }
      await tv.keyboard.press('ArrowRight');
      const quien = await tv.locator('.entrega .quien').innerText();
      check(quien.includes(nombre) && dato.test(quien), `  y se abre: ${quien.replace(/\n/g, ' · ')}`);
      await sleep(2300); await shot(tv, `4-${captura}`);
      const [fig, sob, tit] = await Promise.all(['.sale .art, .sale img', '.sobre', '.entrega .motivo'].map((s) => tv.locator(s).first().boundingBox()));
      check(sob.y - fig.y > fig.height * 0.4 && fig.y >= tit.y + tit.height - 4, '  la figura asoma del sobre y no llega al título');
      await tv.keyboard.press('ArrowRight');
    };
    await paso('La fábrica de recuerdos', 'Ana', /3 contenidos/, 'contenido');
    await paso('El más pesado', 'Ana García', /14 toques/, 'pesado');
    await paso('El gafe de la noche', 'Luis', /\d+ bolas seguidas/, 'gafe');
    await tv.waitForSelector('.palmares, .entrega h1:has-text("a una")');
    if (await tv.locator('.entrega').count()) { await tv.keyboard.press('ArrowRight'); await sleep(300); await tv.keyboard.press('ArrowRight'); }
    await tv.waitForSelector('.palmares');
    const lis = await tv.locator('.palmares li').count();
    check(lis >= 3, `palmarés final con ${lis} premios`);
    await sleep(2500); await shot(tv, '5-palmares');
    const abajo = await tv.locator('.palmares').boundingBox(), globo = await tv.locator('.presentador .bocadillo').first().boundingBox().catch(() => null);
    check(!globo || abajo.y + abajo.height <= globo.y + 4, 'el bocadillo del presentador no tapa el palmarés');
    await tv.keyboard.press('ArrowRight'); await tv.keyboard.press('r'); await tv.keyboard.press('v');
    check(await tv.locator('.palmares').count() === 1 && await tv.locator('.modal').count() === 0, 'el palmarés se queda aunque se pulsen teclas');
    await tv.reload();
    await tv.click('.start', { force: true }); // late: nunca está «quieto»
    check(await hasta(() => tv.locator('button:has-text("Entregar los premios")').count()), 'si se recarga la pantalla, se pueden volver a entregar');

    // ---- Ensayo ----
    await tv.goto(BASE + '#/premios');
    await tv.click('button:has-text("Simular una partida")');
    await tv.waitForSelector('.entrega');
    for (let k = 0; k < 9 && !(await tv.locator('.palmares').count()); k++) { await tv.click('button:has-text("Siguiente paso")'); await sleep(150); }
    check(await tv.locator('.palmares').count() === 1, 'la página de ensayo recorre todos los premios');
    await tv.click('button:has-text("Varios móviles a la vez")');
    await sleep(900);
    check(await emojis() > 3, 'y prueba las reacciones');
    await shot(tv, '6-ensayo');
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
    for (const [i, p] of ctx.pages().entries()) await shot(p, `zz-error-${i}`).catch(() => {});
  } finally {
    console.log('Errores de consola:', errors.length, errors.slice(0, 5));
    if (errors.length) process.exitCode = 1;
    await browser.close();
    server?.kill();
  }
})();
