<script lang="ts" module>
  let seq = 0;
  export type Variante = 'cartulina' | 'foto';
  export type Traje = 'lentejuelas' | 'esmoquin';
  export type Pose = 'reposo' | 'habla' | 'senala' | 'celebra' | 'sorpresa';
  export interface AjusteFoto { mandibula: number; zoom: number; ox: number; oy: number }
  export const AJUSTE_FOTO: AjusteFoto = { mandibula: 0.68, zoom: 1, ox: 0, oy: 0 };
</script>

<script lang="ts">
  // Presentador de recortables: piezas planas de cartulina con borde blanco de tijera y
  // sombra entre capas. Se mueve a saltos (12 fotogramas por segundo, como la animación
  // de recortes) y cambia de boca según lo que dice. Dos cabezas: dibujada o con foto
  // (la foto se parte por la mandíbula, que baja al hablar).
  import { onDestroy, onMount } from 'svelte';
  import type { Visema } from '../lib/presentador';

  let {
    variante = 'cartulina', traje = 'lentejuelas', foto = null, ajuste = AJUSTE_FOTO,
    boca = 'X', pose = 'reposo', dice = null, size = 260,
  }: {
    variante?: Variante; traje?: Traje; foto?: string | null; ajuste?: AjusteFoto;
    boca?: Visema; pose?: Pose; dice?: string | null;
    /** Ancho en px (alto ≈ 1,7 veces). */
    size?: number;
  } = $props();

  const uid = `pr${++seq}`;
  const ink = '#2a1238';
  const skin = '#f4c39c';

  // ---- reloj a saltos ----
  let f = $state(0);
  let blink = $state(false);
  let tick: ReturnType<typeof setInterval> | undefined;
  let nextBlink = 30;
  onMount(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    tick = setInterval(() => {
      f++;
      if (f >= nextBlink) { blink = true; if (f >= nextBlink + 2) { blink = false; nextBlink = f + 30 + Math.floor(Math.random() * 30); } }
    }, 1000 / 12);
  });
  onDestroy(() => clearInterval(tick));

  const hablando = $derived(boca !== 'X' || pose === 'habla');
  // Cabeza: cabecea al hablar (cada 3 fotogramas), quieta si no.
  const tilt = $derived(hablando ? [-3, 2, -1, 3, 0, -2][Math.floor(f / 3) % 6] : pose === 'sorpresa' ? -4 : 0);
  const bob = $derived(pose === 'celebra' ? [0, -10, -14, -6][Math.floor(f / 2) % 4] : Math.floor(f / 8) % 2 ? -1.5 : 0);
  // Brazo libre: ángulo desde el hombro (0 = colgando; negativo = hacia fuera y arriba).
  const brazo = $derived(
    pose === 'senala' ? -140
    : pose === 'celebra' ? [-165, -150][Math.floor(f / 3) % 2]
    : pose === 'sorpresa' ? 168
    : pose === 'habla' || boca !== 'X' ? [-35, -60, -20, -50][Math.floor(f / 5) % 4]
    : -14,
  );
  const cejas = $derived(pose === 'sorpresa' || pose === 'celebra' ? -7 : hablando && Math.floor(f / 6) % 3 === 0 ? -3 : 0);
  const abre: Record<Visema, number> = { X: 0, M: 0, E: 5, O: 8, A: 13 };
  const jaw = $derived(abre[boca]);
  const jawY = $derived(20 + ajuste.mandibula * 144);
</script>

