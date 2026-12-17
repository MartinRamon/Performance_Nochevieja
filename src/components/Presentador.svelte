<script lang="ts" module>
  let seq = 0;
  export type Variante = 'cartulina' | 'foto';
  export type Traje = 'lentejuelas' | 'esmoquin';
  export interface AjusteFoto { mandibula: number; zoom: number; ox: number; oy: number }
  export const AJUSTE_FOTO: AjusteFoto = { mandibula: 0.68, zoom: 1, ox: 0, oy: 0 };
</script>

<script lang="ts">
  // Presentador de recortables: solo dibuja la postura que calcula el actor (src/lib/actuacion.ts).
  // Piezas planas de cartulina con borde blanco de tijera y sombra entre capas; se muestrea a
  // 12 fotogramas por segundo, como la animación de recortes. Dos cabezas: dibujada o con foto
  // (la foto se parte por la mandíbula, que baja al hablar).
  import { onDestroy, onMount } from 'svelte';
  import { Actor, BASE, type Mano, type Postura } from '../lib/actuacion';

  let {
    actor = undefined, variante = 'cartulina', traje = 'lentejuelas', foto = null, ajuste = AJUSTE_FOTO,
    dice = null, size = 260,
  }: {
    actor?: Actor; variante?: Variante; traje?: Traje; foto?: string | null; ajuste?: AjusteFoto;
    dice?: string | null;
    /** Ancho en px (alto ≈ 1,78 veces). */
    size?: number;
  } = $props();

  const uid = `pr${++seq}`;
  const ink = '#2a1238';
  const skin = '#f4c39c';
  const guante = '#fff';

  const reducido = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const propio = new Actor({ calma: reducido });
  const yo = $derived(actor ?? propio);
  let p = $state<Postura>({ ...BASE, emocion: 'alegre', mano: 'abierta', boca: 'X', hablando: false });

  // ---- reloj a saltos (12 fps) ----
  let tick: ReturnType<typeof setInterval> | undefined;
  onMount(() => {
    p = yo.update();
    tick = setInterval(() => (p = yo.update()), 1000 / 12);
  });
  onDestroy(() => clearInterval(tick));

  // ---- geometría (viewBox 0 -44 200 356; pies en y≈300) ----
  const L1 = 40, L2 = 36;
  const ancho = $derived(1 - 0.28 * Math.abs(p.giro)); // el cuerpo se estrecha al girar (vista de 3/4)
  const desp = $derived(p.giro * 9); // detalles del pecho hacia donde gira
  const hombroI = $derived(100 - 40 * ancho + desp * 0.6);
  const hombroD = $derived(100 + 40 * ancho + desp * 0.6);
  const respira = $derived(1 + 0.02 * (p.respira - 0.5));
  // cabeza: rasgos desplazados según el giro (la nariz más que los ojos: perspectiva de recortable)
  const fx = $derived(p.cabGiro * 15);
  const cabAncho = $derived(1 - 0.1 * Math.abs(p.cabGiro));
  const abre = { X: 0, M: 0, E: 5, O: 8, A: 13 } as const;
  const jaw = $derived(abre[p.boca]);
  const jawY = $derived(20 + ajuste.mandibula * 144);
  const color = $derived(traje === 'lentejuelas' ? '#d99d18' : '#1d1a2e');
  const pasoI = $derived(Math.min(0, p.paso) * 7);
  const pasoD = $derived(-Math.max(0, p.paso) * 7);
</script>

