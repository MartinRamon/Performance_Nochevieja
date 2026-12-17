<script lang="ts" module>
  let seq = 0;
</script>

<script lang="ts">
  // Tótem en un medallón de feria. El borde y los efectos cuentan el estado:
  // en reposo no se mueve (en la TV habrá decenas); solo se anima cuando significa algo.
  import { totemDef, type TotemMood } from '../lib/totems';

  let {
    id, mood = 'reposo', crown = null, size = 64, poke = 0, title = null,
  }: {
    id: string; mood?: TotemMood; crown?: 'linea' | 'bingo' | null; size?: number;
    /** Cambiar este número dispara la animación de toque. */
    poke?: number; title?: string | null;
  } = $props();

  const uid = `t${++seq}`;
  const def = $derived(totemDef(id));
  const ink = '#241040';
</script>

<span class="totem m-{mood}" style="--size:{size}px" role="img" aria-label={title ?? def?.name ?? 'Tótem'}>
  {#key poke}
    <span class="body" class:poked={poke > 0}>
    <svg viewBox="0 -14 100 114" aria-hidden="true">
      <defs>
        <radialGradient id="{uid}-rim" cx="35%" cy="30%" r="80%">
          <stop offset="0" stop-color="#fff6d5" /><stop offset=".45" stop-color="var(--rim, #f7c948)" /><stop offset="1" stop-color="var(--rim-dark, #a8740b)" />
        </radialGradient>
        <clipPath id="{uid}-in"><circle cx="50" cy="50" r="41" /></clipPath>
      </defs>

      {#if poke > 0}<circle class="ring" cx="50" cy="50" r="46" fill="none" stroke="var(--pink)" stroke-width="4" />{/if}
      <circle class="rim" cx="50" cy="50" r="48" fill="url(#{uid}-rim)" stroke={ink} stroke-width="2.5" />
      <circle cx="50" cy="50" r="41" fill={def?.bg ?? '#eee'} stroke={ink} stroke-width="2" />

      <g clip-path="url(#{uid}-in)">
        {#if mood === 'racha'}
          <g class="flames">
            <path d="M18 96 Q20 70 30 74 Q28 60 40 56 Q38 72 50 66 Q48 54 60 50 Q60 66 70 62 Q68 74 82 72 Q84 86 82 96Z" fill="#ff7a1a" />
            <path d="M26 96 Q30 80 38 82 Q38 72 48 70 Q48 80 56 76 Q58 70 66 72 Q66 82 76 84 L76 96Z" fill="#ffd23f" />
          </g>
        {/if}

        <g class="art">
          {#if id === 'gato'}
            <ellipse cx="50" cy="74" rx="21" ry="15" fill="#fff" stroke={ink} stroke-width="2.5" />
            <path d="M29 36 L32 19 L43 29 Q50 27 57 29 L68 19 L71 36 Q75 56 50 57 Q25 56 29 36Z" fill="#fff" stroke={ink} stroke-width="2.5" stroke-linejoin="round" />
            <path d="M34 24 L36 31 L40 28Z M66 24 L64 31 L60 28Z" fill="#ff9fc4" />
            <path d="M39 41 q3.5 -4 7 0 M54 41 q3.5 -4 7 0" fill="none" stroke={ink} stroke-width="2.5" stroke-linecap="round" />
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
            <path d="M40 32 L43 70" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8" />
            <circle cx="66" cy="26" r="8" fill="#f9e04b" stroke={ink} stroke-width="2" />
            <path d="M66 18 V34 M58 26 H74 M60.5 20.5 L71.5 31.5 M71.5 20.5 L60.5 31.5" stroke="#fff6b0" stroke-width="1.5" />
          {:else if id === 'estampita'}
            <path d="M30 80 V38 A20 20 0 0 1 70 38 V80Z" fill="#fff8e1" stroke={ink} stroke-width="2.5" />
            <circle cx="50" cy="40" r="11" fill="none" stroke="#f7c948" stroke-width="4" />
            <circle cx="50" cy="44" r="6.5" fill="#f5c9a0" stroke={ink} stroke-width="2" />
            <path d="M37 78 Q39 55 50 53 Q61 55 63 78Z" fill="#3d7be0" stroke={ink} stroke-width="2" />
            <path d="M50 58 V74 M44 64 H56" stroke="#fff" stroke-width="2" />
          {:else if id === 'braga'}
            <path d="M22 34 H78 L74 50 Q60 54 56 72 H44 Q40 54 26 50Z" fill="#e0313b" stroke={ink} stroke-width="2.5" stroke-linejoin="round" />
            <path d="M22.5 34 H77.5 L76.5 40 H23.5Z" fill="#b81d2a" stroke={ink} stroke-width="2" />
            <path d="M44 44 L50 48 L44 52Z M56 44 L50 48 L56 52Z" fill="#ffd1dc" stroke={ink} stroke-width="1.5" />
            <circle cx="50" cy="48" r="2.5" fill="#ffd1dc" stroke={ink} stroke-width="1.5" />
          {:else if id === 'decimo'}
            <rect x="20" y="30" width="60" height="40" rx="4" fill="#f6e7b0" stroke={ink} stroke-width="2.5" />
            <path d="M34 32 V68" stroke={ink} stroke-width="1.5" stroke-dasharray="3 3" />
            <text x="57" y="54" text-anchor="middle" font-family="Bungee, sans-serif" font-size="13" fill="#b81d2a">31·12</text>
            <circle cx="27" cy="50" r="4" fill="#e0313b" />
            <path d="M42 62 H72" stroke="#c9a85a" stroke-width="2" />
          {:else if id === 'cava'}
            {#each [[30, 30, 3], [26, 44, 2.2], [72, 28, 2.6], [76, 46, 2]] as [x, y, r], i (i)}<circle class="bubble" cx={x} cy={y} r={r} fill="#fff" opacity=".8" />{/each}
            <path d="M44 20 H56 V34 Q66 42 66 54 V80 Q66 84 62 84 H38 Q34 84 34 80 V54 Q34 42 44 34Z" fill="#2f6b3a" stroke={ink} stroke-width="2.5" stroke-linejoin="round" />
            <path d="M44 20 H56 V36 Q50 39 44 36Z" fill="#f7c948" stroke={ink} stroke-width="2" />
            <rect x="38" y="56" width="24" height="15" rx="2" fill="#f6e7b0" stroke={ink} stroke-width="1.5" />
            <path d="M42 62 H58 M44 66 H56" stroke="#b81d2a" stroke-width="1.6" />
          {:else if id === 'campana'}
            <path d="M44 24 Q50 16 56 24" fill="none" stroke="#e0313b" stroke-width="4" stroke-linecap="round" />
            <path d="M50 24 Q36 26 33 48 L28 70 H72 L67 48 Q64 26 50 24Z" fill="#f7c948" stroke={ink} stroke-width="2.5" stroke-linejoin="round" />
            <path d="M40 36 Q38 46 37 60" stroke="#fff6d5" stroke-width="3" fill="none" stroke-linecap="round" />
            <rect x="26" y="68" width="48" height="6" rx="3" fill="#d9a520" stroke={ink} stroke-width="2" />
            <circle class="clapper" cx="50" cy="79" r="5" fill="#a8740b" stroke={ink} stroke-width="2" />
          {/if}
        </g>

        {#if mood === 'congelado'}
          <circle cx="50" cy="50" r="41" fill="#a6e3ff" opacity=".5" />
          <path d="M14 36 L28 30 L24 44Z M86 64 L72 70 L76 56Z M60 12 L66 24 L54 22Z" fill="#e9f8ff" opacity=".9" />
        {:else if mood === 'telaranas'}
          <g class="web" stroke="#ffffff" stroke-width="1.8" fill="none">
            <path d="M9 50 L34 34 M30 12 L34 34 M18 22 L34 34" />
            <path d="M17 45 Q24 38 22 30 Q28 26 33 20 M24 41 Q29 36 28 31 Q31 28 33 26" />
            <circle cx="40" cy="44" r="2.2" fill="#241040" stroke="none" />
            <path d="M40 44 V34" />
          </g>
        {/if}
      </g>

      {#if mood === 'humo'}
        <g class="smoke" fill="#e4dfec">
          <circle cx="40" cy="8" r="7" /><circle cx="54" cy="2" r="9" /><circle cx="64" cy="10" r="6" />
        </g>
      {/if}
      {#if mood === 'cerca'}
        <g class="sparks" fill="#fff6b0">
          <path d="M8 18 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3Z" /><path d="M88 74 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5Z" />
          <path d="M90 14 l2 4.5 4.5 2 -4.5 2 -2 4.5 -2 -4.5 -4.5 -2 4.5 -2Z" />
        </g>
      {/if}
      {#if crown}
        <path class="crown" d="M30 6 L34 -10 L42 0 L50 -13 L58 0 L66 -10 L70 6Z"
          fill={crown === 'bingo' ? '#ff4fa3' : '#f7c948'} stroke={ink} stroke-width="2.5" stroke-linejoin="round" />
      {/if}
    </svg>
    </span>
  {/key}
</span>

<style>
  .totem { display: inline-block; width: var(--size); height: calc(var(--size) * 1.14); flex: none; line-height: 0; }
  .body { display: block; width: 100%; height: 100%; }
  svg { width: 100%; height: 100%; overflow: visible; }
  .art { transform-origin: 50px 50px; }

  /* Borde del medallón según el estado */
  .m-cerca { --rim: #ffe066; --rim-dark: #e0a400; }
  .m-cerca svg { animation: glow 1.1s ease-in-out infinite alternate; }
  .m-congelado { --rim: #bfe9ff; --rim-dark: #4f9cc7; }
  .m-telaranas { --rim: #b4aebf; --rim-dark: #5e5868; }
  .m-telaranas .art { filter: grayscale(.85) brightness(.9); }
  .m-humo { --rim: #d2b98a; --rim-dark: #7d6540; }
  .m-humo .art { filter: saturate(.6); }
  .m-racha .art { animation: hop .5s ease-in-out infinite alternate; }

  .m-racha .flames { animation: flicker .35s ease-in-out infinite alternate; transform-origin: 50px 96px; }
  .smoke circle { animation: smoke 2.4s ease-out infinite; transform-box: fill-box; transform-origin: center; }
  .smoke circle:nth-child(2) { animation-delay: -.8s; }
  .smoke circle:nth-child(3) { animation-delay: -1.6s; }
  .sparks path { animation: twinkle 1s ease-in-out infinite alternate; transform-box: fill-box; transform-origin: center; }
  .sparks path:nth-child(2) { animation-delay: -.4s; }
  .sparks path:nth-child(3) { animation-delay: -.7s; }
  .m-racha .paw, .m-cerca .paw { animation: wave .35s ease-in-out infinite alternate; transform-origin: 74px 50px; }
  .m-racha .clapper, .m-cerca .clapper { animation: swing .4s ease-in-out infinite alternate; transform-origin: 50px 70px; }
  .crown { animation: crown .6s cubic-bezier(.2, 1.6, .4, 1) both; transform-origin: 50px 6px; }

  .poked { animation: jump .55s cubic-bezier(.2, 1.4, .4, 1); }
  .ring { animation: ring .7s ease-out forwards; transform-origin: 50px 50px; }

  @keyframes glow { from { filter: drop-shadow(0 0 2px #ffe066); } to { filter: drop-shadow(0 0 12px #ffe066); } }
  @keyframes hop { to { transform: translateY(-4px) rotate(3deg); } }
  @keyframes flicker { to { transform: scaleY(1.12) scaleX(.96); } }
  @keyframes smoke { from { transform: translateY(6px) scale(.7); opacity: 1; } to { transform: translateY(-14px) scale(1.3); opacity: 0; } }
  @keyframes twinkle { from { transform: scale(.5); opacity: .4; } to { transform: scale(1.15); opacity: 1; } }
  @keyframes wave { from { transform: rotate(-18deg); } to { transform: rotate(14deg); } }
  @keyframes swing { from { transform: rotate(-14deg); } to { transform: rotate(14deg); } }
  @keyframes crown { from { transform: translateY(-14px) scale(.3); opacity: 0; } }
  @keyframes jump { 30% { transform: translateY(-18%) scale(1.12); } 60% { transform: translateY(0) scale(.95); } }
  @keyframes ring { from { transform: scale(1); opacity: 1; } to { transform: scale(1.5); opacity: 0; } }

  @media (prefers-reduced-motion: reduce) {
    .totem :global(*) { animation: none !important; }
  }
</style>
