<script lang="ts">
  // Motas cálidas de luz de bar (ámbar dorado y esmeralda sutil, decorativo y determinista).
  const motes = Array.from({ length: 48 }, (_, i) => {
    const h = (n: number) => ((Math.sin(i * 127.1 + n * 311.7) * 43758.5453) % 1 + 1) % 1;
    const kind = i % 5;
    return {
      x: h(1) * 100,
      y: h(2) * 100,
      d: 3.2 + h(3) * 4.8,
      delay: h(4) * 5,
      s: kind === 0 ? 4 : kind === 1 ? 3 : 2,
      c: kind === 0 ? '#ffe399' : kind === 1 ? '#5ef2a8' : '#f5d9a6',
    };
  });
</script>

<div class="sky" aria-hidden="true">
  {#each motes as s, i (i)}
    <i style="left:{s.x}%;top:{s.y}%;--d:{s.d}s;--delay:{s.delay}s;width:{s.s}px;height:{s.s}px;--c:{s.c}"></i>
  {/each}
</div>
