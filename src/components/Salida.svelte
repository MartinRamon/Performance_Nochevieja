<script lang="ts">
  // La bola recién salida del bombo: llega desde la boca del tubo con uno de varios estilos y,
  // en los números especiales, con su pequeña cinemática (ilustraciones propias en SVG y CSS).
  import { onMount } from 'svelte';
  import Ball from './Ball.svelte';
  import { burst, fireworks } from '../lib/fx';
  import type { Dentro, Entrada, Especial } from '../lib/extraccion';

  let {
    number, entrada = 'salto', especial = null, desde = { dx: 0, dy: -200 }, size = 280, dentro = null, asoma = false,
  }: { number: number; entrada?: Entrada; especial?: Especial | null; desde?: { dx: number; dy: number }; size?: number;
    /** Lo que lleva dentro; se enseña al girar la bola (`asoma`). */
    dentro?: Dentro | null; asoma?: boolean } = $props();

  onMount(() => {
    if (especial === 'llega') setTimeout(() => burst(0.5), 900);
    else if (especial === 'nochevieja') setTimeout(() => fireworks(1800), 500);
    else if (especial === 'bonita' || especial === 'uvas') setTimeout(() => burst(0.35), 700);
  });
  const uvas = Array.from({ length: 12 }, (_, i) => {
    const a = Math.PI * (1.08 + (i / 11) * 0.84); // arco por encima de la bola
    return { x: 50 + 62 * Math.cos(a), y: 50 + 62 * Math.sin(a), d: 0.25 + i * 0.17 };
  });
</script>

