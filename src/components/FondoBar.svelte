<script lang="ts">
  // Decorado moderno y fotorrealista de bar de deportes y juegos de mesa (100 % offline, 1 imagen
  // empaquetada por Vite + iluminación atmosférica en GPU sin carga de CPU):
  // futbolín moderno a la izquierda, ruleta con lámparas de latón al fondo y máquinas tragaperras
  // con barra iluminada a la derecha, dejando el centro oscuro y limpio para la mesa de billar.
  import barFondo from '../assets/bar-fondo.jpg';

  let { tension = false, oculto = false }: { tension?: boolean; oculto?: boolean } = $props();
</script>

<div class="bar-bg" class:tension class:oculto aria-hidden="true">
  <img class="foto" src={barFondo} alt="" decoding="async" />
  <!-- Viñeta central para contraste máximo de la mesa de billar, el rótulo y el presentador -->
  <div class="vineta"></div>
  <!-- Haz suave de las lámparas cenitales (cambia a pulso cálido/fucsia en tensión «a una») -->
  <div class="luz"></div>
</div>

<style>
  .bar-bg {
    position: absolute; inset: 0; pointer-events: none; z-index: 0; overflow: hidden;
    background: #08090f;
    transition: opacity .45s var(--ease-out);
  }
  .bar-bg.oculto { opacity: 0; }
  .foto {
    position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center 45%;
    filter: brightness(.7) contrast(1.06) saturate(1.08);
    transform: scale(1.02);
  }
  .vineta {
    position: absolute; inset: 0;
    background:
      radial-gradient(ellipse 56% 52% at 50% 48%, rgba(6, 10, 14, .58) 0%, rgba(6, 8, 14, .22) 64%, rgba(4, 4, 10, .62) 100%),
      linear-gradient(180deg, rgba(6, 6, 12, .52) 0%, transparent 24%, transparent 72%, rgba(8, 5, 14, .75) 100%);
  }
  .luz {
    position: absolute; inset: 0;
    background:
      radial-gradient(ellipse 46% 38% at 50% 34%, rgba(247, 201, 72, .16), transparent 72%),
      radial-gradient(ellipse 64% 48% at 50% 52%, rgba(20, 140, 82, .14), transparent 70%);
    animation: respira-luz 5s ease-in-out infinite alternate;
  }
  .bar-bg.tension .luz {
    background:
      radial-gradient(ellipse 56% 46% at 50% 44%, rgba(255, 79, 163, .24), transparent 68%),
      radial-gradient(ellipse 40% 36% at 50% 44%, rgba(247, 201, 72, .2), transparent 65%);
    animation-duration: 1.6s;
  }
  @keyframes respira-luz { from { opacity: .65; } to { opacity: 1; } }

  :global(.paused) .luz { animation-play-state: paused; }
  @media (prefers-reduced-motion: reduce) { .luz { animation: none; } }
</style>
