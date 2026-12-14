<script lang="ts">
  // Estrellas parpadeantes de fondo (decorativo).
  const stars = Array.from({ length: 70 }, () => ({
    x: Math.random() * 100, y: Math.random() * 100,
    d: 2 + Math.random() * 4, delay: Math.random() * 5, s: Math.random() < 0.15 ? 4 : 2,
  }));
</script>

<div class="sky" aria-hidden="true">
  {#each stars as s, i (i)}
    <i style="left:{s.x}%;top:{s.y}%;--d:{s.d}s;--delay:{s.delay}s;width:{s.s}px;height:{s.s}px"></i>
  {/each}
</div>
