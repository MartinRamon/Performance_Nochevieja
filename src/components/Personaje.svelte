<script lang="ts" module>
  /** Lo que dice cada personaje al reaccionar. */
  export const FRASE: Record<string, string> = {
    gato: '¡Miau!', uva: '¡Glup!', chupito: '¡Hip!', estampita: '¡Amén!',
    braga: '¡Olé!', decimo: '¡El Gordo!', cava: '¡Pop!', campana: '¡Dong!',
  };
  /** `quiet`: saltito sin bocadillo (p. ej., al salir un número de su cartón). */
  export interface Reaccion { seq: number; n: number; say?: string | null; quiet?: boolean }
</script>

<script lang="ts">
  // Personaje de guiñol: el objeto del tótem con cara, piernas y estado de ánimo.
  // En reposo apenas respira; cuando su jugador lo toca hace su reacción propia
  // (más grande si son varios toques seguidos).
  import { totemDef, type TotemMood } from '../lib/totems';

  let {
    id, mood = 'reposo', crown = null, size = 100, react = null, title = null, mini = false,
  }: {
    id: string; mood?: TotemMood; crown?: 'linea' | 'bingo' | null;
    /** Ancho en px (el alto es 1,38 veces). */
    size?: number;
    /** Cada cambio de `seq` dispara la reacción; `n` toques seguidos la agrandan. */
    react?: Reaccion | null;
    title?: string | null;
    /** Solo el dibujo, quieto, sin piernas ni efectos y del tamaño de su contenedor (marca del cartón). */
    mini?: boolean;
  } = $props();

  const def = $derived(totemDef(id));
  const ink = '#241040';

  type Face = { x: number; y: number; dx: number; my: number | null };
  // `caja`: recorte del dibujo sin piernas (x y ancho alto), para la versión mini
  const GEO: Record<string, { bottom: number; legs: [number, number]; top: number; face: Face | null; caja: string }> = {
    gato: { bottom: 88, legs: [42, 58], top: 19, face: null, caja: '26 16 60 76' },
    uva: { bottom: 82, legs: [45, 59], top: 18, face: { x: 52, y: 50, dx: 7, my: 9 }, caja: '29 14 48 73' },
    chupito: { bottom: 77, legs: [43, 57], top: 18, face: { x: 50, y: 55, dx: 7, my: 9 }, caja: '30 15 47 66' },
    estampita: { bottom: 79, legs: [42, 58], top: 18, face: null, caja: '27 15 46 68' },
    braga: { bottom: 60, legs: [36, 64], top: 34, face: { x: 50, y: 45, dx: 12, my: 15 }, caja: '19 30 62 46' },
    decimo: { bottom: 70, legs: [36, 64], top: 30, face: { x: 57, y: 39, dx: 8, my: null }, caja: '17 27 66 46' },
    cava: { bottom: 84, legs: [42, 58], top: 20, face: { x: 50, y: 46, dx: 6, my: 6 }, caja: '31 17 38 70' },
    campana: { bottom: 74, legs: [37, 63], top: 18, face: { x: 50, y: 46, dx: 7, my: 10 }, caja: '23 15 54 72' },
  };
  const geo = $derived(GEO[id] ?? GEO.gato);
  const big = $derived(!react?.quiet && (react?.n ?? 0) >= 3);
  const bubble = $derived(react && react.seq > 0 && !react.quiet
    ? (react.say ?? (mood === 'cerca' ? '¡Me falta una!' : FRASE[id] ?? '¡Eh!')) + (react.n >= 5 ? ` ×${react.n}` : '')
    : null);

  // Partículas de la reacción, deterministas por índice (sin Math.random: mismas en cada repetición).
  const PART: Record<string, string> = {
    gato: 'chispa', uva: 'uva', chupito: 'gota', estampita: 'rayo', braga: 'corazon', decimo: 'moneda', cava: 'espuma', campana: 'onda',
  };
  const parts = $derived.by(() => {
    if (!react || react.seq <= 0 || react.quiet) return [];
    const kind = PART[id] ?? 'chispa';
    const count = kind === 'onda' ? (big ? 4 : 2) : big ? 14 : 8;
    return Array.from({ length: count }, (_, i) => {
      const a = kind === 'rayo' ? (i / count) * 360 : -160 + (140 * (i + 0.5)) / count + ((i * 37) % 11) - 5;
      const dist = (kind === 'rayo' ? 0.75 : 0.55 + ((i * 53) % 7) / 14) * (big ? 1.35 : 1);
      return { kind, a, dist, d: (i % 4) * 0.05 + (kind === 'onda' ? i * 0.22 : 0) };
    });
  });
