<script lang="ts">
  // Bombo animado (decorativo). `spinning` acelera el giro.
  let { spinning = false, size = 260 }: { spinning?: boolean; size?: number } = $props();
  const balls = Array.from({ length: 14 }, (_, i) => ({
    a: (i / 14) * 360, r: 10 + (i % 3) * 9, d: 0.6 + (i % 5) * 0.15, hue: i % 3,
  }));
</script>

<div class="drum" class:spinning style="--size:{size}px">
  <div class="cage">
    {#each balls as b, i (i)}
      <span class="b h{b.hue}" style="--a:{b.a}deg;--r:{b.r};--d:{b.d}s"></span>
    {/each}
  </div>
  <div class="stand"></div>
</div>

<style>
  .drum { position: relative; width: var(--size); height: calc(var(--size) * 1.15); }
  .cage {
    position: absolute; inset: 0 0 15% 0; border-radius: 50%;
    border: 6px solid var(--gold); box-shadow: var(--shadow-glow), inset 0 0 40px rgba(247,201,72,.25);
    background:
      repeating-conic-gradient(from 0deg, rgba(247,201,72,.35) 0 2deg, transparent 2deg 30deg),
      radial-gradient(circle, rgba(255,255,255,.08), rgba(0,0,0,.2));
    animation: spin 6s linear infinite;
  }
  .spinning .cage { animation-duration: .9s; }
  .b {
    position: absolute; left: 50%; top: 50%; width: 13%; height: 13%; margin: -6.5%; border-radius: 50%;
    transform: rotate(var(--a)) translate(calc(var(--size) * var(--r) / 100));
    animation: bounce var(--d) ease-in-out infinite alternate;
    background: radial-gradient(circle at 35% 30%, #fff, var(--gold) 55%, var(--gold-3));
  }
  .b.h1 { background: radial-gradient(circle at 35% 30%, #fff, var(--pink) 55%, #8d0d4f); }
  .b.h2 { background: radial-gradient(circle at 35% 30%, #fff, var(--cyan) 55%, #0b6b7a); }
  .stand {
    position: absolute; left: 30%; right: 30%; bottom: 0; height: 18%;
    background: linear-gradient(180deg, var(--gold), var(--gold-3)); clip-path: polygon(20% 0, 80% 0, 100% 100%, 0 100%);
    border-radius: 6px;
  }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes bounce { to { transform: rotate(calc(var(--a) + 50deg)) translate(calc(var(--size) * (var(--r) + 8) / 100)); } }
</style>
