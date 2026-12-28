<script lang="ts">
  // Bola de billar del sorteo: esfera lacada con color clásico por decena, reflejo especular,
  // ventana blanca con el número y, opcionalmente, miniatura (`thumbUrl` o `dentro`).
  import type { Dentro } from '../lib/extraccion';
  import { VENTANA } from '../lib/transicion';
  let { number, thumbUrl = null, size = 160, label = null, dentro = null }: {
    number: number; thumbUrl?: string | null; size?: number; label?: string | null; dentro?: Dentro | null;
  } = $props();

  // Paleta de bolas de billar por decena (coincide con la mesa de billar de BomboFisico).
  const PALETA: readonly [string, string, string][] = [
    ['#fff6d5', '#f7c948', '#a36b00'], // 1–10 oro
    ['#ffb8be', '#e02835', '#780914'], // 11–20 rojo
    ['#bfe4ff', '#1e78e8', '#09347a'], // 21–30 azul
    ['#ebd0ff', '#8e38d9', '#41106e'], // 31–40 morado
    ['#ffd8b0', '#f27816', '#8a3404'], // 41–50 naranja
  ];
  const col = $derived(PALETA[Math.floor((Math.max(1, number) - 1) / 10) % PALETA.length]);
</script>

<div class="ball" class:rayada={number % 2 === 0} style="--size:{size}px; --b1:{col[0]}; --b2:{col[1]}; --b3:{col[2]}">
  <div class="window" class:amplia={dentro} style:--v={dentro ? `${VENTANA * 100}%` : null}>
    {#if dentro?.tipo === 'imagen'}
      <img src={dentro.url} alt="" />
    {:else if dentro?.tipo === 'vinilo'}
      <span class="vinilo"><span class="galleta">?</span></span>
    {:else if dentro}
      <svg class="motivo" viewBox="0 0 100 100" aria-hidden="true">
        {#if dentro.tipo === 'texto'}
          <path d="M46 28 C31 32 22 43 22 57 a12.5 12.5 0 1 0 13.5 -12.4 C37 40 41 36 48 34 Z M80 28 C65 32 56 43 56 57 a12.5 12.5 0 1 0 13.5 -12.4 C71 40 75 36 82 34 Z" />
        {:else}
          <path d="M38 28 a5 5 0 0 1 7.6 -4.2 L75 45.8 a5 5 0 0 1 0 8.4 L45.6 76.2 A5 5 0 0 1 38 72 Z" />
        {/if}
      </svg>
    {:else if thumbUrl}
      <img src={thumbUrl} alt="" />
    {:else}
      <span class="num">{number}</span>
    {/if}
  </div>
  <span class="glint" aria-hidden="true"></span>
  {#if thumbUrl || dentro}<span class="badge">{number}</span>{/if}
  {#if label}<span class="label">{label}</span>{/if}
</div>

<style>
  .ball {
    position: relative; width: var(--size); height: var(--size); border-radius: 50%; flex: none;
    background: radial-gradient(circle at 32% 28%, var(--b1, var(--ball-1)), var(--b2, var(--ball-2)) 46%, var(--b3, var(--ball-3)) 100%);
    box-shadow: inset -10px -14px 30px rgba(0,0,0,.4), 0 12px 38px rgba(0, 0, 0, .5), 0 0 28px rgba(247, 201, 72, .25);
    display: grid; place-items: center;
  }
  .ball.rayada {
    background:
      linear-gradient(180deg, rgba(255, 252, 240, .86) 0 18%, transparent 18.5% 81.5%, rgba(255, 252, 240, .86) 82% 100%),
      radial-gradient(circle at 32% 28%, var(--b1, var(--ball-1)), var(--b2, var(--ball-2)) 46%, var(--b3, var(--ball-3)) 100%);
  }
  .glint {
    position: absolute; left: 18%; top: 12%; width: 26%; height: 15%; border-radius: 50%;
    background: rgba(255, 255, 255, .42); transform: rotate(-28deg); pointer-events: none; z-index: 2;
  }
  .window {
    position: relative; z-index: 1;
    width: 68%; height: 68%; border-radius: 50%; background: #fffdf8; overflow: hidden;
    display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items: center;
    box-shadow: inset 0 3px 10px rgba(0,0,0,.35);
  }
  .window img { width: 100%; height: 100%; min-width: 0; min-height: 0; object-fit: cover; display: block; }
  .window.amplia { width: var(--v); height: var(--v); background: linear-gradient(155deg, #3a1463, #12062a); }
  .motivo { width: 74%; height: 74%; fill: var(--gold-2); }
  /* El mismo vinilo que suena después a pantalla completa */
  .vinilo {
    width: 100%; height: 100%; border-radius: 50%; display: grid; place-items: center;
    background:
      conic-gradient(from 40deg, rgba(255, 255, 255, .2) 0 18deg, transparent 36deg 180deg, rgba(255, 255, 255, .16) 198deg 216deg, transparent 234deg),
      repeating-radial-gradient(circle, transparent 0 4px, rgba(255, 248, 234, .07) 4.5px 5.5px), #0a0612;
    animation: vinilo 5.5s linear infinite;
  }
  .galleta {
    width: 36%; height: 36%; border-radius: 50%; display: grid; place-items: center; line-height: 1;
    background: radial-gradient(circle at 35% 30%, #ffe9a8, var(--gold) 65%, var(--gold-3));
    font-family: var(--font-display); font-size: calc(var(--size) * .18); color: #241040;
  }
  @keyframes vinilo { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .vinilo { animation: none; } }
  .num { font-family: var(--font-display); color: #1d102c; font-size: calc(var(--size) * .3); }
  .badge {
    position: absolute; right: 2%; bottom: 4%; min-width: 34%; height: 34%; border-radius: 999px; z-index: 3;
    background: var(--pink); color: #fff; font-family: var(--font-display); display: grid; place-items: center;
    font-size: calc(var(--size) * .14); box-shadow: 0 4px 12px rgba(0,0,0,.4); padding: 0 .3em;
  }
  .label {
    position: absolute; top: 100%; left: 50%; transform: translateX(-50%); margin-top: .4em;
    white-space: nowrap; font-size: .8em; color: var(--text-dim); max-width: 140%; overflow: hidden; text-overflow: ellipsis;
  }
</style>