</script>

<span class="pj m-{mini ? 'mini' : mood}" style="--w:{size}px" role="img" aria-label={title ?? def?.name ?? 'Personaje'}>
  {#if !mini && mood === 'cerca'}<span class="cerca-glow" aria-hidden="true"></span>{/if}
  {#key react?.seq ?? 0}
    <span class="act r-{id}" class:reacting={!!react && react.seq > 0 && !react.quiet} class:quiet={!!react?.quiet && react.seq > 0} class:big>
      <svg viewBox={mini ? geo.caja : '0 -30 100 138'} preserveAspectRatio={mini ? 'xMidYMax meet' : undefined} aria-hidden="true">
        {#if !mini}<ellipse class="shadow" cx="50" cy="104" rx="24" ry="3.5" />{/if}

        {#if mood === 'racha'}
          <g class="flames">
            <path d="M18 100 Q20 70 30 74 Q28 60 40 56 Q38 72 50 66 Q48 54 60 50 Q60 66 70 62 Q68 74 82 72 Q84 86 82 100Z" fill="#ff7a1a" />
            <path d="M26 100 Q30 80 38 82 Q38 72 48 70 Q48 80 56 76 Q58 70 66 72 Q66 82 76 84 L76 100Z" fill="#ffd23f" />
          </g>
        {/if}

        {#if !mini}
          <g class="legs">
            {#each geo.legs as x, i (i)}
              <path d="M{x} {geo.bottom - 3} V100" stroke={ink} stroke-width="4.5" stroke-linecap="round" />
              <ellipse cx={x + (i ? 3 : -3)} cy="101.5" rx="6.5" ry="3.6" fill={ink} />
            {/each}
          </g>
        {/if}

        <g class="art">
          {#if id === 'gato'}
            <ellipse cx="50" cy="74" rx="21" ry="15" fill="#fff" stroke={ink} stroke-width="2.5" />
            <path d="M29 36 L32 19 L43 29 Q50 27 57 29 L68 19 L71 36 Q75 56 50 57 Q25 56 29 36Z" fill="#fff" stroke={ink} stroke-width="2.5" stroke-linejoin="round" />
            <path d="M34 24 L36 31 L40 28Z M66 24 L64 31 L60 28Z" fill="#ff9fc4" />
            {#if mood === 'telaranas'}
              <path d="M39 42 h7 M54 42 h7" stroke={ink} stroke-width="2.5" stroke-linecap="round" />
            {:else if mood === 'cerca'}
              <circle cx="42.5" cy="41" r="3.6" fill={ink} /><circle cx="57.5" cy="41" r="3.6" fill={ink} />
              <circle cx="43.6" cy="39.8" r="1.2" fill="#fff" /><circle cx="58.6" cy="39.8" r="1.2" fill="#fff" />
            {:else}
              <path d="M39 41 q3.5 -4 7 0 M54 41 q3.5 -4 7 0" fill="none" stroke={ink} stroke-width="2.5" stroke-linecap="round" />
            {/if}
            {#if mood === 'humo'}<path d="M38 35 l8 3 M62 35 l-8 3" stroke={ink} stroke-width="2.4" stroke-linecap="round" />{/if}
            <path d="M47 47 h6 l-3 3Z" fill="#ff6f9a" />
            <path d="M33 56 Q50 63 67 56" fill="none" stroke="#e0313b" stroke-width="5" stroke-linecap="round" />
            <circle cx="50" cy="62" r="4.5" fill="#f7c948" stroke={ink} stroke-width="2" />
            <g class="paw"><ellipse cx="76" cy="40" rx="6.5" ry="10" fill="#fff" stroke={ink} stroke-width="2.5" /></g>
          {:else if id === 'uva'}
            <path d="M51 31 Q52 22 57 18" fill="none" stroke="#6b4a1f" stroke-width="3" stroke-linecap="round" />
            <path d="M54 25 Q66 14 74 24 Q64 30 54 25Z" fill="#5fbf3a" stroke={ink} stroke-width="2" />
            {#each [[40, 40], [52, 38], [64, 40], [46, 52], [58, 52], [52, 64], [40, 64], [64, 64], [52, 76]] as [x, y], i (i)}
              <circle cx={x} cy={y} r="8" fill="#8a3fb0" stroke={ink} stroke-width="2" />
              <circle cx={x - 2.5} cy={y - 3} r="2" fill="#fff" opacity=".7" />
            {/each}
          {:else if id === 'chupito'}
            <path d="M33 26 H67 L61 78 H39Z" fill="#ffffffb0" stroke={ink} stroke-width="2.5" stroke-linejoin="round" />
            <path d="M35.5 42 H64.5 L60.5 75 H39.5Z" fill="#f3a712" />
            <path d="M35.5 42 H64.5" stroke="#fff3c4" stroke-width="3" />
            <path d="M38 32 L40 40" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8" />
            <circle cx="66" cy="26" r="8" fill="#f9e04b" stroke={ink} stroke-width="2" />
            <path d="M66 18 V34 M58 26 H74 M60.5 20.5 L71.5 31.5 M71.5 20.5 L60.5 31.5" stroke="#fff6b0" stroke-width="1.5" />
          {:else if id === 'estampita'}
            <path d="M30 80 V38 A20 20 0 0 1 70 38 V80Z" fill="#fff8e1" stroke={ink} stroke-width="2.5" />
            <circle class="halo" cx="50" cy="40" r="11" fill="none" stroke="#f7c948" stroke-width="4" />
            <circle cx="50" cy="44" r="6.5" fill="#f5c9a0" stroke={ink} stroke-width="2" />
            {#if mood === 'telaranas'}<path d="M47 44 h2 M51 44 h2" stroke={ink} stroke-width="1.4" />
            {:else}<circle cx="48" cy="43.5" r="1" fill={ink} /><circle cx="52" cy="43.5" r="1" fill={ink} />{/if}
            <path d="M37 78 Q39 55 50 53 Q61 55 63 78Z" fill="#3d7be0" stroke={ink} stroke-width="2" />
            <path d="M50 58 V74 M44 64 H56" stroke="#fff" stroke-width="2" />
          {:else if id === 'braga'}
            <path d="M22 34 H78 L74 50 Q60 54 56 72 H44 Q40 54 26 50Z" fill="#e0313b" stroke={ink} stroke-width="2.5" stroke-linejoin="round" />
            <path d="M22.5 34 H77.5 L76.5 40 H23.5Z" fill="#b81d2a" stroke={ink} stroke-width="2" />
            <path d="M46 47 L50 50 L46 53Z M54 47 L50 50 L54 53Z" fill="#ffd1dc" stroke={ink} stroke-width="1.2" />
          {:else if id === 'decimo'}
            <rect x="20" y="30" width="60" height="40" rx="4" fill="#f6e7b0" stroke={ink} stroke-width="2.5" />
            <path d="M34 32 V68" stroke={ink} stroke-width="1.5" stroke-dasharray="3 3" />
            <text x="57" y="58" text-anchor="middle" font-family="Bungee, sans-serif" font-size="13" fill="#b81d2a">31·12</text>
            <circle cx="27" cy="50" r="4" fill="#e0313b" />
            <path d="M42 64 H72" stroke="#c9a85a" stroke-width="2" />
          {:else if id === 'cava'}
            {#each [[30, 30, 3], [26, 44, 2.2], [72, 28, 2.6], [76, 46, 2]] as [x, y, r], i (i)}<circle class="bubble" cx={x} cy={y} r={r} fill="#fff" opacity=".8" />{/each}
            <path d="M44 20 H56 V34 Q66 42 66 54 V80 Q66 84 62 84 H38 Q34 84 34 80 V54 Q34 42 44 34Z" fill="#2f6b3a" stroke={ink} stroke-width="2.5" stroke-linejoin="round" />
            <path class="cork" d="M44 20 H56 V36 Q50 39 44 36Z" fill="#f7c948" stroke={ink} stroke-width="2" />
            <rect x="38" y="58" width="24" height="15" rx="2" fill="#f6e7b0" stroke={ink} stroke-width="1.5" />
            <path d="M42 64 H58 M44 68 H56" stroke="#b81d2a" stroke-width="1.6" />
          {:else if id === 'campana'}
            <path d="M44 24 Q50 16 56 24" fill="none" stroke="#e0313b" stroke-width="4" stroke-linecap="round" />
            <path d="M50 24 Q36 26 33 48 L28 70 H72 L67 48 Q64 26 50 24Z" fill="#f7c948" stroke={ink} stroke-width="2.5" stroke-linejoin="round" />
            <path d="M38 36 Q36 46 35 60" stroke="#fff6d5" stroke-width="3" fill="none" stroke-linecap="round" />
            <rect x="26" y="68" width="48" height="6" rx="3" fill="#d9a520" stroke={ink} stroke-width="2" />
            <circle class="clapper" cx="50" cy="79" r="5" fill="#a8740b" stroke={ink} stroke-width="2" />
          {/if}

          {#if geo.face}
            {@const f = geo.face}
            <g class="face" transform="translate({f.x} {f.y})">
              {#if mood === 'racha'}
                <path d="M{-f.dx - 4} 1 q4 -6 8 0 M{f.dx - 4} 1 q4 -6 8 0" fill="none" stroke={ink} stroke-width="2.6" stroke-linecap="round" />
              {:else if mood === 'telaranas'}
                <path d="M{-f.dx - 3.5} 0 q3.5 3 7 0 M{f.dx - 3.5} 0 q3.5 3 7 0" fill="none" stroke={ink} stroke-width="2.2" stroke-linecap="round" />
              {:else}
                <g class="eyes">
                  {#each [-f.dx, f.dx] as ex, i (i)}
                    <ellipse cx={ex} cy="0" rx="4.3" ry="5.2" fill="#fff" stroke={ink} stroke-width="1.6" />
                    {#if mood === 'cerca'}
                      <path d="M{ex} -3.4 l1.1 2.3 2.3 1.1 -2.3 1.1 -1.1 2.3 -1.1 -2.3 -2.3 -1.1 2.3 -1.1Z" fill="#e0a400" />
                    {:else}
                      <circle cx={ex + (mood === 'congelado' ? 0 : 0.6)} cy={mood === 'humo' ? 1.2 : 0.6} r={mood === 'congelado' ? 1.5 : 2.3} fill={ink} />
                    {/if}
                  {/each}
                </g>
              {/if}
              {#if mood === 'humo'}
                <path d="M{-f.dx - 5} -8 l9 3.5 M{f.dx + 5} -8 l-9 3.5" stroke={ink} stroke-width="2.4" stroke-linecap="round" />
              {/if}
              {#if f.my != null}
                {#if mood === 'racha'}
                  <path d="M-6 {f.my - 2} Q0 {f.my + 7} 6 {f.my - 2}Z" fill="#7a1030" stroke={ink} stroke-width="1.6" stroke-linejoin="round" />
                {:else if mood === 'cerca'}
                  <ellipse cx="0" cy={f.my} rx="3" ry="3.8" fill="#7a1030" stroke={ink} stroke-width="1.6" />
                {:else if mood === 'congelado'}
                  <path d="M-6 {f.my} l2 -2 2 2 2 -2 2 2 2 -2 2 2" fill="none" stroke={ink} stroke-width="1.6" stroke-linejoin="round" />
                {:else if mood === 'humo'}
                  <path d="M-5 {f.my + 1.5} Q0 {f.my - 2} 5 {f.my + 1.5}" fill="none" stroke={ink} stroke-width="2.2" stroke-linecap="round" />
                {:else if mood === 'telaranas'}
                  <ellipse cx="0" cy={f.my} rx="2" ry="1.5" fill={ink} />
                {:else}
                  <path d="M-4 {f.my - 1} Q0 {f.my + 3} 4 {f.my - 1}" fill="none" stroke={ink} stroke-width="2.2" stroke-linecap="round" />
                {/if}
              {/if}
            </g>
          {/if}
        </g>

        {#if mood === 'congelado'}
          <g class="ice">
            <rect x="15" y={geo.top - 8} width="70" height={106 - geo.top} rx="8" fill="#bfeaff" fill-opacity=".42" stroke="#e9f8ff" stroke-width="2" />
            <path d="M22 {geo.top + 2} l8 -6 M24 {geo.top + 12} l14 -11 M74 96 l6 -5" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".85" />
          </g>
        {:else if mood === 'telaranas'}
          <g class="web" stroke="#fff" stroke-width="1.6" fill="none">
            <path d="M8 {geo.top - 14} L30 {geo.top + 6} M8 {geo.top + 8} L30 {geo.top + 6} M26 {geo.top - 18} L30 {geo.top + 6}" />
            <path d="M12 {geo.top + 4} Q18 {geo.top - 2} 16 {geo.top - 9} Q22 {geo.top - 12} 27 {geo.top - 14}" />
            <path d="M74 {geo.top - 22} V{geo.top - 4}" />
            <circle cx="74" cy={geo.top - 2} r="3" fill={ink} stroke="none" />
          </g>
          <g class="zz" fill="#fff" font-family="Bungee, sans-serif">
            <text x="70" y={geo.top - 6} font-size="10">z</text><text x="80" y={geo.top - 16} font-size="13">z</text>
          </g>
        {/if}
        {#if mood === 'humo'}
          <g class="smoke" fill="#e4dfec">
            <circle cx="40" cy={geo.top - 6} r="7" /><circle cx="54" cy={geo.top - 12} r="9" /><circle cx="64" cy={geo.top - 4} r="6" />
          </g>
        {/if}
        {#if mood === 'cerca'}
          <g class="sparks" fill="#fff6b0">
            <path d="M8 30 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3Z" /><path d="M88 74 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5Z" />
            <path d="M90 14 l2 4.5 4.5 2 -4.5 2 -2 4.5 -2 -4.5 -4.5 -2 4.5 -2Z" />
          </g>
        {/if}
        {#if crown}
          <path class="crown" transform="translate(0 {geo.top - 21})" d="M30 6 L34 -10 L42 0 L50 -13 L58 0 L66 -10 L70 6Z"
            fill={crown === 'bingo' ? '#ff4fa3' : '#f7c948'} stroke={ink} stroke-width="2.5" stroke-linejoin="round" />
        {/if}
      </svg>
    </span>
    <!-- Fuera del cuerpo: no giran con él -->
    {#each parts as p, i (i)}
      <span class="part {p.kind}" style="--a:{p.a}deg; --dist:{p.dist}; --d:{p.d}s"></span>
    {/each}
    {#if bubble}<span class="bubble" class:long={bubble.length > 8}>{bubble}</span>{/if}
  {/key}
</span>

<style>
  .pj {
    --h: calc(var(--w) * 1.38);
    position: relative; display: inline-block; width: var(--w); height: var(--h); flex: none; line-height: 0;
  }
  .pj.m-mini { display: block; width: 100%; height: 100%; }
  .act { position: absolute; inset: 0; transform-origin: 50% 96%; }
  svg { width: 100%; height: 100%; overflow: visible; }
  .m-mini svg { overflow: hidden; }
  .shadow { fill: rgba(0, 0, 0, .35); }
  .art, .legs { transform-origin: 50px 100px; }

  /* ---- estados ---- */
  .m-reposo .art { animation: breathe 3.2s ease-in-out infinite; }
  .m-reposo .eyes { animation: blink 5.5s infinite; transform-box: fill-box; transform-origin: center; }
  .cerca-glow {
    position: absolute; inset: 8% -12% 0; border-radius: 50%; pointer-events: none;
    background: radial-gradient(circle, rgba(255, 224, 102, .55) 0%, rgba(255, 224, 102, 0) 70%);
    animation: glow 1s ease-in-out infinite alternate;
  }
  .m-cerca .art { animation: eager .45s ease-in-out infinite alternate; }
  .m-racha .art { animation: hop .5s ease-in-out infinite alternate; }
  .m-racha .flames { animation: flicker .35s ease-in-out infinite alternate; transform-origin: 50px 100px; }
  .m-humo .art { animation: fume .25s steps(2) infinite; }
  .m-congelado .art { filter: saturate(.45) brightness(1.08); animation: shiver .12s linear infinite alternate; }
  .m-telaranas .art, .m-telaranas .legs { filter: grayscale(.85) brightness(.85); }
  .m-telaranas .art { transform: rotate(-6deg) translateY(2px); }
  .smoke circle { animation: smoke 2.4s ease-out infinite; transform-box: fill-box; transform-origin: center; }
  .smoke circle:nth-child(2) { animation-delay: -.8s; }
  .smoke circle:nth-child(3) { animation-delay: -1.6s; }
  .sparks path { animation: twinkle 1s ease-in-out infinite alternate; transform-box: fill-box; transform-origin: center; }
  .sparks path:nth-child(2) { animation-delay: -.4s; }
  .sparks path:nth-child(3) { animation-delay: -.7s; }
  .zz text { animation: zz 2.6s ease-in-out infinite; }
  .zz text:nth-child(2) { animation-delay: -1.3s; }
  .m-racha .paw, .m-cerca .paw { animation: wave .35s ease-in-out infinite alternate; transform-origin: 74px 50px; }
  .m-racha .clapper, .m-cerca .clapper { animation: swing .4s ease-in-out infinite alternate; transform-origin: 50px 70px; }
  .crown { animation: crown .6s cubic-bezier(.2, 1.6, .4, 1) both; }

  /* ---- reacciones propias (al tocarlo desde el móvil) ---- */
  .quiet { animation: r-tick .6s cubic-bezier(.2, 1.4, .4, 1); }
  .reacting { --amp: 1; animation: r-hop .9s cubic-bezier(.2, 1.3, .4, 1); }
  .reacting.big { --amp: 1.6; animation-duration: 1.3s; }
  .reacting.r-gato .paw { animation: wave .12s ease-in-out 8 alternate; transform-origin: 74px 50px; }
  .reacting.r-chupito { animation: r-drink 1.3s ease-in-out; }
  .reacting.r-estampita { animation: r-float 1.4s ease-in-out; }
  .reacting.r-estampita .halo { animation: halo .35s ease-in-out 4 alternate; transform-box: fill-box; transform-origin: center; }
  .reacting.r-braga { animation: r-spin 1.1s cubic-bezier(.3, 1.2, .4, 1); }
  .reacting.r-decimo { animation: r-flip 1.1s cubic-bezier(.3, 1.2, .4, 1); }
  .reacting.r-cava { animation: r-shake 1.2s ease-in-out; }
  .reacting.r-cava .cork { animation: cork 1.2s ease-out; transform-box: fill-box; transform-origin: center; }
  .reacting.r-campana { animation: r-ring 1.4s ease-in-out; transform-origin: 50% 10%; }
  .reacting.r-campana .clapper { animation: swing .18s ease-in-out 7 alternate; transform-origin: 50px 70px; }

  .bubble {
    position: absolute; left: 50%; bottom: 88%; transform: translate(-50%, 0); white-space: nowrap; line-height: 1;
    font-family: var(--font-display); font-size: max(12px, calc(var(--w) * .17)); color: #241040; background: #fff;
    padding: .32em .55em .38em; border-radius: 1em; box-shadow: 0 4px 0 rgba(0, 0, 0, .25);
    animation: bubble 1.6s cubic-bezier(.2, 1.5, .4, 1) both; z-index: 2;
  }
  .bubble::after {
    content: ''; position: absolute; left: 50%; top: 100%; margin-left: -.35em; border: .35em solid transparent; border-top-color: #fff;
  }
  .bubble.long { font-size: max(11px, calc(var(--w) * .13)); }

  .part {
    position: absolute; left: 50%; top: 42%; width: calc(var(--w) * .12); height: calc(var(--w) * .12); margin: calc(var(--w) * -.06);
    border-radius: 50%; animation: fly 1.1s cubic-bezier(.15, .7, .4, 1) var(--d) both; pointer-events: none;
  }
  .part.uva { background: radial-gradient(circle at 35% 30%, #d9a7ef, #8a3fb0 60%); border: 1.5px solid #241040; }
  .part.gota { width: calc(var(--w) * .08); height: calc(var(--w) * .11); background: #7fe0ff; border-radius: 50% 50% 50% 50% / 60% 60% 40% 40%; }
  .part.chispa { background: #fff6b0; clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%); }
  .part.rayo { width: calc(var(--w) * .05); height: calc(var(--w) * .22); border-radius: 3px; background: linear-gradient(#fff6b0, #f7c948); animation-name: ray; }
  .part.corazon { background: #ff4fa3; clip-path: path('M6 11 C-4 4 1 -2 6 3 C11 -2 16 4 6 11Z'); width: 12px; height: 12px; margin: -6px; transform-origin: center; border-radius: 0; scale: calc(var(--w) / 70); }
  .part.moneda { background: radial-gradient(circle at 35% 30%, #fff1b0, #e0a400 65%); border: 1.5px solid #a8740b; }
  .part.espuma { background: #fff; opacity: .9; }
  .part.onda {
    left: 50%; top: 30%; width: calc(var(--w) * .9); height: calc(var(--w) * .9); margin: calc(var(--w) * -.45);
    background: none; border: 3px solid #f7c948; animation-name: wave-ring; animation-duration: 1s;
  }

  @keyframes breathe { 50% { transform: scaleY(1.025) scaleX(.99); } }
  @keyframes blink { 0%, 95%, 100% { transform: scaleY(1); } 97% { transform: scaleY(.1); } }
  @keyframes glow { from { opacity: .35; transform: scale(.92); } to { opacity: 1; transform: scale(1.08); } }
  @keyframes eager { to { transform: translateY(-5px); } }
  @keyframes hop { to { transform: translateY(-5px) rotate(4deg); } }
  @keyframes fume { from { transform: translateX(-.6px); } to { transform: translateX(.6px); } }
  @keyframes shiver { from { transform: translateX(-1.2px); } to { transform: translateX(1.2px); } }
  @keyframes flicker { to { transform: scaleY(1.12) scaleX(.96); } }
  @keyframes smoke { from { transform: translateY(6px) scale(.7); opacity: 1; } to { transform: translateY(-14px) scale(1.3); opacity: 0; } }
  @keyframes twinkle { from { transform: scale(.5); opacity: .4; } to { transform: scale(1.15); opacity: 1; } }
  @keyframes zz { 0% { opacity: 0; transform: translateY(4px); } 30%, 70% { opacity: 1; } 100% { opacity: 0; transform: translateY(-6px); } }
  @keyframes wave { from { transform: rotate(-18deg); } to { transform: rotate(16deg); } }
  @keyframes swing { from { transform: rotate(-16deg); } to { transform: rotate(16deg); } }
  @keyframes crown { from { opacity: 0; } }

  @keyframes r-hop {
    25% { transform: translateY(calc(-28% * var(--amp))) scale(1.08, .94); }
    45% { transform: translateY(calc(-34% * var(--amp))) scale(.95, 1.08); }
    70% { transform: translateY(0) scale(1.12, .88); }
    85% { transform: translateY(-4%) scale(.98, 1.03); }
  }
  @keyframes r-tick { 35% { transform: translateY(-14%) scale(.96, 1.05); } 70% { transform: translateY(0) scale(1.05, .95); } }
  @keyframes r-drink {
    20%, 60% { transform: rotate(-32deg) translateX(-6%); }
    70% { transform: rotate(0) translateY(-12%); } 78% { transform: translateY(0); }
    86% { transform: translateY(-8%); } 94% { transform: translateY(0); }
  }
  @keyframes r-float { 40%, 70% { transform: translateY(calc(-22% * var(--amp))); filter: drop-shadow(0 0 16px #fff6b0); } }
  @keyframes r-spin { 0% { transform: perspective(400px) rotateY(0); } 70% { transform: perspective(400px) rotateY(calc(720deg * var(--amp))) translateY(-20%); } 100% { transform: perspective(400px) rotateY(calc(720deg * var(--amp))); } }
  @keyframes r-flip { 0% { transform: perspective(400px) rotateX(0); } 50% { transform: perspective(400px) translateY(-30%) rotateX(180deg); } 100% { transform: perspective(400px) rotateX(360deg); } }
  @keyframes r-shake {
    10%, 30%, 50% { transform: translateX(-5%) rotate(-5deg); } 20%, 40% { transform: translateX(5%) rotate(5deg); }
    65% { transform: translateY(calc(-25% * var(--amp))); } 80% { transform: none; }
  }
  @keyframes r-ring { 15% { transform: rotate(22deg); } 35% { transform: rotate(-20deg); } 55% { transform: rotate(15deg); } 75% { transform: rotate(-9deg); } }
  @keyframes halo { to { stroke-width: 7; filter: drop-shadow(0 0 6px #fff6b0); } }
  @keyframes cork { 45% { transform: none; } 60% { transform: translate(8px, -60px) rotate(200deg); opacity: 1; } 100% { transform: translate(14px, -40px) rotate(400deg); opacity: 0; } }
  @keyframes bubble { from { transform: translate(-50%, 30%) scale(.3); opacity: 0; } 15% { transform: translate(-50%, 0) scale(1); opacity: 1; } 80% { opacity: 1; } to { opacity: 0; transform: translate(-50%, -20%); } }
  @keyframes fly {
    from { transform: rotate(var(--a)) translateX(0) scale(.4); opacity: 1; }
    70% { opacity: 1; }
    to { transform: rotate(var(--a)) translateX(calc(var(--w) * var(--dist))) scale(1); opacity: 0; }
  }
  @keyframes ray { from { transform: rotate(var(--a)) translateY(0) scaleY(.3); opacity: 0; } 30% { opacity: 1; } to { transform: rotate(var(--a)) translateY(calc(var(--w) * -.6)) scaleY(1); opacity: 0; } }
  @keyframes fade { 10%, 80% { opacity: 1; } from, to { opacity: 0; } }
  @keyframes wave-ring { from { transform: scale(.2); opacity: 1; } to { transform: scale(1.6); opacity: 0; } }

  @media (prefers-reduced-motion: reduce) {
    .pj :global(*), .pj { animation: none !important; }
    .bubble { animation: fade 1.6s both !important; }
  }
</style>
