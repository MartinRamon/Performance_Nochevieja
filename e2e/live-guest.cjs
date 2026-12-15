// Parte "invitado" de la prueba contra la web publicada y Supabase real.
// Uso: node e2e/live-guest.cjs "<enlace de subida con ?c=CODIGO>"
const { chromium } = require('playwright');
const path = require('path');
const MEDIA = path.join(__dirname, 'media');
const url = process.argv[2];
if (!url) { console.error('Falta el enlace de subida'); process.exit(1); }
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 } });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.waitForSelector('#cat', { timeout: 20000 });
  const cats = (await p.locator('#cat option').allInnerTexts()).filter((t) => !t.startsWith('—'));
  console.log(`Categorías visibles: ${cats.length}`);
  await p.fill('#name', 'Prueba Claude');
  const kinds = ['img0.png', 'vid0.webm', 'aud0.mp3', null, 'img1.png', 'vid1.webm', 'aud1.mp3', null];
  let n = 0;
  for (const [i, cat] of cats.entries()) {
    const f = kinds[i % kinds.length];
    await p.selectOption('#cat', { label: cat });
    if (f) {
      await p.click('button:has-text("Foto, vídeo o audio")');
      await p.setInputFiles('input[type=file]', path.join(MEDIA, f));
      if (!f.endsWith('.png')) { await p.waitForSelector('text=Recorte', { timeout: 15000 }); await p.locator('#cs').fill('1'); await p.locator('#ce').fill('6'); }
    } else {
      await p.click('button:has-text("Texto")');
      await p.fill('#txt', `Frase de prueba para la categoría ${cat}`);
    }
    await p.fill('#title', `Prueba ${i + 1} (${f ? f.split('.')[1] : 'texto'})`);
    await p.click('button:has-text("Enviar")');
    n++;
    try { await p.waitForSelector(`text=Tus envíos (${n})`, { timeout: 60000 }); }
    catch { console.log('Fallo en envío', n, await p.locator('.error').allInnerTexts()); process.exitCode = 1; break; }
  }
  console.log(`Enviados: ${n} / ${cats.length}`);
  await p.screenshot({ path: path.join(__dirname, 'out', 'live-guest.png') });
  console.log('Errores JS:', errs.length ? errs : 'ninguno');
  await b.close();
})();