<div class="salida e-{entrada}" style="--s:{size}px; --sx:{desde.dx}px; --sy:{desde.dy}px">
  <div class="bola" class:voltea={especial === 'arribaAbajo'} class:tiembla={especial === 'abuelo'}>
    <div class="giro" class:girada={asoma && dentro}>
      <div class="cara">
        <Ball {number} {size} />
        {#if especial === 'bonita'}
          <svg class="sobre" viewBox="0 0 100 100" aria-hidden="true">
            <g class="lazo"><path d="M50 9 L30 -3 Q24 9 30 21 Z M50 9 L70 -3 Q76 9 70 21 Z" fill="#ff4fa3" /><circle cx="50" cy="9" r="6" fill="#d3127a" /></g>
            <ellipse cx="27" cy="62" rx="8" ry="4.5" fill="#ff8cc6" opacity=".75" /><ellipse cx="73" cy="62" rx="8" ry="4.5" fill="#ff8cc6" opacity=".75" />
          </svg>
        {:else if especial === 'abuelo'}
          <svg class="sobre" viewBox="0 0 100 100" aria-hidden="true">
            <g class="gafas" fill="rgba(255,255,255,.25)" stroke="#2b1d12" stroke-width="2.6"><circle cx="38" cy="25" r="8" /><circle cx="62" cy="25" r="8" /><path d="M46 25 h8 M30 24 l-12 -3 M70 24 l12 -3" fill="none" /></g>
            <path class="bigote" d="M32 75 Q41 68 50 73 Q59 68 68 75 Q59 81 50 77 Q41 81 32 75 Z" fill="#f4f1ea" stroke="#c9c3b6" stroke-width="1" />
          </svg>
        {/if}
      </div>
      <!-- Se monta desde que sale para que la imagen esté lista al girar -->
      {#if dentro}<div class="cara dorso"><Ball {number} {size} {dentro} /></div>{/if}
    </div>
  </div>

  {#if especial === 'uvas'}
    <svg class="escena" viewBox="0 0 100 100" aria-hidden="true">
      {#each uvas as u, i (i)}
        <g class="uva" style="--d:{u.d}s; --x:{u.x}px; --y:{u.y}px" transform="translate({u.x} {u.y})">
          <circle r="5.4" fill="#7b3fa0" /><circle r="5.4" fill="url(#brillo-uva)" /><path d="M0 -5 q1.5 -3 3.5 -3.5" stroke="#4f7a24" stroke-width="1.4" fill="none" />
        </g>
      {/each}
      <defs><radialGradient id="brillo-uva" cx=".35" cy=".3" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".7" /><stop offset=".45" stop-color="#fff" stop-opacity="0" /></radialGradient></defs>
    </svg>
  {:else if especial === 'bonita'}
    <div class="escena" aria-hidden="true">{#each Array(7) as _, i (i)}<span class="corazon" style="--i:{i}">❤</span>{/each}</div>
  {:else if especial === 'patitos'}
    <svg class="patitos" viewBox="0 0 220 60" aria-hidden="true">
      {#each [0, 1] as k (k)}
        <g class="pato" style="--k:{k}">
          <g transform="translate({k * 70} 0)">
            <ellipse cx="30" cy="40" rx="22" ry="14" fill="#ffd23f" />
            <path d="M10 34 q-8 -4 -6 6 q6 2 10 -2 z" fill="#ffd23f" />
            <circle cx="44" cy="22" r="11" fill="#ffd23f" />
            <path d="M53 22 l11 3 l-11 4 z" fill="#ff8a1f" />
            <circle cx="47" cy="19" r="2.2" fill="#1d1230" />
            <path d="M22 40 q8 6 16 0" stroke="#e8b415" stroke-width="2.5" fill="none" />
            <path class="pata" d="M26 53 v5 h-4 M36 53 v5 h4" stroke="#ff8a1f" stroke-width="2.5" fill="none" />
          </g>
        </g>
      {/each}
    </svg>
    <span class="bocadillo" aria-hidden="true">¡Cuá, cuá!</span>
  {:else if especial === 'seVa'}
    <div class="cartel se-va" aria-hidden="true"><span class="anio">2026</span><span class="adios">¡Hasta luego!</span></div>
  {:else if especial === 'llega'}
    <div class="cartel llega" aria-hidden="true"><span class="anio">2027</span><span class="adios">¡Ya viene!</span></div>
  {:else if especial === 'nochevieja'}
    <div class="calendario" aria-hidden="true"><span class="mes">DIC</span><span class="dia">31</span></div>
  {/if}
</div>

<style>
  .salida { position: relative; width: var(--s); height: var(--s); }
  .bola { position: relative; width: var(--s); height: var(--s); }
  /* Gira sobre sí misma y enseña lo que lleva dentro (sin will-change: transform para no aplanar preserve-3d). */
  .giro { position: relative; width: 100%; height: 100%; transform-style: preserve-3d; -webkit-transform-style: preserve-3d; }
  .girada { transform: perspective(1100px) rotateY(180deg); animation: gira .62s cubic-bezier(.45, .05, .25, 1) both; }
  @keyframes gira {
    from { transform: perspective(1100px) rotateY(0); }
    50% { transform: perspective(1100px) rotateY(90deg) scale(1.12); }
    to { transform: perspective(1100px) rotateY(180deg); }
  }
  .cara { position: absolute; inset: 0; transform: translateZ(1px); backface-visibility: hidden; -webkit-backface-visibility: hidden; }
  .dorso { transform: rotateY(180deg) translateZ(1px); }
  /* No gastar ciclos girando el vinilo mientras la cara trasera está oculta */
  .giro:not(.girada) .dorso :global(.vinilo) { animation-play-state: paused; }
  .sobre, .escena { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }

  /* --- entradas temáticas de billar desde la tronera --- */
  /* Carambola / Jump shot: salta en arco desde la tronera, bota y se asienta */
  .e-salto { animation: salto .86s cubic-bezier(.28, .72, .35, 1) both; }
  @keyframes salto {
    0% { transform: translate(var(--sx), var(--sy)) scale(.12) rotate(-280deg); opacity: .7; }
    42% { transform: translate(calc(var(--sx) * .42), calc(var(--sy) * .35 - 125px)) scale(.72) rotate(-110deg); opacity: 1; }
    76% { transform: translate(0, 6px) scale(1.09, .9) rotate(12deg); }
    89% { transform: translate(0, -4px) scale(.97, 1.04) rotate(-4deg); }
    100% { transform: none; }
  }
  /* Tiro a banda con efecto: sale rodando en curva con efecto retroceso y frena en seco */
  .e-rueda { animation: rueda .95s cubic-bezier(.2, .85, .32, 1) both; }
  @keyframes rueda {
    0% { transform: translate(var(--sx), var(--sy)) scale(.12) rotate(-420deg); opacity: .75; }
    35% { transform: translate(calc(var(--sx) * -.18), calc(var(--sy) * .25)) scale(.78) rotate(-120deg); opacity: 1; }
    78% { transform: translate(14px, 0) scale(1.04) rotate(18deg); }
    100% { transform: none; }
  }
  /* Tacada directa a cámara: disparo potente desde la tronera con encaje elástico */
  .e-zoom { animation: zoom .78s cubic-bezier(.18, 1.32, .38, 1) both; }
  @keyframes zoom {
    0% { transform: translate(var(--sx), var(--sy)) scale(.08) rotate(-90deg); opacity: .35; }
    58% { transform: translate(0, 0) scale(1.26) rotate(10deg); opacity: 1; }
    100% { transform: none; }
  }

  /* --- 69: arriba y abajo (se lee igual al revés) --- */
  .voltea { animation: voltea 2.4s .9s ease-in-out both; }
  @keyframes voltea { 25%, 45% { transform: rotate(180deg); } 70%, 100% { transform: rotate(360deg); } }
  /* --- 90: el abuelo --- */
  .tiembla { animation: tiembla 1.3s .9s ease-in-out 2 both; transform-origin: 50% 100%; }
  @keyframes tiembla { 25% { transform: rotate(-4deg); } 75% { transform: rotate(4deg); } }
  .gafas, .bigote { animation: aparece .4s .8s both; transform-box: fill-box; transform-origin: center; }
  @keyframes aparece { from { transform: scale(0); opacity: 0; } }
  /* --- 15: la niña bonita --- */
  .lazo { animation: aparece .45s .85s cubic-bezier(.2, 1.6, .4, 1) both; transform-box: fill-box; transform-origin: center; }
  .corazon {
    position: absolute; left: calc(10% + var(--i) * 13%); bottom: 30%; color: #ff4fa3; font-size: calc(var(--s) * .12);
    animation: sube 1.8s calc(.9s + var(--i) * .17s) ease-out both;
  }
  @keyframes sube { from { transform: translateY(0) scale(.3); opacity: 0; } 20% { opacity: 1; } to { transform: translateY(calc(var(--s) * -.9)) scale(1.1); opacity: 0; } }
  /* --- 12: las uvas --- */
  .uva { animation: cae .45s var(--d) cubic-bezier(.3, 1.5, .5, 1) both; }
  @keyframes cae { from { transform: translate(var(--x), -40px); opacity: 0; } }
  /* --- 22: los dos patitos --- */
  .patitos { position: absolute; left: -90%; bottom: 2%; width: 120%; z-index: 3; animation: cruzan 3.2s .5s linear both; overflow: visible; }
  @keyframes cruzan { from { transform: translateX(0); } to { transform: translateX(calc(var(--s) * 2.6)); } }
  .pato { animation: bambolea .34s calc(var(--k) * .17s) ease-in-out infinite alternate; transform-box: fill-box; transform-origin: 50% 100%; }
  @keyframes bambolea { from { transform: rotate(-6deg) translateY(0); } to { transform: rotate(6deg) translateY(-3px); } }
  .bocadillo {
    position: absolute; right: -40%; top: 8%; background: #fff8ea; color: #241040; font-family: var(--font-display);
    padding: .35em .7em; border-radius: 1em; font-size: calc(var(--s) * .09); animation: aparece .3s 1.2s both;
  }
  /* --- 26 y 27: el año que se va y el que llega --- */
  .cartel { position: absolute; top: 50%; display: grid; justify-items: center; font-family: var(--font-display); line-height: 1; }
  .anio { font-size: calc(var(--s) * .3); color: var(--gold-2); text-shadow: 0 4px 0 var(--gold-3), 0 0 30px rgba(247, 201, 72, .6); }
  .adios { font-size: calc(var(--s) * .09); color: var(--text); margin-top: .3em; }
  .se-va { right: 105%; animation: seva 3s .8s ease-in both; }
  @keyframes seva { 0% { transform: translate(0, -50%); opacity: 0; } 15% { opacity: 1; } 70% { transform: translate(-30%, -50%) rotate(-4deg); opacity: 1; } 100% { transform: translate(-160%, -50%) rotate(-10deg); opacity: 0; } }
  .llega { left: 105%; animation: llega .9s .7s cubic-bezier(.2, 1.4, .4, 1) both; }
  @keyframes llega { from { transform: translate(160%, -50%) scale(.4); opacity: 0; } to { transform: translate(0, -50%); opacity: 1; } }
  /* --- 31: Nochevieja --- */
  .calendario {
    position: absolute; left: 104%; top: 18%; width: calc(var(--s) * .5); border-radius: 12px; overflow: hidden;
    display: grid; background: #fff8ea; box-shadow: 0 10px 30px rgba(0, 0, 0, .4); font-family: var(--font-display);
    animation: hoja .7s .8s cubic-bezier(.2, 1.4, .4, 1) both; transform-origin: 50% 0;
  }
  .mes { background: var(--red); color: #fff; text-align: center; font-size: calc(var(--s) * .08); padding: .2em 0; }
  .dia { color: #241040; text-align: center; font-size: calc(var(--s) * .26); line-height: 1.1; }
  @keyframes hoja { from { transform: rotateX(90deg); opacity: 0; } }

  @media (prefers-reduced-motion: reduce) {
    .salida, .bola, .salida * { animation-duration: 1ms !important; animation-delay: 0s !important; animation-iteration-count: 1 !important; }
  }
</style>
