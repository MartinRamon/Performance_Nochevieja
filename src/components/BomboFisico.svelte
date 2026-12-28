<script lang="ts">
  // Mesa de billar pintada en canvas: marco de madera y latón, tapete verde torneo, 6 troneras,
  // bola blanca, taco que apunta y rompe el triángulo, y las bolas numeradas restantes.
  import { onDestroy, onMount } from 'svelte';
  import {
    BOLA_R, BomboFisico, MESA_X, MESA_Y, TRONERAS, TUBO, type Modo,
  } from '../lib/bomboFisico';

  let {
    numeros, modo = 'reposo', size = 560, extraer = null, pausado = false, onSale,
  }: {
    /** Bolas sobre la mesa (incluida la que está saliendo). */
    numeros: number[];
    modo?: Modo;
    /** Ancho en píxeles (relación 560 × 340). */
    size?: number;
    /** Número que debe salir ahora (o null). */
    extraer?: number | null;
    pausado?: boolean;
    /** La bola ha salido por la tronera; `dx`, `dy`: tronera respecto al centro de la mesa, en px. */
    onSale?: (n: number, boca: { dx: number; dy: number }) => void;
  } = $props();

  // Mundo: mesa con bandas y marco exterior en [-280, 280] × [-170, 170].
  const ANCHO = 560, ALTO = 340;
  // Paleta clásica de bolas de billar por decena (1–10 oro, 11–20 rojo, 21–30 azul, 31–40 morado, 41–50 naranja).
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
    // Banda rayada en las bolas pares para estética auténtica de billar (lisas y rayadas)
    if (n % 2 === 0) {
      x.save();
      x.beginPath(); x.arc(d / 2, d / 2, r, 0, Math.PI * 2); x.clip();
      x.fillStyle = 'rgba(255, 252, 240, .86)';
      x.fillRect(0, d / 2 - r, d, r * 0.42);
      x.fillRect(0, d / 2 + r * 0.58, d, r * 0.42);
      x.restore();
    }
    // Ventana blanca central con número
    x.fillStyle = '#fffdf8';
    x.beginPath(); x.arc(d / 2, d / 2, r * 0.58, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#1d102c';
    x.font = `${Math.round(r * (n >= 10 ? 0.62 : 0.76))}px Bungee, "Fredoka Variable", sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(String(n), d / 2, d / 2 + r * 0.06);
    // Reflejo brillante de laca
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
    // Puntito rojo clásico de bola blanca de torneo
    x.fillStyle = '#d92828';
    x.beginPath(); x.arc(d / 2 + r * 0.26, d / 2 - r * 0.12, Math.max(1.5, r * 0.14), 0, Math.PI * 2); x.fill();
    spriteBlanca = c;
    return c;
  }

  // Capas estáticas de la mesa (madera, tapete, troneras, diamantes) pre-pintadas una sola vez por tamaño.
  let mesaCapa: { clave: string; img: HTMLCanvasElement } | null = null;
  function hazMesa(w: number, h: number, s: number) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d')!;
    x.setTransform(s, 0, 0, s, (ANCHO / 2) * s, (ALTO / 2) * s);

    // Sombra bajo la mesa
    x.fillStyle = 'rgba(0, 0, 0, .55)';
    roundRect(x, -MESA_X - 30, -MESA_Y - 26, (MESA_X + 30) * 2, (MESA_Y + 30) * 2, 24);
    x.fill();

    // Marco exterior de madera de caoba
    const mad = x.createLinearGradient(0, -MESA_Y - 32, 0, MESA_Y + 32);
    mad.addColorStop(0, '#7c3a18'); mad.addColorStop(0.5, '#52220b'); mad.addColorStop(1, '#361405');
    x.fillStyle = mad;
    roundRect(x, -MESA_X - 30, -MESA_Y - 30, (MESA_X + 30) * 2, (MESA_Y + 30) * 2, 22);
    x.fill();
    x.lineWidth = 2.5;
    x.strokeStyle = 'rgba(247, 201, 72, .55)';
    roundRect(x, -MESA_X - 29, -MESA_Y - 29, (MESA_X + 29) * 2, (MESA_Y + 29) * 2, 21);
    x.stroke();

    // Bandas interiores verdes oscuras (cushions)
    x.fillStyle = '#093d24';
    roundRect(x, -MESA_X - 10, -MESA_Y - 10, (MESA_X + 10) * 2, (MESA_Y + 10) * 2, 10);
    x.fill();

    // Tapete verde esmeralda con foco cenital de lámpara de billar
    const tap = x.createRadialGradient(0, -10, 20, 0, 0, MESA_X * 1.15);
    tap.addColorStop(0, '#168551'); tap.addColorStop(0.65, '#0e633c'); tap.addColorStop(1, '#083d25');
    x.fillStyle = tap;
    roundRect(x, -MESA_X, -MESA_Y, MESA_X * 2, MESA_Y * 2, 6);
    x.fill();

    // Línea de saque (baulk line) y punto del triángulo
    x.strokeStyle = 'rgba(255, 255, 255, .24)';
    x.lineWidth = 1.6;
    x.beginPath(); x.moveTo(-158, -MESA_Y + 8); x.lineTo(-158, MESA_Y - 8); x.stroke();
    x.beginPath(); x.arc(-158, 0, 32, Math.PI / 2, -Math.PI / 2); x.stroke();
    x.fillStyle = 'rgba(255, 255, 255, .35)';
    x.beginPath(); x.arc(96, 0, 3.2, 0, Math.PI * 2); x.fill();

    // Sombra interior de las bandas sobre el tapete
    x.lineWidth = 6;
    x.strokeStyle = 'rgba(0, 0, 0, .28)';
    roundRect(x, -MESA_X + 2, -MESA_Y + 2, MESA_X * 2 - 4, MESA_Y * 2 - 4, 5);
    x.stroke();

    // Diamantes dorados de puntería en el marco de madera
    x.fillStyle = '#f7c948';
    for (const dx of [-165, -82, 82, 165]) {
      for (const dy of [-MESA_Y - 20, MESA_Y + 20]) {
        x.beginPath();
        x.moveTo(dx, dy - 3.5); x.lineTo(dx + 3.5, dy); x.lineTo(dx, dy + 3.5); x.lineTo(dx - 3.5, dy);
        x.closePath(); x.fill();
      }
    }
    for (const dy of [-62, 62]) {
      for (const dx of [-MESA_X - 20, MESA_X + 20]) {
        x.beginPath();
        x.moveTo(dx, dy - 3.5); x.lineTo(dx + 3.5, dy); x.lineTo(dx, dy + 3.5); x.lineTo(dx - 3.5, dy);
        x.closePath(); x.fill();
      }
    }

    // 6 troneras con aro de latón (la superior derecha brilla sutilmente como salida)
    TRONERAS.forEach((p, i) => {
      const esSalida = i === 2;
      x.fillStyle = esSalida ? '#f7c948' : '#b8860b';
      x.beginPath(); x.arc(p.x, p.y, 19, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#07040b';
      x.beginPath(); x.arc(p.x, p.y, 14.5, 0, Math.PI * 2); x.fill();
      if (esSalida) {
        x.strokeStyle = 'rgba(255, 229, 153, .85)';
        x.lineWidth = 2;
        x.beginPath(); x.arc(p.x, p.y, 17, 0, Math.PI * 2); x.stroke();
      }
    });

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

    // Destello radial en el punto de impacto al romper el triángulo
    if (taco && taco.impacto > 0.02) {
      const r = 16 + (1 - taco.impacto) * 65;
      const g = x.createRadialGradient(8, 0, 4, 8, 0, r);
      g.addColorStop(0, `rgba(255, 244, 190, ${taco.impacto * 0.75})`);
      g.addColorStop(1, 'rgba(255, 224, 138, 0)');
      x.fillStyle = g;
      x.beginPath(); x.arc(8, 0, r, 0, Math.PI * 2); x.fill();
    }

    // Bolas numeradas (la elegida por encima con halo dorado)
    const v = fisica?.vista() ?? [];
    let sale: (typeof v)[number] | null = null;
    for (const b of v) {
      if (b.saliendo) { sale = b; continue; }
      dibujaBola(x, b.n, b.x, b.y, b.a, s);
    }

    // Bola blanca
    if (taco?.blanca.visible) {
      const sp = blancaSprite(s);
      const d = sp.width / s;
      x.fillStyle = 'rgba(0, 0, 0, .35)';
      x.beginPath(); x.ellipse(taco.blanca.x + 2, taco.blanca.y + 3, BOLA_R, BOLA_R * 0.85, 0, 0, Math.PI * 2); x.fill();
      x.drawImage(sp, taco.blanca.x - d / 2, taco.blanca.y - d / 2, d, d);
    }

    // Bola elegida con halo dorado visible rumbo a la tronera
    if (sale) dibujaBola(x, sale.n, sale.x, sale.y, sale.a, s, true);

    // Taco de billar apuntando desde la izquierda hacia la blanca
    if (taco?.tacoVisible) {
      const tipX = taco.blanca.x - BOLA_R - 4 - taco.retroceso;
      const buttX = tipX - 170;
      const y = taco.blanca.y;
      // Sombra del taco
      x.strokeStyle = 'rgba(0, 0, 0, .35)';
      x.lineWidth = 7;
      x.lineCap = 'round';
      x.beginPath(); x.moveTo(buttX, y + 6); x.lineTo(tipX, y + 6); x.stroke();
      // Empuñadura oscura
      x.strokeStyle = '#24130a';
      x.lineWidth = 8.5;
      x.beginPath(); x.moveTo(buttX, y); x.lineTo(buttX + 68, y); x.stroke();
      // Flecha de madera de arce
      x.strokeStyle = '#e5be82';
      x.lineWidth = 5.2;
      x.beginPath(); x.moveTo(buttX + 68, y); x.lineTo(tipX - 6, y); x.stroke();
      // Virola blanca y suela con tiza azul
      x.strokeStyle = '#ffffff';
      x.lineWidth = 4.6;
      x.beginPath(); x.moveTo(tipX - 6, y); x.lineTo(tipX - 2, y); x.stroke();
      x.strokeStyle = '#38b6ff';
      x.lineWidth = 4.6;
      x.beginPath(); x.moveTo(tipX - 2, y); x.lineTo(tipX, y); x.stroke();
      // Anillo dorado decorativo
      x.strokeStyle = '#f7c948';
      x.lineWidth = 6.5;
      x.beginPath(); x.moveTo(buttX + 66, y); x.lineTo(buttX + 70, y); x.stroke();
    }
  }

  function dibujaBola(x: CanvasRenderingContext2D, n: number, bx: number, by: number, a: number, s: number, brilla = false) {
    const sp = sprite(n, s);
    const d = sp.width / s;
    // Sombra de contacto sobre el tapete
    x.fillStyle = 'rgba(0, 0, 0, .35)';
    x.beginPath(); x.ellipse(bx + 2, by + 3, BOLA_R, BOLA_R * 0.85, 0, 0, Math.PI * 2); x.fill();
    if (brilla) {
      const h = x.createRadialGradient(bx, by, BOLA_R * 0.5, bx, by, BOLA_R * 2.8);
      h.addColorStop(0, 'rgba(255, 246, 190, .95)'); h.addColorStop(1, 'rgba(255, 224, 138, 0)');
      x.fillStyle = h;
      x.beginPath(); x.arc(bx, by, BOLA_R * 2.8, 0, Math.PI * 2); x.fill();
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
    if (pausado && !sucio) return;
    sucio = false;
    if (!pausado) fisica.avanzar(dt);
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
    fisica.extraer(n, (m) => {
      const fin = TUBO[TUBO.length - 1];
      onSale?.(m, { dx: fin.x * escala, dy: fin.y * escala });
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
