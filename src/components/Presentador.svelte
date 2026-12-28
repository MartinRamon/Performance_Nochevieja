<script lang="ts" module>
  let seq = 0;
  export type Variante = 'cartulina' | 'foto';
  export type Traje = 'lentejuelas' | 'esmoquin';
  export interface AjusteFoto { mandibula: number; zoom: number; ox: number; oy: number }
  export const AJUSTE_FOTO: AjusteFoto = { mandibula: 0.68, zoom: 1, ox: 0, oy: 0 };
</script>

<script lang="ts">
  // Presentador de recortables de cartulina: solo dibuja la postura que calcula el actor
  // (src/lib/actuacion.ts). Rasgos del género: piezas planas sin contorno, color de papel con
  // fibra y sombra en el borde; cabeza enorme apoyada en el cuerpo, sin cuello; piernas cortas y
  // manos de manopla; ojos ovalados con pupila de punto, cejas de tira de papel y boca que
  // aletea; vistas que se sustituyen (frente, 3/4) en lugar de girar suavemente. Personaje
  // propio: presentador de gala con tupé, bigote fino, pajarita; habla con las dos manos.
  // Dos cabezas: dibujada o con foto (la foto se parte por la mandíbula, que baja al hablar).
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
  // Colores de cartulina
  const C = {
    piel: '#f2c49c', pielSombra: '#dea27c', mejilla: '#f0908c', pelo: '#3a2316', peloBrillo: '#5b3a24',
    ojo: '#fbf8ef', pupila: '#16101a', ceja: '#2c1a10', boca: '#4a1323', lengua: '#d6536b', diente: '#fbf8ef',
    camisa: '#f5f0e2', pajarita: '#d3312c', pajaritaNudo: '#a8221f', pantalon: '#2b2745', zapato: '#17141d',
    panuelo: '#ff4fa3',
  };
  const T = $derived(traje === 'lentejuelas'
    ? { chaqueta: `url(#${uid}-lente)`, manga: '#d8a01c', solapa: '#2a1840', boton: '#2a1840' }
    : { chaqueta: '#2a2944', manga: '#2a2944', solapa: '#15142a', boton: '#e2b33a' });

  const reducido = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const propio = new Actor({ calma: reducido });
  const yo = $derived(actor ?? propio);
  let p = $state<Postura>({ ...BASE, emocion: 'alegre', mano: 'abierta', manoIzq: 'abierta', boca: 'X', hablando: false });

  // ---- reloj a saltos (12 fps) ----
  let tick: ReturnType<typeof setInterval> | undefined;
  onMount(() => {
    p = yo.update();
    tick = setInterval(() => { if (!document.hidden) p = yo.update(); }, 1000 / 12);
  });
  onDestroy(() => clearInterval(tick));

  // ---- geometría (viewBox 0 -44 200 356; hombros en y=176; pies en y≈298) ----
  const L1 = 40, L2 = 36;
  // Vistas sustituidas, no giros continuos: el cuerpo tiene frente, 3/4 y perfil; la cabeza, pasos de 1/4.
  const qb = $derived(Math.round(p.giro * 2) / 2);
  const qc = $derived(Math.round(p.cabGiro * 4) / 4);
  const ancho = $derived(1 - 0.2 * Math.abs(qb) - (Math.abs(qb) === 1 ? 0.12 : 0));
  const desp = $derived(qb * 12);
  const hombroI = $derived(100 - 40 * ancho + desp * 0.5);
  const hombroD = $derived(100 + 40 * ancho + desp * 0.5);
  const respira = $derived(1 + 0.022 * (p.respira - 0.5));
  const fx = $derived(qc * 26); // los rasgos se corren hacia donde mira
  const abre = { X: 0, M: 0, E: 5, O: 8, A: 13 } as const;
  const jaw = $derived(abre[p.boca]);
  const jawY = $derived(18 + ajuste.mandibula * 148);
  const pasoI = $derived(Math.min(0, p.paso) * 7);
  const pasoD = $derived(-Math.max(0, p.paso) * 7);
  // Cejas: inclinación según la emoción (grados; positivo = extremo interior abajo)
  // Con sorpresa los ojos se quedan muy abiertos (sin parpadeo)
  const parpado = $derived(p.emocion === 'sorpresa' ? 0 : p.parpado);
  const cejaAng = $derived(p.emocion === 'pena' ? -16 : p.emocion === 'tensa' ? 12 : p.emocion === 'sorpresa' ? -4 : 0);