{#snippet mano(m: Mano, y: number)}
  <g transform="translate(0 {y})">
    {#if m === 'palma'}
      <path d="M-12 -8 Q0 -12 12 -8 Q16 6 11 16 Q0 24 -11 16 Q-16 6 -12 -8Z" fill={guante} stroke={ink} stroke-width="2" />
      <path d="M-5 14 L-6 24 M0 15 L0 26 M5 14 L6 24" stroke={ink} stroke-width="5" stroke-linecap="round" />
      <path d="M-5 14 L-6 24 M0 15 L0 26 M5 14 L6 24" stroke={guante} stroke-width="2.6" stroke-linecap="round" />
    {:else if m === 'abierta'}
      <circle r="11.5" fill={guante} stroke={ink} stroke-width="2" />
      <path d="M-6 8 L-7 16 M0 9 L0 18 M6 8 L7 16" stroke={ink} stroke-width="5" stroke-linecap="round" />
      <path d="M-6 8 L-7 16 M0 9 L0 18 M6 8 L7 16" stroke={guante} stroke-width="2.6" stroke-linecap="round" />
    {:else}
      {#if m === 'senala'}
        <rect x="-3.5" y="2" width="7" height="22" rx="3.5" fill={guante} stroke={ink} stroke-width="2" />
      {:else if m === 'pulgar'}
        <rect x="6" y="-14" width="7" height="16" rx="3.5" fill={guante} stroke={ink} stroke-width="2" />
      {/if}
      <circle r="10.5" fill={guante} stroke={ink} stroke-width="2" />
      <path d="M-6 4 Q-3 7 0 4 Q3 7 6 4" fill="none" stroke={ink} stroke-width="1.6" />
    {/if}
  </g>
{/snippet}

{#snippet brazo(lado: number, x: number, hombro: number, codo: number, m: Mano, mic: boolean)}
  <g transform="translate({x} 176) scale({lado} 1) rotate({-hombro})">
    <rect x="-9" y="-7" width="18" height={L1 + 14} rx="9" fill={color} />
    <g transform="translate(0 {L1}) rotate({codo})">
      <rect x="-8.5" y="-6" width="17" height={L2 + 6} rx="8.5" fill={color} />
      <rect x="-9" y={L2 - 8} width="18" height="7" rx="3" fill="#fff8ec" />
      {#if mic}
        <rect x="-4" y={L2 + 4} width="8" height="30" rx="3" fill="#555" />
        <circle cx="0" cy={L2 + 38} r="9" fill="#222" /><path d="M-6 {L2 + 35} h12 M-6 {L2 + 40} h12" stroke="#666" stroke-width="1.5" />
        {@render mano('puno', L2 + 6)}
      {:else}
        {@render mano(m, L2 + 6)}
      {/if}
    </g>
  </g>
{/snippet}

<div class="pres" class:agachado={p.y > 0.5} class:hablando={p.hablando} style="--w:{size}px; transform: translateX({p.x * size}px)">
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

    <!-- Sombra en el suelo: no sube con el salto, se encoge -->
    <ellipse cx="100" cy="302" rx={58 * (1 - Math.min(0.5, Math.max(0, -p.y) * 2.5))} ry="7" fill="rgba(10,0,20,.35)" />

    <g transform="translate(0 {p.y * 200}) translate(100 300) rotate({p.inclina}) scale({1 + p.aplasta * 0.5} {1 - p.aplasta}) translate(-100 -300)">
      <!-- Piernas y zapatos (alterna los pies al andar) -->
      <g filter="url(#{uid}-papel)">
        <g transform="translate({p.giro * 4} {pasoI})">
          <rect x="74" y="250" width="22" height="46" fill="#1f1b3a" /><ellipse cx={80 + p.giro * 6} cy="299" rx="19" ry="8" fill="#111" />
        </g>
        <g transform="translate({p.giro * 4} {pasoD})">
          <rect x="104" y="250" width="22" height="46" fill="#1f1b3a" /><ellipse cx={120 + p.giro * 6} cy="299" rx="19" ry="8" fill="#111" />
        </g>
      </g>

      <!-- Cuerpo (respira; se estrecha al girar) -->
      <g filter="url(#{uid}-papel)" transform="translate(100 266) scale({ancho} {respira}) translate(-100 -266)">
        <path d="M56 168 Q100 154 144 168 L152 262 Q100 272 48 262Z" fill={traje === 'lentejuelas' ? `url(#${uid}-lente)` : '#1d1a2e'} />
        <g transform="translate({desp} 0)">
          <path d="M86 160 L114 160 L100 216Z" fill="#fff" />
          <path d="M84 162 L100 216 L74 196 L80 170Z M116 162 L100 216 L126 196 L120 170Z" fill={traje === 'lentejuelas' ? '#2a1238' : '#0e0c1a'} />
          <path d="M86 166 L100 172 L86 178Z M114 166 L100 172 L114 178Z" fill="#e0313b" /><circle cx="100" cy="172" r="4" fill="#b81d2a" />
          <circle cx="100" cy="230" r="3.4" fill={traje === 'lentejuelas' ? ink : '#f7c948'} /><circle cx="100" cy="246" r="3.4" fill={traje === 'lentejuelas' ? ink : '#f7c948'} />
          {#if traje === 'esmoquin'}<path d="M128 182 l8 -6 l3 6Z" fill="#e0313b" />{/if}
        </g>
      </g>

      <!-- Cabeza (pivota en el cuello) -->
      <g transform="translate({p.giro * 6} {p.cabNod}) rotate({p.cabInclina} 100 160)">
        <g transform="translate(100 98) scale({cabAncho} 1) translate(-100 -98)">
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
                      transform="translate(100 92) scale({ajuste.zoom}) translate(-100 -92) translate({ajuste.ox} {ajuste.oy})" />
                  </g>
                </g>
              </g>
            </g>
          {:else}
            <g filter="url(#{uid}-papel)">
              <!-- orejas: la del lado hacia el que gira se esconde -->
              {#if p.cabGiro < 0.35}<circle cx={37 + fx * 0.5} cy="104" r="13" fill={skin} />{/if}
              {#if p.cabGiro > -0.35}<circle cx={163 + fx * 0.5} cy="104" r="13" fill={skin} />{/if}
              <ellipse cx="100" cy="98" rx="64" ry="60" fill={skin} />
              <path transform="translate({-fx * 0.4} 0)" d="M38 92 Q30 34 98 30 Q170 28 164 90 Q156 58 126 52 Q140 46 112 40 Q118 52 96 50 Q66 50 56 66 Q44 74 38 92Z" fill="#4a2a1a" />
            </g>
            <!-- Cara: ojos, cejas, nariz y boca sobre la cartulina -->
            <g class="cara">
              {#each [80, 120] as ex, i (i)}
                {@const lejos = i === 0 ? Math.max(0, p.cabGiro) : Math.max(0, -p.cabGiro)}
                {@const x = ex + fx}
                {@const sx = 1 - 0.35 * lejos}
                {@const ceja = i === 0 ? p.cejaI : p.cejaD}
                {@const alto = p.emocion === 'sorpresa' ? 15 : 13}
                <g transform="translate({x} 92) scale({sx} 1)">
                  {#if p.parpado > 0.5}
                    <path d="M-11 1 q11 7 22 0" fill="none" stroke={ink} stroke-width="3" stroke-linecap="round" />
                  {:else if p.emocion === 'risa'}
                    <path d="M-11 4 q11 -14 22 0" fill="none" stroke={ink} stroke-width="3.4" stroke-linecap="round" />
                  {:else}
                    <ellipse rx="11" ry={alto} fill="#fff" stroke={ink} stroke-width="2.4" />
                    <circle cx={2 + p.mirX * 5} cy={2 + p.mirY * 5} r={p.emocion === 'sorpresa' ? 3.4 : 5} fill={ink} />
                    {#if p.emocion === 'tensa' || p.emocion === 'pena'}
                      <path d="M-12 {-alto - 1} H12 V{-alto * 0.25} Q0 {-alto * 0.1} -12 {-alto * 0.25}Z" fill={skin} stroke={ink} stroke-width="2" />
                    {/if}
                  {/if}
                </g>
                <!-- cejas: suben y bajan; con pena el extremo interior sube -->
                {@const yb = 72 - 7 * ceja}
                {@const inner = p.emocion === 'pena' ? -5 : p.emocion === 'tensa' && i === 1 ? 4 : 0}
                {@const xi = i === 0 ? x + 13 * sx : x - 13 * sx}
                {@const xo = i === 0 ? x - 13 * sx : x + 13 * sx}
                <path d="M{xo} {yb} Q{x} {yb - 6} {xi} {yb + inner}" fill="none" stroke="#4a2a1a" stroke-width="6" stroke-linecap="round" />
              {/each}
              <circle cx={64 + fx} cy="118" r="10" fill="#ff8fa3" opacity=".55" /><circle cx={136 + fx} cy="118" r="10" fill="#ff8fa3" opacity=".55" />
              <ellipse cx={100 + fx * 1.4} cy="110" rx="10" ry="8" fill="#e9907a" stroke={ink} stroke-width="1.6" />
              <g transform="translate({100 + fx * 1.2} 133)">
                {#if p.boca === 'A'}
                  <path d="M-17 -5 Q0 -9 17 -5 Q13 22 0 24 Q-13 22 -17 -5Z" fill="#4a1530" stroke={ink} stroke-width="2" />
                  <path d="M-14 -5 Q0 -8 14 -5 L13 0 Q0 -2 -13 0Z" fill="#fff" />
                  <ellipse cx="0" cy="16" rx="8" ry="5" fill="#e0566f" />
                {:else if p.boca === 'E'}
                  <path d="M-18 -3 Q0 -6 18 -3 Q0 13 -18 -3Z" fill="#4a1530" stroke={ink} stroke-width="2" />
                  <path d="M-14 -3 Q0 -5 14 -3 L12 1 Q0 -1 -12 1Z" fill="#fff" />
                {:else if p.boca === 'O'}
                  <ellipse cx="0" cy="4" rx="9" ry="12" fill="#4a1530" stroke={ink} stroke-width="2" />
                {:else if p.boca === 'M'}
                  <path d="M-12 1 H12" stroke={ink} stroke-width="4" stroke-linecap="round" />
                {:else if p.emocion === 'risa'}
                  <path d="M-19 -5 Q0 26 19 -5Z" fill="#4a1530" stroke={ink} stroke-width="2" />
                  <path d="M-15 -4 Q0 -2 15 -4 L13 1 Q0 3 -13 1Z" fill="#fff" />
                {:else if p.emocion === 'sorpresa'}
                  <ellipse cx="0" cy="4" rx="7" ry="9" fill="#4a1530" stroke={ink} stroke-width="2" />
                {:else if p.emocion === 'pena'}
                  <path d="M-13 6 Q0 -4 13 6" fill="none" stroke={ink} stroke-width="3" stroke-linecap="round" />
                {:else if p.emocion === 'tensa'}
                  <path d="M-13 2 L-7 -1 L-2 3 L3 -1 L8 3 L13 0" fill="none" stroke={ink} stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
                {:else if p.emocion === 'neutra'}
                  <path d="M-11 2 Q0 4 11 1" fill="none" stroke={ink} stroke-width="3" stroke-linecap="round" />
                {:else}
                  <path d="M-14 -2 Q0 8 14 -2" fill="none" stroke={ink} stroke-width="3" stroke-linecap="round" />
                {/if}
              </g>
            </g>
          {/if}
          <!-- Gorro de cotillón -->
          <g filter="url(#{uid}-papel)" transform="translate({-fx * 0.3} 0) rotate(18 124 34)">
            <path d="M104 40 L126 -24 L146 38Z" fill="#ff4fa3" />
            <path d="M108 30 L140 28 M112 16 L136 14 M117 2 L132 0" stroke="#f7c948" stroke-width="5" />
            <circle cx="126" cy="-26" r="8" fill="#5be0ff" />
          </g>
        </g>
      </g>

      <!-- Brazos de dos piezas (hombro y codo), delante del cuerpo: micrófono a la izquierda, brazo libre a la derecha -->
      <g filter="url(#{uid}-papel)">
        {@render brazo(-1, hombroI, p.micHombro, p.micCodo, 'puno', true)}
        {@render brazo(1, hombroD, p.brHombro, p.brCodo, p.mano, false)}
      </g>
    </g>
  </svg>
  {#if dice}
    {#key dice}<div class="bocadillo" class:izq={p.x > 0.6}>{dice}</div>{/key}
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
  /* Si se ha desplazado hacia el centro, el bocadillo sale por su izquierda para no salirse de la pantalla */
  .bocadillo.izq { left: auto; right: 62%; border-radius: .7em .7em .15em .7em; transform-origin: 100% 100%; }
  @keyframes entra { from { transform: rotate(-2deg) scale(.3); } }
  @media (prefers-reduced-motion: reduce) { .bocadillo { animation: none; } }
</style>
