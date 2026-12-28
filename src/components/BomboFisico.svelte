<script lang="ts">
  // Bombo de aire pintado en canvas: esfera de cristal, soplador, tubo de salida y las bolas que
  // quedan (la física está en src/lib/bomboFisico.ts). Solo decora: el número ya está decidido.
  import { onDestroy, onMount } from 'svelte';
  import { BOLA_R, BomboFisico, RADIO, TUBO, type Modo } from '../lib/bomboFisico';

  let {
    numeros, modo = 'reposo', size = 340, extraer = null, pausado = false, onSale,
  }: {
    /** Bolas dentro del bombo (incluida la que está saliendo). */
    numeros: number[];
    modo?: Modo;
    /** Ancho en píxeles. */
    size?: number;
    /** Número que debe salir ahora (o null). */
    extraer?: number | null;
    pausado?: boolean;
    /** La bola ha llegado a la boca del tubo; `dx`, `dy`: boca respecto al centro de la esfera, en px. */
    onSale?: (n: number, boca: { dx: number; dy: number }) => void;
  } = $props();

  // Mundo: x en [-230, 230]; y desde lo alto del tubo (-315) hasta el pie (275).
  const ANCHO = 460, ARRIBA = 315, ALTO = 590;
  const COLORES = [
    ['#fff6d5', '#f7c948', '#a8740b'],
    ['#ffd6ec', '#ff4fa3', '#8d0d4f'],
    ['#d7fbff', '#3be8ff', '#0b6b7a'],
  ];

  let canvas: HTMLCanvasElement;
  let fisica: BomboFisico | null = null;
  let raf = 0, ultimo = 0, extrayendo: number | null = null, sucio = true;
  let sprites = new Map<number, HTMLCanvasElement>();
  let spriteEscala = 0;
  const reducido = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const escala = $derived(size / ANCHO);
  const alto = $derived(Math.round(size * (ALTO / ANCHO)));

  function sprite(n: number, s: number): HTMLCanvasElement {
    if (spriteEscala !== s) { sprites = new Map(); spriteEscala = s; }
    let c = sprites.get(n);
    if (c) return c;
    const r = BOLA_R * s, d = Math.ceil(r * 2 + 2);
    c = document.createElement('canvas');
    c.width = c.height = d;
    const x = c.getContext('2d')!;
    const [c1, c2, c3] = COLORES[Math.floor((n - 1) / 10) % 3];
    const gr = x.createRadialGradient(d / 2 - r * 0.35, d / 2 - r * 0.4, r * 0.1, d / 2, d / 2, r);
    gr.addColorStop(0, c1); gr.addColorStop(0.5, c2); gr.addColorStop(1, c3);
    x.fillStyle = gr;
    x.beginPath(); x.arc(d / 2, d / 2, r, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#fffdf6';
    x.beginPath(); x.arc(d / 2, d / 2, r * 0.58, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#241040';
    x.font = `${Math.round(r * (n >= 10 ? 0.62 : 0.75))}px Bungee, "Fredoka Variable", sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(String(n), d / 2, d / 2 + r * 0.05);
    sprites.set(n, c);
    return c;
  }

  function trazoTubo(x: CanvasRenderingContext2D) {
    x.beginPath();
    x.moveTo(0, -RADIO + 6);
    for (const p of TUBO.slice(1)) x.lineTo(p.x, p.y);
  }

  // Capas fijas (pie, fondo y cristal de la esfera, tubo) pintadas una vez por tamaño: cada
  // fotograma solo dibuja tres imágenes y las bolas. Las sombras difuminadas del canvas son caras.
  let capas: { clave: string; fondo: HTMLCanvasElement; frente: HTMLCanvasElement; tapa: HTMLCanvasElement } | null = null;
  function capa(w: number, h: number, s: number, dibuja: (x: CanvasRenderingContext2D) => void) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d')!;
    x.setTransform(s, 0, 0, s, (ANCHO / 2) * s, ARRIBA * s);
    x.lineCap = 'round'; x.lineJoin = 'round';
    dibuja(x);
    return c;
  }
  function hazCapas(w: number, h: number, s: number, dpr: number) {
    const fondo = capa(w, h, s, (x) => {
      const pie = x.createLinearGradient(0, RADIO, 0, RADIO + 70);
      pie.addColorStop(0, '#ffe08a'); pie.addColorStop(1, '#b8860b');
      x.fillStyle = pie;
      x.beginPath();
      x.moveTo(-42, RADIO - 6); x.lineTo(42, RADIO - 6); x.lineTo(80, RADIO + 64); x.lineTo(-80, RADIO + 64); x.closePath(); x.fill();
      x.fillStyle = '#7a5208';
      x.fillRect(-92, RADIO + 60, 184, 12);
      // soplador (rejilla en la base)
      x.fillStyle = 'rgba(36, 16, 64, .55)';
      x.beginPath(); x.ellipse(0, RADIO - 4, 34, 9, 0, 0, Math.PI * 2); x.fill();
      const f = x.createRadialGradient(-50, -60, 20, 0, 0, RADIO + 10);
      f.addColorStop(0, 'rgba(255,255,255,.10)'); f.addColorStop(1, 'rgba(20, 6, 40, .55)');
      x.fillStyle = f;
      x.beginPath(); x.arc(0, 0, RADIO + 4, 0, Math.PI * 2); x.fill();
    });
    const frente = capa(w, h, s, (x) => {
      // cristal: brillo, aro dorado con resplandor y meridianos de la jaula
      const brillo = x.createLinearGradient(-RADIO, -RADIO, RADIO * 0.2, RADIO * 0.2);
      brillo.addColorStop(0, 'rgba(255,255,255,.22)'); brillo.addColorStop(0.35, 'rgba(255,255,255,0)');
      x.fillStyle = brillo;
      x.beginPath(); x.arc(0, 0, RADIO + 4, 0, Math.PI * 2); x.fill();
      x.lineWidth = 9; x.strokeStyle = '#f7c948';
      x.shadowColor = 'rgba(247, 201, 72, .7)'; x.shadowBlur = (18 * s) / dpr;
      x.beginPath(); x.arc(0, 0, RADIO + 6, -Math.PI / 2 + 0.11, -Math.PI / 2 - 0.11 + Math.PI * 2); x.stroke();
      x.shadowBlur = 0;
      x.lineWidth = 2.5; x.strokeStyle = 'rgba(247, 201, 72, .35)';
      for (const k of [0.45, 0.8]) { x.beginPath(); x.ellipse(0, 0, (RADIO + 4) * k, RADIO + 4, 0, 0, Math.PI * 2); x.stroke(); }
      // tubo de cristal (borde e interior)
      trazoTubo(x); x.lineWidth = BOLA_R * 2 + 12; x.strokeStyle = 'rgba(255, 224, 138, .9)'; x.stroke();
      trazoTubo(x); x.lineWidth = BOLA_R * 2 + 5; x.strokeStyle = 'rgba(40, 14, 70, .92)'; x.stroke();
    });
    const tapa = capa(w, h, s, (x) => {
      trazoTubo(x); x.lineWidth = 3; x.strokeStyle = 'rgba(255,255,255,.25)'; x.stroke();
      // collarín del cuello y boca de salida
      x.fillStyle = '#f7c948';
      x.fillRect(-BOLA_R - 9, -RADIO - 12, BOLA_R * 2 + 18, 14);
      const fin = TUBO[TUBO.length - 1];
      x.fillRect(fin.x - 2, fin.y - BOLA_R - 9, 10, BOLA_R * 2 + 18);
    });
    return { clave: `${w}x${h}`, fondo, frente, tapa };
  }

  function pintar() {
    const x = canvas.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const s = escala * dpr;
    const w = Math.round(size * dpr), h = Math.round(alto * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (capas?.clave !== `${w}x${h}`) capas = hazCapas(w, h, s, dpr);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, w, h);
    x.drawImage(capas.fondo, 0, 0);
    x.setTransform(s, 0, 0, s, (ANCHO / 2) * s, ARRIBA * s);
    // bolas; la que sale, por encima del cristal (y dentro del tubo)
    const v = fisica?.vista() ?? [];
    let sale = null as null | (typeof v)[number];
    for (const b of v) {
      if (b.saliendo) { sale = b; continue; }
      dibujaBola(x, b.n, b.x, b.y, b.a, s);
    }
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.drawImage(capas.frente, 0, 0);
    x.setTransform(s, 0, 0, s, (ANCHO / 2) * s, ARRIBA * s);
    if (sale) dibujaBola(x, sale.n, sale.x, sale.y, sale.a, s, true);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.drawImage(capas.tapa, 0, 0);
  }

  function dibujaBola(x: CanvasRenderingContext2D, n: number, bx: number, by: number, a: number, s: number, brilla = false) {
    const sp = sprite(n, s);
    const d = sp.width / s;
    if (brilla) {
      // la bola elegida se ilumina para que la sala la siga hasta el tubo
      const h = x.createRadialGradient(bx, by, BOLA_R * 0.6, bx, by, BOLA_R * 2.6);
      h.addColorStop(0, 'rgba(255, 246, 190, .95)'); h.addColorStop(1, 'rgba(255, 224, 138, 0)');
      x.fillStyle = h;
      x.beginPath(); x.arc(bx, by, BOLA_R * 2.6, 0, Math.PI * 2); x.fill();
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
    // En pausa (o con la bola ya fuera y el bombo al fondo) no simula ni repinta si nada ha cambiado.
    if (pausado && !sucio) return;
    sucio = false;
    if (!pausado) fisica.avanzar(dt);
    pintar();
  }

  let destroyed = false;

  onMount(() => {
    fisica = new BomboFisico(numeros);
    fisica.avanzar(0);
    // Asienta las bolas antes del primer fotograma.
    for (let i = 0; i < 90; i++) fisica.avanzar(16.7);
    document.fonts?.ready.then(() => {
      if (destroyed) return;
      sprites = new Map();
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
      onSale?.(m, { dx: (fin.x + BOLA_R) * escala, dy: fin.y * escala });
    });
  });
</script>

<div class="bombo-fis" style="width:{size}px; height:{alto}px" role="img" aria-label="Bombo con {numeros.length} bolas">
  <canvas bind:this={canvas} style="width:{size}px; height:{alto}px" aria-hidden="true"></canvas>
</div>

<style>
  .bombo-fis { position: relative; flex: none; }
  canvas { display: block; }
</style>
