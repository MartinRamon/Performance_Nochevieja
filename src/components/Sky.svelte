<script lang="ts">
  // Estrellas y destellos dorados de gala (decorativo, determinista para evitar saltos).
  const stars = Array.from({ length: 64 }, (_, i) => {
    const h = (n: number) => ((Math.sin(i * 127.1 + n * 311.7) * 43758.5453) % 1 + 1) % 1;
    const gold = i % 4 === 0;
    return {
      x: h(1) * 100,
      y: h(2) * 100,
      d: 2.4 + h(3) * 4.2,
      delay: h(4) * 5,
      s: gold ? (h(5) < 0.35 ? 4 : 3) : (h(5) < 0.15 ? 3 : 2),
      c: gold ? '#ffe599' : '#ffffff',
    };
  });
</script>

<div class="sky" aria-hidden="true">
  {#each stars as s, i (i)}
    <i style="left:{s.x}%;top:{s.y}%;--d:{s.d}s;--delay:{s.delay}s;width:{s.s}px;height:{s.s}px;--c:{s.c}"></i>
  {/each}
</div>
