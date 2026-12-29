<script lang="ts">
  // Decorado moderno y fotorrealista de bar de deportes y juegos de mesa (100 % offline, 1 imagen
  // empaquetada por Vite + iluminación atmosférica en GPU + rótulo de neón «Asunto...»):
  // futbolín moderno y cuadro dorado del presentador a la izquierda, camareras con bandeja,
  // ruleta con lámparas de latón al fondo y máquinas tragaperras con barra iluminada a la derecha.
  import barFondo from '../assets/bar-fondo.jpg';

  let { tension = false, oculto = false }: { tension?: boolean; oculto?: boolean } = $props();
</script>

<div class="bar-bg" class:tension class:oculto aria-hidden="true">
  <img class="foto" src={barFondo} alt="" decoding="async" />
  <!-- Viñeta central para contraste máximo de la mesa de billar, el rótulo y el presentador -->
  <div class="vineta"></div>
  <!-- Haz suave de las lámparas cenitales (cambia a pulso cálido/carmesí en tensión «a una») -->
  <div class="luz"></div>
  <!-- Rótulo de neón «Asunto...» en la pared del fondo -->
  <div class="neon-asunto">Asunto…</div>
</div>

<style>
  .bar-bg {
    position: absolute; inset: 0; pointer-events: none; z-index: 0; overflow: hidden;
    background: #07090d;
    transition: opacity .45s var(--ease-out);
  }
  .bar-bg.oculto { opacity: 0; }
  .foto {
    position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center 44%;
    filter: brightness(.74) contrast(1.06) saturate(1.08);
    transform: scale(1.02);
  }
  .vineta {
    position: absolute; inset: 0;
    background:
      radial-gradient(ellipse 54% 50% at 50% 48%, rgba(6, 10, 14, .54) 0%, rgba(6, 8, 12, .18) 64%, rgba(4, 5, 9, .58) 100%),
      linear-gradient(180deg, rgba(6, 7, 11, .52) 0%, transparent 24%, transparent 72%, rgba(7, 6, 10, .74) 100%);
  }
  .luz {
    position: absolute; inset: 0;
    background:
      radial-gradient(ellipse 46% 38% at 50% 34%, rgba(240, 193, 75, .16), transparent 72%),
      radial-gradient(ellipse 64% 48% at 50% 52%, rgba(20, 140, 82, .14), transparent 70%);
    animation: respira-luz 5s ease-in-out infinite alternate;
  }
  .bar-bg.tension .luz {
    background:
      radial-gradient(ellipse 56% 46% at 50% 44%, rgba(232, 56, 109, .24), transparent 68%),
      radial-gradient(ellipse 40% 36% at 50% 44%, rgba(240, 193, 75, .2), transparent 65%);
    animation-duration: 1.6s;
  }
  @keyframes respira-luz { from { opacity: .65; } to { opacity: 1; } }

  .neon-asunto {
    position: absolute;
    left: 22.5%;
    top: 10.5%;
    font-family: var(--font-display);
    font-size: clamp(1.15rem, 2.2vw, 2.2rem);
    letter-spacing: .12em;
    color: #fff2f6;
    padding: .22em .72em;
    border-radius: 12px;
    border: 2px solid rgba(255, 115, 165, .82);
    background: rgba(14, 6, 14, .42);
    text-shadow:
      0 0 6px #fff,
      0 0 14px #ff5c93,
      0 0 28px #e8386d,
      0 0 46px rgba(240, 193, 75, .55);
    box-shadow:
      0 0 16px rgba(232, 56, 109, .48),
      0 0 36px rgba(232, 56, 109, .26),
      inset 0 0 12px rgba(255, 115, 165, .3);
    transform: rotate(-2.5deg);
    animation: neon-hum 6.5s ease-in-out infinite;
  }
  @keyframes neon-hum {
    0%, 92%, 96%, 100% { opacity: .94; }
    94% { opacity: .72; }
  }

  :global(.paused) .luz,
  :global(.paused) .neon-asunto { animation-play-state: paused; }
  @media (prefers-reduced-motion: reduce) { .luz, .neon-asunto { animation: none; } }
</style>
