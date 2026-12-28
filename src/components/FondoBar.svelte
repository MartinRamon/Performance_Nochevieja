<script lang="ts">
  // Decorado de bar de deportes y juegos de mesa (100 % SVG/CSS offline, sin impacto en FPS):
  // lámparas de billar arriba, ruleta girando suave al fondo, futbolín a la izquierda y máquinas
  // tragaperras a la derecha, dejando limpio el centro para la mesa de billar y los revelados.
  let { tension = false, oculto = false }: { tension?: boolean; oculto?: boolean } = $props();
</script>

<div class="bar-bg" class:tension class:oculto aria-hidden="true">
  <!-- Ambiente de pub: paneles de madera cálida y luz de lámpara de billar -->
  <div class="pared"></div>

  <!-- Lámparas colgantes de billar iluminando el centro -->
  <svg class="lamparas" viewBox="0 0 1200 220" preserveAspectRatio="xMidYMin slice">
    <defs>
      <linearGradient id="bar-cono" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ffe7a0" stop-opacity=".22" />
        <stop offset="100%" stop-color="#ffe7a0" stop-opacity="0" />
      </linearGradient>
    </defs>
    {#each [440, 600, 760] as lx (lx)}
      <line x1={lx} y1="0" x2={lx} y2="48" stroke="#c99a2e" stroke-width="3" />
      <polygon points="{lx - 44},68 {lx + 44},68 {lx + 118},220 {lx - 118},220" fill="url(#bar-cono)" />
      <path d="M{lx - 48} 70 Q{lx} 34 {lx + 48} 70 Z" fill="#0d6e43" stroke="#f7c948" stroke-width="2.5" />
      <ellipse cx={lx} cy="70" rx="46" ry="7" fill="#fff1b8" opacity=".8" />
    {/each}
  </svg>

  <!-- Ruleta giratoria al fondo superior-izquierdo -->
  <div class="ruleta-wrap">
    <svg class="ruleta" viewBox="0 0 220 220">
      <circle cx="110" cy="110" r="102" fill="#421c0c" stroke="#d9a520" stroke-width="6" />
      <circle cx="110" cy="110" r="88" fill="#18121e" stroke="#f7c948" stroke-width="2" />
      {#each Array(18) as _, i (i)}
        {@const a0 = (i / 18) * Math.PI * 2}
        {@const a1 = ((i + 1) / 18) * Math.PI * 2}
        {@const col = i === 0 ? '#16854d' : i % 2 ? '#b81d2a' : '#1b1624'}
        <path
          d="M110 110 L{110 + 86 * Math.cos(a0)} {110 + 86 * Math.sin(a0)} A86 86 0 0 1 {110 + 86 * Math.cos(a1)} {110 + 86 * Math.sin(a1)} Z"
          fill={col}
          stroke="#d9a520"
          stroke-width="1"
        />
      {/each}
      <circle cx="110" cy="110" r="46" fill="#2b1208" stroke="#f7c948" stroke-width="2.5" />
      <circle cx="110" cy="110" r="14" fill="#f7c948" />
      <path d="M110 74 V146 M74 110 H146" stroke="#f7c948" stroke-width="4" stroke-linecap="round" />
    </svg>
  </div>

  <!-- Futbolín (izquierda) -->
  <svg class="futbolin" viewBox="0 0 320 240">
    <!-- Patas -->
    <rect x="46" y="152" width="14" height="72" rx="3" fill="#2b140a" />
    <rect x="256" y="152" width="14" height="72" rx="3" fill="#2b140a" />
    <!-- Caja de madera -->
    <path d="M36 96 L284 96 L272 162 L48 162 Z" fill="#59260f" stroke="#c99524" stroke-width="3" stroke-linejoin="round" />
    <!-- Campo verde -->
    <path d="M54 104 L266 104 L256 150 L64 150 Z" fill="#137544" stroke="#e9f5ee" stroke-width="1.5" />
    <line x1="160" y1="104" x2="160" y2="150" stroke="rgba(255,255,255,.55)" stroke-width="1.5" />
    <circle cx="160" cy="127" r="11" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.5" />
    <!-- Barras metálicas + muñequitos rojos y azules -->
    {#each [96, 136, 184, 224] as bx, i (bx)}
      <line x1={bx} y1="74" x2={bx} y2="178" stroke="#cfd8e3" stroke-width="3.2" stroke-linecap="round" />
      <rect x={bx - 4} y="168" width="8" height="16" rx="3" fill="#191320" />
      {#each [112, 136] as my (my)}
        <circle cx={bx} cy={my - 5} r="4.5" fill="#f5cca8" />
        <rect x={bx - 4} y={my} width="8" height="10" rx="2" fill={i % 2 ? '#e0313b' : '#257be6'} />
      {/each}
    {/each}
    <!-- Marcador de bolas -->
    <line x1="68" y1="88" x2="128" y2="88" stroke="#f7c948" stroke-width="2" />
    {#each [78, 90, 102] as sx (sx)}<circle cx={sx} cy="88" r="3.5" fill="#e0313b" />{/each}
    <line x1="192" y1="88" x2="252" y2="88" stroke="#f7c948" stroke-width="2" />
    {#each [202, 214] as sx (sx)}<circle cx={sx} cy="88" r="3.5" fill="#257be6" />{/each}
  </svg>

  <!-- Máquinas tragaperras retro (derecha) -->
  <svg class="slots" viewBox="0 0 260 320">
    <!-- Máquina principal -->
    <rect x="44" y="42" width="156" height="238" rx="18" fill="#2a1138" stroke="#f7c948" stroke-width="4" />
    <!-- Corona superior luminosa -->
    <path d="M58 42 Q122 8 186 42 Z" fill="#b8164c" stroke="#f7c948" stroke-width="3" />
    <text x="122" y="34" text-anchor="middle" font-family="Bungee, sans-serif" font-size="15" fill="#ffe694">JACKPOT</text>
    <!-- Luces LED parpadeantes -->
    {#each [64, 92, 122, 152, 180] as lx, i (lx)}
      <circle class="bulb" style="--d:{i * 0.22}s" cx={lx} cy="56" r="4.2" fill={i % 2 ? '#3be8ff' : '#ffe066'} />
    {/each}
    <!-- Ventana de 3 rodillos -->
    <rect x="62" y="76" width="120" height="72" rx="10" fill="#12071c" stroke="#d9a520" stroke-width="3" />
    {#each [68, 108, 148] as rx, i (rx)}
      <rect x={rx} y="82" width="34" height="60" rx="6" fill="#fff9eb" />
      <text x={rx + 17} y="122" text-anchor="middle" font-family="Bungee, sans-serif" font-size="28" fill={i === 1 ? '#e0313b' : '#b8164c'}>7</text>
    {/each}
    <!-- Botones de juego -->
    <rect x="64" y="168" width="26" height="14" rx="4" fill="#3ddc84" />
    <rect x="98" y="168" width="26" height="14" rx="4" fill="#f7c948" />
    <rect x="132" y="168" width="50" height="14" rx="4" fill="#ff4fa3" />
    <!-- Bandeja de monedas -->
    <rect x="68" y="210" width="108" height="44" rx="8" fill="#12081a" stroke="#b8860b" stroke-width="2.5" />
    <ellipse cx="122" cy="242" rx="34" ry="7" fill="#f7c948" opacity=".45" />
    <!-- Palanca lateral -->
    <path d="M200 132 H220 V74" fill="none" stroke="#cfd8e3" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" />
    <circle cx="220" cy="68" r="12" fill="#e0313b" stroke="#ffd2d6" stroke-width="2" />
  </svg>

  <!-- Letrero de neón sutil en la pared del fondo -->
  <div class="neon-bar">BINGO · PUB</div>
</div>

<style>
  .bar-bg {
    position: absolute; inset: 0; pointer-events: none; z-index: 0; overflow: hidden;
    transition: opacity .45s var(--ease-out);
  }
  .bar-bg.oculto { opacity: 0; }
  .pared {
    position: absolute; inset: 0;
    background:
      radial-gradient(ellipse 68% 58% at 50% 44%, rgba(20, 120, 72, .24), transparent 72%),
      radial-gradient(ellipse 42% 38% at 12% 76%, rgba(247, 201, 72, .12), transparent 70%),
      radial-gradient(ellipse 40% 40% at 90% 62%, rgba(255, 79, 163, .14), transparent 70%),
      repeating-linear-gradient(90deg, rgba(120, 62, 24, .06) 0 44px, rgba(0, 0, 0, .14) 44px 46px),
      linear-gradient(180deg, #0b0d14 0%, #15121d 48%, #201218 100%);
  }
  .bar-bg.tension .pared {
    background:
      radial-gradient(ellipse 72% 60% at 50% 46%, rgba(255, 79, 163, .22), transparent 70%),
      radial-gradient(ellipse 52% 46% at 50% 44%, rgba(247, 201, 72, .18), transparent 68%),
      repeating-linear-gradient(90deg, rgba(120, 62, 24, .06) 0 44px, rgba(0, 0, 0, .14) 44px 46px),
      linear-gradient(180deg, #100918 0%, #1d1022 50%, #261218 100%);
  }

  .lamparas {
    position: absolute; top: 0; left: 0; width: 100%; height: 28vh; opacity: .9;
  }

  .ruleta-wrap {
    position: absolute; left: 4%; top: 9%; width: clamp(120px, 14vw, 220px); opacity: .28;
  }
  .ruleta {
    width: 100%; height: auto; display: block;
    animation: gira-ruleta 36s linear infinite;
  }
  @keyframes gira-ruleta { to { transform: rotate(360deg); } }

  .futbolin {
    position: absolute; left: 1.5%; bottom: calc(var(--fila-h, 120px) + 6px);
    width: clamp(170px, 21vw, 310px); opacity: .34;
    filter: drop-shadow(0 12px 24px rgba(0, 0, 0, .55));
  }

  .slots {
    position: absolute; right: 1.5%; bottom: calc(var(--fila-h, 120px) + 4px);
    width: clamp(145px, 16vw, 240px); opacity: .36;
    filter: drop-shadow(0 12px 24px rgba(0, 0, 0, .55));
  }
  .bulb { animation: led 1.4s ease-in-out var(--d) infinite alternate; }
  .bar-bg.tension .bulb { animation-duration: .45s; }
  @keyframes led { from { opacity: .28; } to { opacity: 1; } }

  .neon-bar {
    position: absolute; right: 4.5%; top: 12%;
    font-family: var(--font-display); font-size: clamp(.9rem, 1.3vw, 1.35rem); letter-spacing: .16em;
    color: #ffe699; opacity: .34; padding: .28em .75em; border-radius: 10px;
    border: 2px solid rgba(255, 79, 163, .65);
    text-shadow: 0 0 12px rgba(247, 201, 72, .85), 0 0 24px rgba(255, 79, 163, .6);
    box-shadow: 0 0 18px rgba(255, 79, 163, .35), inset 0 0 12px rgba(255, 79, 163, .22);
    transform: rotate(3deg);
  }

  :global(.paused) .ruleta,
  :global(.paused) .bulb { animation-play-state: paused; }

  @media (prefers-reduced-motion: reduce) {
    .ruleta, .bulb { animation: none; }
  }
</style>