</script>

{#snippet mano(m: Mano, y: number)}
  <g transform="translate(0 {y})">
    {#if m === 'palma'}
      <rect x="-13" y="-8" width="26" height="26" rx="11" fill={C.piel} />
      <rect x="-19" y="-6" width="10" height="16" rx="5" fill={C.piel} transform="rotate(-25 -14 2)" />
      <path d="M-4 10 v8 M4 10 v8" stroke={C.pielSombra} stroke-width="2" stroke-linecap="round" />
    {:else if m === 'abierta'}
      <rect x="-11" y="-8" width="22" height="24" rx="10" fill={C.piel} />
      <rect x="-16" y="-5" width="9" height="13" rx="4.5" fill={C.piel} transform="rotate(-20 -11 1)" />
    {:else}
      {#if m === 'senala'}
        <rect x="-3.5" y="4" width="7" height="20" rx="3.5" fill={C.piel} />
      {:else if m === 'pulgar'}
        <rect x="7" y="-16" width="7" height="16" rx="3.5" fill={C.piel} />
      {/if}
      <rect x="-10.5" y="-8" width="21" height="19" rx="8" fill={C.piel} />
      <path d="M-5 4 h10" stroke={C.pielSombra} stroke-width="2" stroke-linecap="round" />
    {/if}
  </g>
{/snippet}

{#snippet brazo(lado: number, x: number, hombro: number, codo: number, m: Mano)}
  <g transform="translate({x} 176) scale({lado} 1) rotate({-hombro})">
    <rect x="-10" y="-8" width="20" height={L1 + 15} rx="9" fill={T.manga} />
    <g transform="translate(0 {L1}) rotate({codo})">
      <rect x="-9.5" y="-6" width="19" height={L2 + 4} rx="8.5" fill={T.manga} />
      <rect x="-10" y={L2 - 6} width="20" height="7" rx="2" fill={C.camisa} />
      {@render mano(m, L2 + 8)}
    </g>
  </g>
{/snippet}

<div class="pres" class:agachado={p.y > 0.5} class:hablando={p.hablando} style="--w:{size}px; transform: translateX({p.x * size}px)">
  <svg viewBox="0 -44 200 356" aria-hidden="true">
    <defs>
      <!-- Cartulina: corte algo irregular, sombra en el borde y fibra del papel (sin contornos) -->
      <filter id="{uid}-papel" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="7" result="ruido" />
        <feDisplacementMap in="SourceGraphic" in2="ruido" scale="2.4" xChannelSelector="R" yChannelSelector="G" result="pieza" />
        <feOffset in="pieza" dx="1.6" dy="2.6" result="desplazada" />
        <feColorMatrix in="desplazada" type="matrix" values="0 0 0 0 0.05  0 0 0 0 0.02  0 0 0 0 0.08  0 0 0 0.42 0" result="sombra" />
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="grano" />
        <feColorMatrix in="grano" type="matrix" values="0 0 0 0 0.2  0 0 0 0 0.12  0 0 0 0 0.08  0 0 0 0.28 -0.06" result="fibra0" />
        <feComposite in="fibra0" in2="pieza" operator="in" result="fibra" />
        <feMerge><feMergeNode in="sombra" /><feMergeNode in="pieza" /><feMergeNode in="fibra" /></feMerge>
      </filter>
      <!-- Piezas pequeñas de la cara: sombra más corta -->
      <filter id="{uid}-fino" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">
        <feOffset in="SourceGraphic" dx="0.8" dy="1.3" result="d" />
        <feColorMatrix in="d" type="matrix" values="0 0 0 0 0.1  0 0 0 0 0.03  0 0 0 0 0.08  0 0 0 0.35 0" result="s" />
        <feMerge><feMergeNode in="s" /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
      <pattern id="{uid}-lente" width="10" height="10" patternUnits="userSpaceOnUse">
        <rect width="10" height="10" fill="#d8a01c" />
        <circle cx="2.5" cy="2.5" r="2" fill="#f4cb4d" /><circle cx="7.5" cy="7.5" r="2" fill="#efbd36" />
      </pattern>
      <clipPath id="{uid}-ojo"><ellipse rx="16" ry="20" /></clipPath>
      <clipPath id="{uid}-cara"><ellipse cx="100" cy="94" rx="68" ry="74" /></clipPath>
      <clipPath id="{uid}-arriba"><rect x="0" y="-30" width="200" height={jawY + 30} /></clipPath>
      <clipPath id="{uid}-abajo"><rect x="0" y={jawY} width="200" height="200" /></clipPath>
    </defs>

    <!-- Sombra en el suelo: no sube con el salto, se encoge -->
    <ellipse cx="100" cy="300" rx={56 * (1 - Math.min(0.5, Math.max(0, -p.y) * 2.5))} ry="7" fill="rgba(10,0,20,.35)" />

    <g transform="translate(0 {p.y * 200}) translate(100 298) rotate({p.inclina}) scale({1 + p.aplasta * 0.5} {1 - p.aplasta}) translate(-100 -298)">
      <!-- Piernas cortas y zapatos (alterna los pies al andar) -->
      <g filter="url(#{uid}-papel)">
        <g transform="translate({qb * 4} {pasoI})">
          <rect x="72" y="252" width="25" height="40" fill={C.pantalon} />
          <ellipse cx={82 - 4 + qb * 8} cy="294" rx="19" ry="8" fill={C.zapato} />
        </g>
        <g transform="translate({qb * 4} {pasoD})">
          <rect x="103" y="252" width="25" height="40" fill={C.pantalon} />
          <ellipse cx={118 + 4 + qb * 8} cy="294" rx="19" ry="8" fill={C.zapato} />
        </g>
      </g>

      <!-- Cuerpo: chaqueta, camisa, solapas, pajarita y pañuelo (respira; se estrecha al girar) -->
      <g filter="url(#{uid}-papel)" transform="translate(100 262) scale({ancho} {respira}) translate(-100 -262)">
        <path d="M56 166 Q100 154 144 166 L152 258 Q100 268 48 258Z" fill={T.chaqueta} />
        <g transform="translate({desp} 0)">
          <path d="M84 156 L116 156 L100 214Z" fill={C.camisa} />
          {#if qb < 1}<path d="M84 158 L100 214 L74 198 L76 168Z" fill={T.solapa} />{/if}
          {#if qb > -1}<path d="M116 158 L100 214 L126 198 L124 168Z" fill={T.solapa} />{/if}
          <circle cx="100" cy="228" r="3.6" fill={T.boton} /><circle cx="100" cy="244" r="3.6" fill={T.boton} />
          {#if qb > -1}<path d="M122 196 l12 -3 l-2 9 l-12 0Z" fill={C.panuelo} />{/if}
        </g>
      </g>

      <!-- Cabeza enorme apoyada en el cuerpo (pivota abajo) -->
      <g transform="translate({qb * 6} {p.cabNod}) rotate({p.cabInclina} 100 166)">
        {#if variante === 'foto' && foto}
          <g filter="url(#{uid}-papel)">
            <ellipse cx="100" cy="94" rx="72" ry="78" fill={C.piel} />
            <!-- Hueco de la boca, que se ve al bajar la mandíbula -->
            <ellipse cx="100" cy={jawY + 2} rx="28" ry={3 + jaw * 0.9} fill="#3a0c1e" />
            <g clip-path="url(#{uid}-cara)">
              <g clip-path="url(#{uid}-arriba)">
                <image href={foto} x="32" y="18" width="136" height="152" preserveAspectRatio="xMidYMid slice"
                  transform="translate(100 94) scale({ajuste.zoom}) translate(-100 -94) translate({ajuste.ox} {ajuste.oy})" />
              </g>
            </g>
            <g transform="translate(0 {jaw})">
              <g clip-path="url(#{uid}-cara)">
                <g clip-path="url(#{uid}-abajo)">
                  <image href={foto} x="32" y="18" width="136" height="152" preserveAspectRatio="xMidYMid slice"
                    transform="translate(100 94) scale({ajuste.zoom}) translate(-100 -94) translate({ajuste.ox} {ajuste.oy})" />
                </g>
              </g>
            </g>
          </g>
        {:else}
          <!-- base: orejas, cabeza y pelo con tupé -->
          <g filter="url(#{uid}-papel)">
            {#if qc < 0.5}<ellipse cx={22 + fx * 0.6} cy="100" rx="11" ry="15" fill={C.pielSombra} />{/if}
            {#if qc > -0.5}<ellipse cx={178 + fx * 0.6} cy="100" rx="11" ry="15" fill={C.pielSombra} />{/if}
            <ellipse cx="100" cy="92" rx="79" ry="75" fill={C.piel} />
            <g transform="translate({-fx * 0.35} 0)">
              <path d="M24 84 Q20 22 92 14 Q168 8 178 80 Q170 52 150 44 Q128 36 104 42 Q74 48 56 46 Q36 52 24 84Z" fill={C.pelo} />
              <!-- tupé -->
              <path d="M58 46 Q46 6 96 -2 Q132 -6 138 22 Q118 8 96 16 Q74 24 72 46Z" fill={C.pelo} />
              <path d="M78 22 Q92 6 116 6" fill="none" stroke={C.peloBrillo} stroke-width="5" stroke-linecap="round" />
              <!-- patillas -->
              <rect x="26" y="70" width="10" height="26" rx="4" fill={C.pelo} /><rect x="164" y="70" width="10" height="26" rx="4" fill={C.pelo} />
            </g>
          </g>
          <!-- rasgos (piezas pequeñas encima) -->
          <g filter="url(#{uid}-fino)">
            {#each [-1, 1] as lado, i (i)}
              {@const lejos = lado < 0 ? Math.max(0, qc) : Math.max(0, -qc)}
              {@const ex = 100 + lado * 21 + fx}
              {@const sx = 1 - 0.38 * lejos}
              {@const ceja = lado < 0 ? p.cejaI : p.cejaD}
              {@const grande = p.emocion === 'sorpresa' ? 1.12 : 1}
              <g transform="translate({ex} 88) scale({sx * grande} {grande})">
                {#if p.emocion === 'risa' && parpado < 0.5}
                  <path d="M-12 4 Q0 -12 12 4" fill="none" stroke={C.pupila} stroke-width="4.5" stroke-linecap="round" />
                {:else}
                  <ellipse rx="16" ry="20" fill={C.ojo} />
                  {#if parpado < 0.5}
                    <circle cx={p.mirX * 8} cy={p.mirY * 9} r={p.emocion === 'sorpresa' ? 3 : 3.8} fill={C.pupila} />
                  {/if}
                  <g clip-path="url(#{uid}-ojo)">
                    {#if parpado > 0.5}
                      <rect x="-18" y="-22" width="36" height="44" fill={C.piel} />
                      <path d="M-15 4 Q0 10 15 4" fill="none" stroke={C.pupila} stroke-width="3" stroke-linecap="round" />
                    {:else if p.emocion === 'tensa' || p.emocion === 'pena'}
                      <path d="M-18 -22 H18 V-4 Q0 {p.emocion === 'pena' ? -12 : 2} -18 -4Z" fill={C.piel} />
                    {/if}
                  </g>
                {/if}
              </g>
              <!-- ceja: tira de papel -->
              <rect x="-14" y="-3.5" width="28" height="7" rx="3.5" fill={C.ceja}
                transform="translate({ex} {62 - 9 * ceja - (grande - 1) * 30}) rotate({-lado * cejaAng}) scale({sx} 1)" />
            {/each}
            <circle cx={54 + fx} cy="122" r="9" fill={C.mejilla} opacity=".7" /><circle cx={146 + fx} cy="122" r="9" fill={C.mejilla} opacity=".7" />
            <ellipse cx={100 + fx * 1.5} cy="112" rx="9" ry="7" fill={C.pielSombra} />
          </g>
          <!-- boca que aletea, bajo un bigote fino -->
          <g filter="url(#{uid}-fino)" transform="translate({100 + fx * 1.3} 138) scale({1 - 0.2 * Math.abs(qc)} 1)">
            {#if p.boca === 'A'}
              <path d="M-19 -4 Q0 -8 19 -4 Q15 22 0 24 Q-15 22 -19 -4Z" fill={C.boca} />
              <path d="M-16 -4 Q0 -7 16 -4 L15 1 Q0 -1 -15 1Z" fill={C.diente} />
              <ellipse cx="0" cy="15" rx="9" ry="5" fill={C.lengua} />
            {:else if p.boca === 'E'}
              <path d="M-20 -3 Q0 -6 20 -3 Q0 14 -20 -3Z" fill={C.boca} />
              <path d="M-16 -3 Q0 -5 16 -3 L14 1 Q0 -1 -14 1Z" fill={C.diente} />
            {:else if p.boca === 'O'}
              <ellipse cx="0" cy="5" rx="10" ry="13" fill={C.boca} />
            {:else if p.boca === 'M'}
              <rect x="-13" y="-1" width="26" height="5" rx="2.5" fill={C.boca} />
            {:else if p.emocion === 'risa'}
              <path d="M-22 -4 Q0 28 22 -4Z" fill={C.boca} />
              <path d="M-18 -3 Q0 -1 18 -3 L16 2 Q0 4 -16 2Z" fill={C.diente} />
              <ellipse cx="0" cy="13" rx="8" ry="4" fill={C.lengua} />
            {:else if p.emocion === 'sorpresa'}
              <ellipse cx="0" cy="6" rx="8" ry="10" fill={C.boca} />
            {:else if p.emocion === 'pena'}
              <path d="M-15 8 Q0 -4 15 8" fill="none" stroke={C.boca} stroke-width="5" stroke-linecap="round" />
            {:else if p.emocion === 'tensa'}
              <rect x="-15" y="-3" width="30" height="9" rx="3" fill={C.diente} />
              <path d="M-15 1.5 H15 M-7 -3 V6 M0 -3 V6 M7 -3 V6" stroke={C.boca} stroke-width="1.6" />
            {:else if p.emocion === 'neutra'}
              <rect x="-12" y="0" width="24" height="5" rx="2.5" fill={C.boca} />
            {:else}
              <path d="M-17 -1 Q0 12 17 -1" fill="none" stroke={C.boca} stroke-width="5" stroke-linecap="round" />
            {/if}
            <path d="M-20 -9 Q-10 -15 0 -10 Q10 -15 20 -9 Q10 -8 0 -6 Q-10 -8 -20 -9Z" fill={C.pelo} />
          </g>
        {/if}
        <!-- Gorro de cotillón -->
        <g filter="url(#{uid}-papel)" transform="translate({-fx * 0.3} 0) rotate(20 132 14)">
          <path d="M112 20 L134 -40 L156 18Z" fill="#ff4fa3" />
          <path d="M116 8 L150 6 M121 -6 L146 -8 M126 -20 L141 -22" stroke="#f7c948" stroke-width="5" />
          <circle cx="134" cy="-42" r="8" fill="#5be0ff" />
        </g>
      </g>

      <!-- Brazos de dos piezas (hombro y codo), delante del cuerpo; la derecha (del espectador) es la que señala -->
      <g filter="url(#{uid}-papel)">
        {@render brazo(-1, hombroI, p.izHombro, p.izCodo, p.manoIzq)}
        {@render brazo(1, hombroD, p.brHombro, p.brCodo, p.mano)}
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
    position: absolute; left: 62%; bottom: 88%; width: max-content; max-width: min(calc(var(--w) * 1.5), var(--globo, 100vw));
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
