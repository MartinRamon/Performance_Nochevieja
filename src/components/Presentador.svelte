<script lang="ts" module>
  import type { RecorteFoto } from '../lib/fotoPresentador';
  let seq = 0;
  export type Variante = 'cartulina' | 'foto';
  export type Traje = 'lentejuelas' | 'esmoquin';
  export type { RecorteFoto };
  export interface AjusteFoto {
    mandibula: number;
    anchoBoca?: number;
    bocaX?: number;
    zoom: number;
    ox: number;
    oy: number;
    recorte?: RecorteFoto;
  }
  export const AJUSTE_FOTO: AjusteFoto = {
    mandibula: 0.68,
    anchoBoca: 0.48,
    bocaX: 0,
    zoom: 1,
    ox: 0,
    oy: 0,
    recorte: 'silueta',
  };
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
  import { esFotoConAlfa, geometriaMandibula } from '../lib/fotoPresentador';

  let {
    actor = undefined, variante = 'cartulina', traje = 'lentejuelas', foto = null, ajuste = AJUSTE_FOTO,
    dice = null, size = 260, guiaMandibula = false, abrirMandibula = false,
  }: {
    actor?: Actor; variante?: Variante; traje?: Traje; foto?: string | null; ajuste?: AjusteFoto;
    dice?: string | null;
    /** Ancho en px (alto ≈ 1,78 veces). */
    size?: number;
    /** Muestra una línea discontinua sobre la línea de corte de la mandíbula (solo en el banco de pruebas). */
    guiaMandibula?: boolean;
    /** Abre temporalmente la mandíbula para ver el corte en directo mientras se ajusta el deslizador. */
    abrirMandibula?: boolean;
  } = $props();

  const uid = `pr${++seq}`;
  // Colores de cartulina (inspirados en la persona de referencia: piel clara sonrosada, pelo castaño oscuro rizado, ojos avellana y cejas pobladas)
  const C = {
    piel: '#f3ccbb', pielSombra: '#dfa994', parpado: '#e4b2a1', mejilla: '#e88b92',
    pelo: '#352720', peloClaro: '#5a4437', peloOscuro: '#221713',
    ojo: '#fbf8ef', iris: '#6d4728', pupila: '#16101a', ceja: '#261b16',
    labio: '#d48288', boca: '#4a1323', lengua: '#d6536b', diente: '#fbf8ef',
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
  const abre = { X: 0, M: 0, E: 6, O: 10, A: 15 } as const;
  const jaw = $derived(Math.max(abre[p.boca], abrirMandibula ? 10 : 0));
  const esSilueta = $derived((ajuste.recorte ?? (esFotoConAlfa(foto) ? 'silueta' : 'ovalo')) === 'silueta');
  const box = $derived(esSilueta
    ? { x: 14, y: -8, w: 172, h: 184, cx: 100, cy: 84 }
    : { x: 32, y: 18, w: 136, h: 152, cx: 100, cy: 94 });
  const jawY = $derived(esSilueta ? box.y + ajuste.mandibula * box.h : 18 + ajuste.mandibula * 148);
  const bocaGeom = $derived(geometriaMandibula(box, jawY, ajuste.anchoBoca, ajuste.bocaX));
  const imgTransform = $derived(
    `translate(${box.cx} ${box.cy}) scale(${ajuste.zoom}) translate(${-box.cx} ${-box.cy}) translate(${ajuste.ox} ${ajuste.oy})`,
  );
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
      <!-- Recorte fotográfico en cartulina: borde de papel y sombra siguiendo la silueta real sin deformar los rasgos -->
      <filter id="{uid}-recorte" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">
        <feMorphology in="SourceAlpha" operator="dilate" radius="2.2" result="bordeAlfa" />
        <feFlood flood-color="#f6efe2" result="papel" />
        <feComposite in="papel" in2="bordeAlfa" operator="in" result="borde" />
        <feOffset in="bordeAlfa" dx="1.8" dy="2.8" result="sombraDesp" />
        <feFlood flood-color="#0d0514" flood-opacity="0.45" result="sombraColor" />
        <feComposite in="sombraColor" in2="sombraDesp" operator="in" result="sombra" />
        <feMerge><feMergeNode in="sombra" /><feMergeNode in="borde" /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
      <!-- Interior oscuro de la boca adaptado al ancho de la cara en la línea de corte (remetido 1,5 px para no asomar por el borde) -->
      <filter id="{uid}-boca" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
        <feMorphology in="SourceAlpha" operator="erode" radius="1.5 0" result="dentro" />
        <feFlood flood-color="#2a0816" result="oscuro" />
        <feComposite in="oscuro" in2="dentro" operator="in" />
      </filter>
      <pattern id="{uid}-lente" width="10" height="10" patternUnits="userSpaceOnUse">
        <rect width="10" height="10" fill="#d8a01c" />
        <circle cx="2.5" cy="2.5" r="2" fill="#f4cb4d" /><circle cx="7.5" cy="7.5" r="2" fill="#efbd36" />
      </pattern>
      <clipPath id="{uid}-ojo"><ellipse rx="16" ry="18" /></clipPath>
      <clipPath id="{uid}-cara"><ellipse cx="100" cy="94" rx="68" ry="74" /></clipPath>
      <clipPath id="{uid}-arriba"><path d={bocaGeom.pathFija} /></clipPath>
      <clipPath id="{uid}-abajo"><rect x={bocaGeom.izq - 0.5} y={jawY} width={bocaGeom.der - bocaGeom.izq + 1} height="320" /></clipPath>
      <clipPath id="{uid}-boca-ancho"><rect x={bocaGeom.izq - 0.5} y="-80" width={bocaGeom.der - bocaGeom.izq + 1} height="400" /></clipPath>
      <clipPath id="{uid}-tira"><rect x="-60" y={jawY - 1} width="320" height="4" /></clipPath>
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
          {#if esSilueta}
            <g filter="url(#{uid}-recorte)" transform="translate({qc * 4} 0)">
              {#if jaw > 0}
                <g clip-path="url(#{uid}-boca-ancho)">
                  <g transform="translate(0 {jawY - 1}) scale(1 {(jaw + 3) / 4}) translate(0 {-(jawY - 1)})">
                    <g filter="url(#{uid}-boca)">
                      <g clip-path="url(#{uid}-tira)">
                        <image href={foto} x={box.x} y={box.y} width={box.w} height={box.h} preserveAspectRatio="xMidYMid meet"
                          transform={imgTransform} />
                      </g>
                    </g>
                  </g>
                </g>
              {/if}
              <g clip-path="url(#{uid}-arriba)">
                <image href={foto} x={box.x} y={box.y} width={box.w} height={box.h} preserveAspectRatio="xMidYMid meet"
                  transform={imgTransform} />
              </g>
              <g transform="translate(0 {jaw})">
                <g clip-path="url(#{uid}-abajo)">
                  <image href={foto} x={box.x} y={box.y} width={box.w} height={box.h} preserveAspectRatio="xMidYMid meet"
                    transform={imgTransform} />
                </g>
              </g>
            </g>
          {:else}
            <g filter="url(#{uid}-papel)">
              <ellipse cx="100" cy="94" rx="72" ry="78" fill={C.piel} />
              {#if jaw > 0}
                <rect x={bocaGeom.guiaIzq} y={jawY - 1} width={Math.max(4, bocaGeom.guiaDer - bocaGeom.guiaIzq)} height={jaw + 3} rx="6" fill="#2a0816" />
              {/if}
              <g clip-path="url(#{uid}-cara)">
                <g clip-path="url(#{uid}-arriba)">
                  <image href={foto} x="32" y="18" width="136" height="152" preserveAspectRatio="xMidYMid slice"
                    transform={imgTransform} />
                </g>
              </g>
              <g transform="translate(0 {jaw})">
                <g clip-path="url(#{uid}-cara)">
                  <g clip-path="url(#{uid}-abajo)">
                    <image href={foto} x="32" y="18" width="136" height="152" preserveAspectRatio="xMidYMid slice"
                      transform={imgTransform} />
                  </g>
                </g>
              </g>
            </g>
          {/if}
          {#if guiaMandibula}
            <g pointer-events="none">
              <line x1={bocaGeom.guiaIzq} y1={jawY} x2={bocaGeom.guiaDer} y2={jawY} stroke="#0a0414" stroke-width="4" stroke-dasharray="6 4" opacity=".7" />
              <line x1={bocaGeom.guiaIzq} y1={jawY} x2={bocaGeom.guiaDer} y2={jawY} stroke="#f7c948" stroke-width="2" stroke-dasharray="6 4" />
              <line x1={bocaGeom.guiaIzq} y1={jawY - 4} x2={bocaGeom.guiaIzq} y2={jawY + 12} stroke="#0a0414" stroke-width="3.5" opacity=".7" />
              <line x1={bocaGeom.guiaIzq} y1={jawY - 4} x2={bocaGeom.guiaIzq} y2={jawY + 12} stroke="#f7c948" stroke-width="1.8" />
              <line x1={bocaGeom.guiaDer} y1={jawY - 4} x2={bocaGeom.guiaDer} y2={jawY + 12} stroke="#0a0414" stroke-width="3.5" opacity=".7" />
              <line x1={bocaGeom.guiaDer} y1={jawY - 4} x2={bocaGeom.guiaDer} y2={jawY + 12} stroke="#f7c948" stroke-width="1.8" />
              <polygon points="{bocaGeom.guiaIzq - 8},{jawY - 4.5} {bocaGeom.guiaIzq - 1},{jawY} {bocaGeom.guiaIzq - 8},{jawY + 4.5}" fill="#f7c948" stroke="#0a0414" stroke-width="1" />
              <polygon points="{bocaGeom.guiaDer + 8},{jawY - 4.5} {bocaGeom.guiaDer + 1},{jawY} {bocaGeom.guiaDer + 8},{jawY + 4.5}" fill="#f7c948" stroke="#0a0414" stroke-width="1" />
            </g>
          {/if}
        {:else}
          <!-- base: orejas, rostro ovalado y melena rizada con volumen arriba y lados cortos -->
          <g filter="url(#{uid}-papel)">
            {#if qc < 0.5}<ellipse cx={26 + fx * 0.6} cy="100" rx="10" ry="15" fill={C.pielSombra} />{/if}
            {#if qc > -0.5}<ellipse cx={174 + fx * 0.6} cy="100" rx="10" ry="15" fill={C.pielSombra} />{/if}
            <path d="M27 88 Q26 24 100 22 Q174 24 173 88 Q172 146 138 164 Q100 176 62 164 Q28 146 27 88 Z" fill={C.piel} />
            <!-- Pelo rizado: lados rebajados y capa frondosa de rizos arriba -->
            <g transform="translate({-fx * 0.35} 0)">
              <!-- Lados cortos junto a las sienes -->
              <path d="M27 84 Q24 54 34 38 L46 44 Q38 62 35 84 Z M173 84 Q176 54 166 38 L154 44 Q162 62 165 84 Z" fill={C.peloOscuro} />
              <!-- Masa principal de rizos esponjosos -->
              <path d="M30 56 Q18 32 38 16 Q46 -4 72 2 Q96 -14 124 -2 Q152 -8 164 16 Q184 30 170 56 Q160 36 142 44 Q124 30 100 42 Q76 30 58 44 Q40 36 30 56 Z" fill={C.pelo} />
              <!-- Rizos delanteros cayendo sobre la frente -->
              <circle cx="48" cy="28" r="16" fill={C.pelo} />
              <circle cx="74" cy="18" r="19" fill={C.pelo} />
              <circle cx="102" cy="14" r="21" fill={C.pelo} />
              <circle cx="130" cy="19" r="19" fill={C.pelo} />
              <circle cx="153" cy="30" r="15" fill={C.pelo} />
              <circle cx="62" cy="36" r="12" fill={C.peloOscuro} opacity=".6" />
              <circle cx="136" cy="36" r="12" fill={C.peloOscuro} opacity=".6" />
              <!-- Mechas y brillos de rizos -->
              <path d="M44 24 Q54 12 66 20 M74 14 Q90 2 106 12 M114 10 Q130 4 142 18 M60 32 Q74 24 88 32 M112 30 Q126 22 140 32"
                fill="none" stroke={C.peloClaro} stroke-width="4.5" stroke-linecap="round" />
            </g>
          </g>
          <!-- rasgos (piezas pequeñas encima) -->
          <g filter="url(#{uid}-fino)">
            <!-- Mejillas sonrosadas -->
            <ellipse cx={54 + fx} cy="118" rx="16" ry="10" fill={C.mejilla} opacity=".45" />
            <ellipse cx={146 + fx} cy="118" rx="16" ry="10" fill={C.mejilla} opacity=".45" />
            {#each [-1, 1] as lado, i (i)}
              {@const lejos = lado < 0 ? Math.max(0, qc) : Math.max(0, -qc)}
              {@const ex = 100 + lado * 25 + fx}
              {@const sx = 1 - 0.36 * lejos}
              {@const ceja = lado < 0 ? p.cejaI : p.cejaD}
              {@const grande = p.emocion === 'sorpresa' ? 1.12 : 1}
              <g transform="translate({ex} 90) scale({sx * grande} {grande})">
                <!-- Sombra suave de ojera cálida -->
                <path d="M-15 11 Q0 22 15 11" fill="none" stroke={C.mejilla} stroke-width="4" stroke-linecap="round" opacity=".38" />
                {#if p.emocion === 'risa' && parpado < 0.5}
                  <path d="M-12 4 Q0 -11 12 4" fill="none" stroke={C.pupila} stroke-width="4.5" stroke-linecap="round" />
                {:else}
                  <ellipse rx="16" ry="18" fill={C.ojo} />
                  {#if parpado < 0.5}
                    <circle cx={p.mirX * 7} cy={p.mirY * 7 + 1} r={p.emocion === 'sorpresa' ? 6.5 : 7.4} fill={C.iris} />
                    <circle cx={p.mirX * 7} cy={p.mirY * 7 + 1} r={p.emocion === 'sorpresa' ? 3.2 : 3.9} fill={C.pupila} />
                    <circle cx={p.mirX * 7 + 2.3} cy={p.mirY * 7 - 1.5} r="1.6" fill="#fff" />
                  {/if}
                  <g clip-path="url(#{uid}-ojo)">
                    {#if parpado > 0.5}
                      <rect x="-18" y="-22" width="36" height="44" fill={C.piel} />
                      <path d="M-15 4 Q0 10 15 4" fill="none" stroke={C.ceja} stroke-width="3" stroke-linecap="round" />
                    {:else if p.emocion === 'tensa' || p.emocion === 'pena'}
                      <path d="M-18 -22 H18 V-1 Q0 {p.emocion === 'pena' ? -9 : 5} -18 -1Z" fill={C.parpado} />
                      <path d="M-16 -1 Q0 {p.emocion === 'pena' ? -9 : 5} 16 -1" fill="none" stroke={C.ceja} stroke-width="2.2" />
                    {:else if p.emocion !== 'sorpresa'}
                      <!-- Párpado superior relajado característico -->
                      <path d="M-18 -22 H18 V-7 Q0 -11 -18 -7Z" fill={C.parpado} />
                      <path d="M-16 -7 Q0 -11 16 -7" fill="none" stroke={C.ceja} stroke-width="2" opacity=".75" />
                    {/if}
                  </g>
                {/if}
              </g>
              <!-- Cejas pobladas, rectas y muy expresivas -->
              <rect x="-17" y="-4.8" width="34" height="9.6" rx="4.2" fill={C.ceja}
                transform="translate({ex} {65 - 8 * ceja - (grande - 1) * 26}) rotate({-lado * cejaAng}) scale({sx} 1)" />
            {/each}
            <!-- Ceño fruncido en emociones tensas -->
            {#if p.emocion === 'tensa'}
              <path d="M{95 + fx} 64 V74 M{105 + fx} 64 V74" stroke={C.pielSombra} stroke-width="2.6" stroke-linecap="round" />
            {/if}
            <!-- Nariz redondeada con puente suave -->
            <path d="M{100 + fx * 1.3} 86 Q{100 + fx * 1.4} 102 {100 + fx * 1.45} 110" fill="none" stroke={C.pielSombra} stroke-width="4" stroke-linecap="round" />
            <ellipse cx={100 + fx * 1.45} cy="113" rx="13" ry="8.5" fill={C.pielSombra} />
            <ellipse cx={98 + fx * 1.45} cy="110.5" rx="6" ry="3.8" fill={C.piel} opacity=".6" />
            <circle cx={93 + fx * 1.45} cy="115.5" r="2.2" fill="#b87d6b" /><circle cx={107 + fx * 1.45} cy="115.5" r="2.2" fill="#b87d6b" />
          </g>
          <!-- boca expresiva con labios carnosos (sin bigote) -->
          <g filter="url(#{uid}-fino)" transform="translate({100 + fx * 1.3} 140) scale({1 - 0.2 * Math.abs(qc)} 1)">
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
              <path d="M-15 0 Q0 -4 15 0 Q0 7 -15 0 Z" fill={C.labio} />
              <path d="M-14 0 H14" stroke={C.boca} stroke-width="2.2" stroke-linecap="round" />
            {:else if p.emocion === 'risa'}
              <path d="M-22 -4 Q0 28 22 -4Z" fill={C.boca} />
              <path d="M-18 -3 Q0 -1 18 -3 L16 2 Q0 4 -16 2Z" fill={C.diente} />
              <ellipse cx="0" cy="13" rx="8" ry="4" fill={C.lengua} />
            {:else if p.emocion === 'sorpresa'}
              <ellipse cx="0" cy="6" rx="8" ry="10" fill={C.boca} />
            {:else if p.emocion === 'pena'}
              <path d="M-15 7 Q0 -3 15 7" fill="none" stroke={C.labio} stroke-width="6.5" stroke-linecap="round" />
              <path d="M-14 7 Q0 -2 14 7" fill="none" stroke={C.boca} stroke-width="2.5" stroke-linecap="round" />
            {:else if p.emocion === 'tensa'}
              <path d="M-17 1 Q0 -3 17 1 Q0 9 -17 1 Z" fill={C.labio} />
              <path d="M-16 1 Q0 -1 16 1" fill="none" stroke={C.boca} stroke-width="2.8" stroke-linecap="round" />
            {:else if p.emocion === 'neutra'}
              <path d="M-16 0 Q0 -5 16 0 Q0 9 -16 0 Z" fill={C.labio} />
              <path d="M-15 0 Q0 2 15 0" fill="none" stroke={C.boca} stroke-width="2.2" stroke-linecap="round" />
            {:else}
              <path d="M-18 -1 Q0 -4 18 -1 Q0 13 -18 -1 Z" fill={C.labio} />
              <path d="M-17 -1 Q0 9 17 -1" fill="none" stroke={C.boca} stroke-width="3" stroke-linecap="round" />
            {/if}
          </g>
        {/if}
        <!-- Gorro de cotillón -->
        <g filter="url(#{uid}-papel)" transform="translate({-fx * 0.3} -10) rotate(24 138 14)">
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
    {#key dice}<div class="bocadillo" class:izq={p.x > 0.6} class:largo={dice.length > 140}>{dice}</div>{/key}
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
  /* Discursos largos (p. ej., presentación de ~30 s): más ancho y tipografía cómoda para no salirse por arriba */
  .bocadillo.largo {
    max-width: min(calc(var(--w) * 2.9), 64vw, var(--globo, 100vw));
    font-size: clamp(15px, calc(var(--w) * .076), 20px);
    line-height: 1.28;
    max-height: 46vh;
    overflow-y: auto;
    transform: rotate(-1deg);
  }
  /* Si se ha desplazado hacia el centro, el bocadillo sale por su izquierda para no salirse de la pantalla */
  .bocadillo.izq { left: auto; right: 62%; border-radius: .7em .7em .15em .7em; transform-origin: 100% 100%; }
  @keyframes entra { from { transform: rotate(-2deg) scale(.3); } }
  @media (prefers-reduced-motion: reduce) { .bocadillo { animation: none; } }
</style>
