<script lang="ts">
  // Mesa de billar amplia pintada en canvas: marco de madera de nogal y latón, tapete verde torneo,
  // 6 troneras (con anillo luminoso en la de salida), bola blanca, taco, estela dorada de la bola
  // elegida y retorno magnético suave al triángulo tras cada extracción.
  import { onDestroy, onMount } from 'svelte';
  import {
    BLANCA_INICIO, BOLA_R, BomboFisico, MESA_X, MESA_Y, TRONERAS, type Modo,
  } from '../lib/bomboFisico';

  let {
    numeros, modo = 'reposo', size = 680, extraer = null, pausado = false, quieto = false, onSale,
  }: {
    /** Bolas sobre la mesa (incluida la que está saliendo). */
    numeros: number[];
    modo?: Modo;
    /** Ancho en píxeles (relación 680 × 420). */
    size?: number;
    /** Número que debe salir ahora (o null). */
    extraer?: number | null;
    /** Pausa real de la partida: congela incluso el retorno magnético. */
    pausado?: boolean;
    /** La bola ya está fuera: deja terminar el retorno magnético y luego detiene el bucle (0 % CPU). */
    quieto?: boolean;
    /** La bola ha salido por la tronera; `dx`, `dy`: tronera respecto al centro de la mesa, en px. */
    onSale?: (n: number, boca: { dx: number; dy: number }) => void;
  } = $props();

  const ANCHO = 680, ALTO = 420;
  // Paleta clásica de bolas de billar por decena.
  const COLORES = [
    ['#fff4b8', '#f7c948', '#a36b00'],
    ['#ffb3b3', '#e02835', '#7d0914'],
    ['#b8e1ff', '#1e78e8', '#09347a'],
    ['#e8c7ff', '#8e38d9', '#431173'],
    ['#ffd4a8', '#f27816', '#8c3504'],
  ];

  let canvas: HTMLCanvasElement;
  let fisica: BomboFisico | null = null;
  let raf = 0, ultimo = 0, extrayendo: number | null = null, sucio = true;
  let sprites = new Map<number, HTMLCanvasElement>();
  let spriteBlanca: HTMLCanvasElement | null = null;
  let spriteEscala = 0;
  const reducido = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const escala = $derived(size / ANCHO);
  const alto = $derived(Math.round(size * (ALTO / ANCHO)));

  function sprite(n: number, s: number): HTMLCanvasElement {
    if (spriteEscala !== s) { sprites = new Map(); spriteBlanca = null; spriteEscala = s; }
    let c = sprites.get(n);
    if (c) return c;
    const r = BOLA_R * s, d = Math.ceil(r * 2 + 2);
    c = document.createElement('canvas');
    c.width = c.height = d;
    const x = c.getContext('2d')!;
    const [c1, c2, c3] = COLORES[Math.floor((n - 1) / 10) % COLORES.length];
    const gr = x.createRadialGradient(d / 2 - r * 0.34, d / 2 - r * 0.38, r * 0.1, d / 2, d / 2, r);
    gr.addColorStop(0, c1); gr.addColorStop(0.5, c2); gr.addColorStop(1, c3);
    x.fillStyle = gr;
    x.beginPath(); x.arc(d / 2, d / 2, r, 0, Math.PI * 2); x.fill();
    if (n % 2 === 0) {
      x.save();
      x.beginPath(); x.arc(d / 2, d / 2, r, 0, Math.PI * 2); x.clip();
      x.fillStyle = 'rgba(255, 252, 240, .86)';
      x.fillRect(0, d / 2 - r, d, r * 0.42);
      x.fillRect(0, d / 2 + r * 0.58, d, r * 0.42);
      x.restore();
    }
    x.fillStyle = '#fffdf8';
    x.beginPath(); x.arc(d / 2, d / 2, r * 0.58, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#1d102c';
    x.font = `${Math.round(r * (n >= 10 ? 0.62 : 0.76))}px Bungee, "Fredoka Variable", sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(String(n), d / 2, d / 2 + r * 0.06);
    x.fillStyle = 'rgba(255, 255, 255, .42)';
    x.beginPath(); x.ellipse(d / 2 - r * 0.32, d / 2 - r * 0.36, r * 0.24, r * 0.14, -0.6, 0, Math.PI * 2); x.fill();
    sprites.set(n, c);
    return c;
  }

  function blancaSprite(s: number): HTMLCanvasElement {
    if (spriteEscala !== s) { sprites = new Map(); spriteBlanca = null; spriteEscala = s; }
    if (spriteBlanca) return spriteBlanca;
    const r = BOLA_R * s, d = Math.ceil(r * 2 + 2);
    const c = document.createElement('canvas');
    c.width = c.height = d;
    const x = c.getContext('2d')!;
    const gr = x.createRadialGradient(d / 2 - r * 0.35, d / 2 - r * 0.38, r * 0.08, d / 2, d / 2, r);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.65, '#f2eee4'); gr.addColorStop(1, '#b8b0a0');
    x.fillStyle = gr;
    x.beginPath(); x.arc(d / 2, d / 2, r, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#d92828';
    x.beginPath(); x.arc(d / 2 + r * 0.26, d / 2 - r * 0.12, Math.max(1.5, r * 0.14), 0, Math.PI * 2); x.fill();
    spriteBlanca = c;
    return c;
  }

  let mesaCapa: { clave: string; img: HTMLCanvasElement } | null = null;
  function hazMesa(w: number, h: number, s: number) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d')!;
    x.setTransform(s, 0, 0, s, (ANCHO / 2) * s, (ALTO / 2) * s);

    // Sombra bajo la mesa
    x.fillStyle = 'rgba(0, 0, 0, .62)';
    roundRect(x, -MESA_X - 36, -MESA_Y - 30, (MESA_X + 36) * 2, (MESA_Y + 34) * 2, 26);
    x.fill();

    // Marco exterior de nogal oscuro con perfil de latón cepillado
    const mad = x.createLinearGradient(0, -MESA_Y - 36, 0, MESA_Y + 36);
    mad.addColorStop(0, '#5e2c14'); mad.addColorStop(0.5, '#3d1a0a'); mad.addColorStop(1, '#240d04');
    x.fillStyle = mad;
    roundRect(x, -MESA_X - 34, -MESA_Y - 34, (MESA_X + 34) * 2, (MESA_Y + 34) * 2, 24);
    x.fill();
    x.lineWidth = 2.5;
    x.strokeStyle = 'rgba(247, 201, 72, .52)';
    roundRect(x, -MESA_X - 33, -MESA_Y - 33, (MESA_X + 33) * 2, (MESA_Y + 33) * 2, 23);
    x.stroke();

    // Bandas interiores verdes oscuras
    x.fillStyle = '#083a22';
    roundRect(x, -MESA_X - 12, -MESA_Y - 12, (MESA_X + 12) * 2, (MESA_Y + 12) * 2, 11);
    x.fill();

    // Tapete verde esmeralda con luz cenital cálida de lámpara de billar
    const tap = x.createRadialGradient(0, -14, 24, 0, 0, MESA_X * 1.15);
    tap.addColorStop(0, '#168c55'); tap.addColorStop(0.62, '#0d653d'); tap.addColorStop(1, '#073c24');
    x.fillStyle = tap;
    roundRect(x, -MESA_X, -MESA_Y, MESA_X * 2, MESA_Y * 2, 7);
    x.fill();

    // Línea de saque y punto del triángulo
    x.strokeStyle = 'rgba(255, 255, 255, .24)';
    x.lineWidth = 1.6;
    x.beginPath(); x.moveTo(BLANCA_INICIO.x, -MESA_Y + 10); x.lineTo(BLANCA_INICIO.x, MESA_Y - 10); x.stroke();
    x.beginPath(); x.arc(BLANCA_INICIO.x, 0, 38, Math.PI / 2, -Math.PI / 2); x.stroke();
    x.fillStyle = 'rgba(255, 255, 255, .36)';
    x.beginPath(); x.arc(88, 0, 3.5, 0, Math.PI * 2); x.fill();

    // Sombra interior de las bandas
    x.lineWidth = 7;
    x.strokeStyle = 'rgba(0, 0, 0, .28)';
    roundRect(x, -MESA_X + 2, -MESA_Y + 2, MESA_X * 2 - 4, MESA_Y * 2 - 4, 6);
    x.stroke();

    // Diamantes de latón en el marco
    x.fillStyle = '#f7c948';
    for (const dx of [-205, -102, 102, 205]) {
      for (const dy of [-MESA_Y - 23, MESA_Y + 23]) {
        x.beginPath();
        x.moveTo(dx, dy - 3.6); x.lineTo(dx + 3.6, dy); x.lineTo(dx, dy + 3.6); x.lineTo(dx - 3.6, dy);
        x.closePath(); x.fill();
      }
    }
    for (const dy of [-76, 76]) {
      for (const dx of [-MESA_X - 23, MESA_X + 23]) {
        x.beginPath();
        x.moveTo(dx, dy - 3.6); x.lineTo(dx + 3.6, dy); x.lineTo(dx, dy + 3.6); x.lineTo(dx - 3.6, dy);
        x.closePath(); x.fill();
      }
    }

    // 6 troneras con aro de latón uniforme (la elegida se ilumina en cada turno)
    for (const p of TRONERAS) {
      x.fillStyle = '#c9961e';
      x.beginPath(); x.arc(p.x, p.y, 21, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#06040a';
      x.beginPath(); x.arc(p.x, p.y, 16, 0, Math.PI * 2); x.fill();
    }

    return { clave: `${w}x${h}`, img: c };
  }

  function roundRect(x: CanvasRenderingContext2D, rx: number, ry: number, rw: number, rh: number, r: number) {
    x.beginPath();
    x.moveTo(rx + r, ry);
    x.arcTo(rx + rw, ry, rx + rw, ry + rh, r);
    x.arcTo(rx + rw, ry + rh, rx, ry + rh, r);
    x.arcTo(rx, ry + rh, rx, ry, r);
    x.arcTo(rx, ry, rx + rw, ry, r);
    x.closePath();
  }

  function pintar() {
    const x = canvas.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const s = escala * dpr;
    const w = Math.round(size * dpr), h = Math.round(alto * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (mesaCapa?.clave !== `${w}x${h}`) mesaCapa = hazMesa(w, h, s);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, w, h);
    x.drawImage(mesaCapa.img, 0, 0);

    x.setTransform(s, 0, 0, s, (ANCHO / 2) * s, (ALTO / 2) * s);
    const taco = fisica?.estadoTaco();

    // Anillo dorado brillante en la tronera elegida para este turno
    if (taco && taco.troneraActiva != null) {
      const p = TRONERAS[taco.troneraActiva];
      const halo = x.createRadialGradient(p.x, p.y, 12, p.x, p.y, 46);
      halo.addColorStop(0, 'rgba(255, 229, 153, .78)');
      halo.addColorStop(1, 'rgba(247, 201, 72, 0)');
      x.fillStyle = halo;
      x.beginPath(); x.arc(p.x, p.y, 46, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(255, 232, 160, .9)';
      x.lineWidth = 2.6;
      x.beginPath(); x.arc(p.x, p.y, 21, 0, Math.PI * 2); x.stroke();
    }

    // Pulso magnético sutil al recolocarse el triángulo en rewind
    if (taco && taco.rebobinado > 0) {
      const op = Math.sin(taco.rebobinado * Math.PI) * 0.45;
      const r = 130 * (1 - taco.rebobinado * 0.45);
      x.strokeStyle = `rgba(120, 255, 195, ${op})`;
      x.lineWidth = 3;
      x.beginPath(); x.arc(92, 0, r, 0, Math.PI * 2); x.stroke();
    }

    // Destello de impacto al romper el triángulo
    if (taco && taco.impacto > 0.02) {
      const r = 18 + (1 - taco.impacto) * 78;
      const g = x.createRadialGradient(4, 0, 4, 4, 0, r);
      g.addColorStop(0, `rgba(255, 244, 190, ${taco.impacto * 0.8})`);
      g.addColorStop(1, 'rgba(255, 224, 138, 0)');
      x.fillStyle = g;
      x.beginPath(); x.arc(4, 0, r, 0, Math.PI * 2); x.fill();
    }

    // Estela dorada de la bola elegida para distinguirla al vuelo
    if (taco && taco.estela.length > 1) {
      for (let i = 1; i < taco.estela.length; i++) {
        const u = i / taco.estela.length;
        x.strokeStyle = `rgba(255, 229, 140, ${u * 0.65})`;
        x.lineWidth = BOLA_R * 1.45 * u;
        x.lineCap = 'round';
        x.beginPath();
        x.moveTo(taco.estela[i - 1].x, taco.estela[i - 1].y);
        x.lineTo(taco.estela[i].x, taco.estela[i].y);
        x.stroke();
      }
    }

    const v = fisica?.vista() ?? [];
    let sale: (typeof v)[number] | null = null;
    for (const b of v) {
      if (b.saliendo) { sale = b; continue; }
      dibujaBola(x, b.n, b.x, b.y, b.a, s);
    }

    if (taco?.blanca.visible) {
      const sp = blancaSprite(s);
      const d = sp.width / s;
      x.fillStyle = 'rgba(0, 0, 0, .35)';
      x.beginPath(); x.ellipse(taco.blanca.x + 2, taco.blanca.y + 3, BOLA_R, BOLA_R * 0.85, 0, 0, Math.PI * 2); x.fill();
      x.drawImage(sp, taco.blanca.x - d / 2, taco.blanca.y - d / 2, d, d);
    }

    if (sale) dibujaBola(x, sale.n, sale.x, sale.y, sale.a, s, true);

    if (taco?.tacoVisible) {
      const tipX = taco.blanca.x - BOLA_R - 4 - taco.retroceso;
      const buttX = tipX - 190;
      const y = taco.blanca.y;
      x.strokeStyle = 'rgba(0, 0, 0, .35)';
      x.lineWidth = 7.5;
      x.lineCap = 'round';
      x.beginPath(); x.moveTo(buttX, y + 6); x.lineTo(tipX, y + 6); x.stroke();
      x.strokeStyle = '#24130a';
      x.lineWidth = 9;
      x.beginPath(); x.moveTo(buttX, y); x.lineTo(buttX + 76, y); x.stroke();
      x.strokeStyle = '#e5be82';
      x.lineWidth = 5.4;
      x.beginPath(); x.moveTo(buttX + 76, y); x.lineTo(tipX - 6, y); x.stroke();
      x.strokeStyle = '#ffffff';
      x.lineWidth = 4.8;
      x.beginPath(); x.moveTo(tipX - 6, y); x.lineTo(tipX - 2, y); x.stroke();
      x.strokeStyle = '#38b6ff';
      x.lineWidth = 4.8;
      x.beginPath(); x.moveTo(tipX - 2, y); x.lineTo(tipX, y); x.stroke();
      x.strokeStyle = '#f7c948';
      x.lineWidth = 7;
      x.beginPath(); x.moveTo(buttX + 74, y); x.lineTo(buttX + 78, y); x.stroke();
    }
  }

  function dibujaBola(x: CanvasRenderingContext2D, n: number, bx: number, by: number, a: number, s: number, brilla = false) {
    const sp = sprite(n, s);
    const d = sp.width / s;
    x.fillStyle = 'rgba(0, 0, 0, .35)';
    x.beginPath(); x.ellipse(bx + 2, by + 3, BOLA_R, BOLA_R * 0.85, 0, 0, Math.PI * 2); x.fill();
    if (brilla) {
      const h = x.createRadialGradient(bx, by, BOLA_R * 0.5, bx, by, BOLA_R * 3.1);
      h.addColorStop(0, 'rgba(255, 246, 190, .98)'); h.addColorStop(1, 'rgba(255, 224, 138, 0)');
      x.fillStyle = h;
      x.beginPath(); x.arc(bx, by, BOLA_R * 3.1, 0, Math.PI * 2); x.fill();
    }
    x.save();
    x.translate(bx, by); x.rotate(a);
    x.drawImage(sp, -d / 2, -d / 2, d, d);
    x.restore();
  }

  function bucle(t: number) {
    raf = requestAnimationFrame(bucle);
    const dt = ultimo ? Math.min(100, t - ultimo) : 16.7;
    ultimo = t;
    if (!fisica || document.hidden) return;
    // En pausa se congela todo; con la bola fuera (`quieto`), deja completar el retorno magnético y luego descansa.
    const parado = pausado || (quieto && !fisica.rebobinando);
    if (parado && !sucio) return;
    sucio = false;
    if (!parado) fisica.avanzar(dt);
    pintar();
  }

  let destroyed = false;

  onMount(() => {
    fisica = new BomboFisico(numeros);
    fisica.avanzar(0);
    document.fonts?.ready.then(() => {
      if (destroyed) return;
      sprites = new Map();
      spriteBlanca = null;
      spriteEscala = 0;
      sucio = true;
    });
    raf = requestAnimationFrame(bucle);
  });
  onDestroy(() => { destroyed = true; cancelAnimationFrame(raf); fisica?.destruir(); fisica = null; });

  $effect(() => { const ns = numeros; fisica?.sincronizar(ns); sucio = true; });
  $effect(() => { void size; sucio = true; });
  $effect(() => { if (fisica) fisica.modo = reducido ? 'reposo' : modo; });
  $effect(() => {
    const n = extraer;
    if (n == null) {
      extrayendo = null;
      if (fisica?.extrayendo != null) { fisica.cancelarExtraccion(); sucio = true; }
      return;
    }
    if (n === extrayendo || !fisica) return;
    extrayendo = n;
    fisica.extraer(n, (m, salida) => {
      onSale?.(m, { dx: salida.x * escala, dy: salida.y * escala });
    });
  });
</script>

<div class="bombo-fis" style="width:{size}px; height:{alto}px" role="img" aria-label="Mesa de billar con {numeros.length} bolas">
  <canvas bind:this={canvas} style="width:{size}px; height:{alto}px" aria-hidden="true"></canvas>
</div>

<style>
  .bombo-fis { position: relative; flex: none; }
  canvas { display: block; }
</style>