<div class="pres" style="--w:{size}px">
  <svg viewBox="0 -44 200 356" aria-hidden="true">
    <defs>
      <!-- Cartulina: bordes irregulares, borde blanco de tijera, sombra y fibra -->
      <filter id="{uid}-papel" x="-15%" y="-15%" width="130%" height="130%">
        <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7" result="ruido" />
        <feDisplacementMap in="SourceGraphic" in2="ruido" scale="3" xChannelSelector="R" yChannelSelector="G" result="pieza" />
        <feMorphology in="pieza" operator="dilate" radius="2.4" result="ancho" />
        <feFlood flood-color="#fff8ec" />
        <feComposite in2="ancho" operator="in" result="borde" />
        <feOffset in="borde" dx="2.5" dy="4" result="desplazada" />
        <feColorMatrix in="desplazada" type="matrix" values="0 0 0 0 0.08  0 0 0 0 0.02  0 0 0 0 0.12  0 0 0 0.45 0" result="sombra" />
        <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="1" seed="3" result="grano" />
        <feColorMatrix in="grano" type="matrix" values="0 0 0 0 0.25  0 0 0 0 0.15  0 0 0 0 0.1  0 0 0 0.35 -0.08" result="fibra0" />
        <feComposite in="fibra0" in2="pieza" operator="in" result="fibra" />
        <feMerge><feMergeNode in="sombra" /><feMergeNode in="borde" /><feMergeNode in="pieza" /><feMergeNode in="fibra" /></feMerge>
      </filter>
      <pattern id="{uid}-lente" width="9" height="9" patternUnits="userSpaceOnUse">
        <rect width="9" height="9" fill="#e7ae22" />
        <circle cx="2.5" cy="2.5" r="2.2" fill="#ffd95a" /><circle cx="7" cy="7" r="2.2" fill="#f7c948" />
      </pattern>
      <clipPath id="{uid}-cara"><ellipse cx="100" cy="92" rx="62" ry="72" /></clipPath>
      <clipPath id="{uid}-arriba"><rect x="0" y="-20" width="200" height={jawY + 20} /></clipPath>
      <clipPath id="{uid}-abajo"><rect x="0" y={jawY} width="200" height="200" /></clipPath>
    </defs>

    <g transform="translate(0 {bob})">
      <!-- Piernas y zapatos -->
      <g filter="url(#{uid}-papel)">
        <rect x="72" y="252" width="24" height="44" fill="#1f1b3a" />
        <rect x="104" y="252" width="24" height="44" fill="#1f1b3a" />
        <ellipse cx="80" cy="300" rx="20" ry="8" fill="#111" /><ellipse cx="122" cy="300" rx="20" ry="8" fill="#111" />
      </g>

      <!-- Cuerpo -->
      <g filter="url(#{uid}-papel)">
        <path d="M56 168 Q100 154 144 168 L152 262 Q100 272 48 262Z" fill={traje === 'lentejuelas' ? `url(#${uid}-lente)` : '#1d1a2e'} />
        <path d="M86 160 L114 160 L100 216Z" fill="#fff" />
        <path d="M84 162 L100 216 L74 196 L80 170Z M116 162 L100 216 L126 196 L120 170Z" fill={traje === 'lentejuelas' ? '#2a1238' : '#0e0c1a'} />
        <path d="M86 166 L100 172 L86 178Z M114 166 L100 172 L114 178Z" fill="#e0313b" /><circle cx="100" cy="172" r="4" fill="#b81d2a" />
        <circle cx="100" cy="230" r="3.4" fill={traje === 'lentejuelas' ? ink : '#f7c948'} /><circle cx="100" cy="246" r="3.4" fill={traje === 'lentejuelas' ? ink : '#f7c948'} />
        {#if traje === 'esmoquin'}<path d="M128 182 l8 -6 l3 6Z" fill="#e0313b" />{/if}
      </g>

      <!-- Brazo del micrófono (dos dibujos: a la altura del pecho, o en alto al celebrar) -->
      <g filter="url(#{uid}-papel)">
        {#if pose === 'celebra'}
          <path d="M60 172 L40 120 L32 84" fill="none" stroke={traje === 'lentejuelas' ? '#d99d18' : '#1d1a2e'} stroke-width="20" stroke-linecap="round" stroke-linejoin="round" />
          <circle cx="32" cy="78" r="11" fill="#fff" stroke={ink} stroke-width="2" />
          <rect x="28" y="40" width="8" height="34" rx="3" fill="#555" /><circle cx="32" cy="36" r="9" fill="#222" />
        {:else}
          <path d="M60 172 L46 222 L78 206" fill="none" stroke={traje === 'lentejuelas' ? '#d99d18' : '#1d1a2e'} stroke-width="20" stroke-linecap="round" stroke-linejoin="round" />
          <rect x="80" y="170" width="8" height="34" rx="3" fill="#555" transform="rotate(14 84 204)" />
          <circle cx="89" cy="166" r="9" fill="#222" />
          <circle cx="82" cy="204" r="11" fill="#fff" stroke={ink} stroke-width="2" />
        {/if}
      </g>

      <!-- Cabeza (pivota en el cuello) -->
      <g transform="rotate({tilt} 100 160)">
        {#if variante === 'foto' && foto}
          <g filter="url(#{uid}-papel)">
            <!-- Hueco de la boca, que se ve al bajar la mandíbula -->
            <ellipse cx="100" cy={jawY + 2} rx="26" ry={3 + jaw * 0.9} fill="#3a0c1e" />
            <g clip-path="url(#{uid}-cara)">
              <g clip-path="url(#{uid}-arriba)">
                <image href={foto} x="38" y="20" width="124" height="144" preserveAspectRatio="xMidYMid slice"
                  transform="translate(100 92) scale({ajuste.zoom}) translate(-100 -92) translate({ajuste.ox} {ajuste.oy})" />
              </g>
            </g>
            <g transform="translate(0 {jaw})">
              <g clip-path="url(#{uid}-cara)">
                <g clip-path="url(#{uid}-abajo)">
                  <image href={foto} x="38" y="20" width="124" height="144" preserveAspectRatio="xMidYMid slice"
                    transform="translate(100 92) scale({ajuste.zoom}) translate(-100 -92) translate({ajuste.ox} {ajuste.oy - jaw * 0})" />
                </g>
              </g>
            </g>
          </g>
        {:else}
          <g filter="url(#{uid}-papel)">
            <circle cx="37" cy="104" r="13" fill={skin} /><circle cx="163" cy="104" r="13" fill={skin} />
            <ellipse cx="100" cy="98" rx="64" ry="60" fill={skin} />
            <path d="M38 92 Q30 34 98 30 Q170 28 164 90 Q156 58 126 52 Q140 46 112 40 Q118 52 96 50 Q66 50 56 66 Q44 74 38 92Z" fill="#4a2a1a" />
          </g>
          <!-- Cara: ojos, cejas, nariz y boca sobre la cartulina -->
          <g class="cara">
            {#each [80, 120] as x, i (i)}
              {#if blink}
                <path d="M{x - 11} 93 q11 7 22 0" fill="none" stroke={ink} stroke-width="3" stroke-linecap="round" />
              {:else}
                <ellipse cx={x} cy="92" rx="11" ry={pose === 'sorpresa' ? 15 : 13} fill="#fff" stroke={ink} stroke-width="2.4" />
                <circle cx={x + 2} cy="94" r={pose === 'sorpresa' ? 3.4 : 5} fill={ink} />
              {/if}
              <path d="M{x - 13} {72 + cejas} Q{x} {66 + cejas - (i ? 1 : -1) * (pose === 'habla' ? 1 : 0)} {x + 13} {72 + cejas}"
                fill="none" stroke="#4a2a1a" stroke-width="6" stroke-linecap="round" />
            {/each}
            <circle cx="64" cy="118" r="10" fill="#ff8fa3" opacity=".55" /><circle cx="136" cy="118" r="10" fill="#ff8fa3" opacity=".55" />
            <ellipse cx="100" cy="110" rx="10" ry="8" fill="#e9907a" stroke={ink} stroke-width="1.6" />
            <g transform="translate(100 133)">
              {#if boca === 'A'}
                <path d="M-17 -5 Q0 -9 17 -5 Q13 22 0 24 Q-13 22 -17 -5Z" fill="#4a1530" stroke={ink} stroke-width="2" />
                <path d="M-14 -5 Q0 -8 14 -5 L13 0 Q0 -2 -13 0Z" fill="#fff" />
                <ellipse cx="0" cy="16" rx="8" ry="5" fill="#e0566f" />
              {:else if boca === 'E'}
                <path d="M-18 -3 Q0 -6 18 -3 Q0 13 -18 -3Z" fill="#4a1530" stroke={ink} stroke-width="2" />
                <path d="M-14 -3 Q0 -5 14 -3 L12 1 Q0 -1 -12 1Z" fill="#fff" />
              {:else if boca === 'O'}
                <ellipse cx="0" cy="4" rx="9" ry="12" fill="#4a1530" stroke={ink} stroke-width="2" />
              {:else if boca === 'M'}
                <path d="M-12 1 H12" stroke={ink} stroke-width="4" stroke-linecap="round" />
              {:else if pose === 'celebra'}
                <path d="M-18 -4 Q0 24 18 -4Z" fill="#4a1530" stroke={ink} stroke-width="2" />
              {:else}
                <path d="M-14 -2 Q0 8 14 -2" fill="none" stroke={ink} stroke-width="3" stroke-linecap="round" />
              {/if}
            </g>
          </g>
        {/if}
        <!-- Gorro de cotillón -->
        <g filter="url(#{uid}-papel)" transform="rotate(18 124 34)">
          <path d="M104 40 L126 -24 L146 38Z" fill="#ff4fa3" />
          <path d="M108 30 L140 28 M112 16 L136 14 M117 2 L132 0" stroke="#f7c948" stroke-width="5" />
          <circle cx="126" cy="-26" r="8" fill="#5be0ff" />
        </g>
      </g>

      <!-- Brazo libre: pivota en el hombro, con guante blanco -->
      <g filter="url(#{uid}-papel)" transform="translate(144 172) rotate({brazo})">
        <rect x="-10" y="-4" width="20" height="60" rx="9" fill={traje === 'lentejuelas' ? '#d99d18' : '#1d1a2e'} />
        <circle cx="0" cy="64" r="12" fill="#fff" stroke={ink} stroke-width="2" />
        {#if pose === 'senala'}<rect x="-3" y="70" width="6" height="14" rx="3" fill="#fff" stroke={ink} stroke-width="2" />{/if}
      </g>
    </g>
  </svg>
  {#if dice}
    {#key dice}<div class="bocadillo">{dice}</div>{/key}
  {/if}
</div>

<style>
  .pres { position: relative; width: var(--w); height: calc(var(--w) * 1.78); line-height: 0; }
  svg { width: 100%; height: 100%; overflow: visible; }
  .bocadillo {
    position: absolute; left: 62%; bottom: 86%; width: max-content; max-width: calc(var(--w) * 1.5);
    font-family: var(--font-body, 'Fredoka', sans-serif); font-weight: 700; font-size: max(17px, calc(var(--w) * .1)); line-height: 1.2;
    color: #2a1238; background: #fff8ec; padding: .55em .8em; border-radius: .7em .7em .7em .15em;
    box-shadow: 4px 5px 0 rgba(20, 5, 30, .45); transform: rotate(-2deg); transform-origin: 0 100%;
    animation: entra .25s steps(3) both;
  }
  @keyframes entra { from { transform: rotate(-2deg) scale(.3); } }
  @media (prefers-reduced-motion: reduce) { .bocadillo { animation: none; } }
</style>
