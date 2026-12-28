<script lang="ts">
  // Reacciones de los móviles: emojis que suben por el lateral del escenario, detrás del texto.
  // Entran de una en una, con un tope por segundo; si llegan más, las que no caben se descartan.
  import { onDestroy } from 'svelte';
  import { REACCIONES } from '../lib/live';

  const CADA_MS = 80; // ≈ 12 por segundo
  const MAX_COLA = 24;
  const MAX_VIVAS = 40;

  interface Emoji { id: number; e: string; x: number; dx: number; giro: number; ms: number; tam: number }
  let vivas = $state<Emoji[]>([]);
  let cola: string[] = [];
  let seq = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  const bajas = new Set<ReturnType<typeof setTimeout>>();

  /** `r`: cuántas de cada tipo, en el orden de REACCIONES. */
  export function lanzar(r: readonly number[]) {
    r.forEach((n, i) => { for (let k = 0; k < n && cola.length < MAX_COLA; k++) cola.push(REACCIONES[i]); });
    if (!timer && cola.length) { soltar(); timer = setInterval(soltar, CADA_MS); }
  }
  function soltar() {
    if (!cola.length) { if (timer) clearInterval(timer); timer = null; return; }
    if (vivas.length >= MAX_VIVAS) return;
    // Al azar, para que se mezclen las de varios móviles
    const [e] = cola.splice(Math.floor(Math.random() * cola.length), 1);
    const id = ++seq;
    const ms = 3000 + Math.random() * 1400;
    vivas.push({ id, e, x: Math.random(), dx: (Math.random() - 0.5) * 36, giro: (Math.random() - 0.5) * 40, ms, tam: 0.85 + Math.random() * 0.45 });
    const t = setTimeout(() => { bajas.delete(t); vivas = vivas.filter((v) => v.id !== id); }, ms);
    bajas.add(t);
  }
  onDestroy(() => { if (timer) clearInterval(timer); bajas.forEach(clearTimeout); });
</script>

<div class="reacciones" aria-hidden="true">
  {#each vivas as v (v.id)}
    <span style="left:{10 + v.x * 44}%; --dx:{v.dx}px; --giro:{v.giro}deg; --tam:{v.tam}; animation-duration:{v.ms}ms">{v.e}</span>
  {/each}
</div>

<style>
  .reacciones {
    position: absolute; right: .5rem; top: 4.5rem; bottom: var(--reac-bottom, 0px); width: clamp(110px, 13%, 220px); z-index: 0;
    container-type: size; overflow: hidden; pointer-events: none;
  }
  span {
    position: absolute; bottom: 0; font-size: clamp(34px, 3.4vw, 64px); line-height: 1.2;
    animation: sube linear both; will-change: transform, opacity;
  }
  @keyframes sube {
    0% { transform: translate(0, 20%) scale(.2); opacity: 0; }
    8% { transform: translate(0, -20%) scale(calc(var(--tam) * 1.25)); opacity: 1; }
    16% { transform: translate(calc(var(--dx) * .3), -12cqh) scale(var(--tam)); }
    50% { transform: translate(var(--dx), -42cqh) scale(var(--tam)) rotate(var(--giro)); }
    75% { opacity: 1; }
    100% { transform: translate(0, -86cqh) scale(var(--tam)) rotate(calc(var(--giro) * -1)); opacity: 0; }
  }
  @media (prefers-reduced-motion: reduce) {
    span { animation-name: aparece; bottom: 20%; }
    @keyframes aparece { 15%, 70% { opacity: 1; } 0%, 100% { opacity: 0; } }
  }
</style>
