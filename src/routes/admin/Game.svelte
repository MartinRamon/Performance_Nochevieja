<script lang="ts">
  import { keys, del } from 'idb-keyval';
  import { clearGame } from '../../lib/game';
  import { formatSeconds } from '../../lib/media';
  import { href } from '../../lib/router.svelte';
  import type { BingoEvent, Item } from '../../lib/types';

  let { event, items }: { event: BingoEvent; items: Item[] } = $props();
  let msg = $state('');

  const cats = $derived(new Set((event.card_categories ?? []).map((c) => c.id)));
  const balls = $derived(items.filter((i) => i.status === 'approved' && cats.has(i.category_id)));
  const perBall = (i: Item) => {
    const s = event.settings;
    const show = i.kind === 'image' ? s.imageSeconds : i.kind === 'text' ? s.textSeconds
      : i.clip_start != null && i.clip_end != null ? i.clip_end - i.clip_start : Math.min(i.duration_s ?? s.maxClipSeconds, s.maxClipSeconds);
    return show + s.revealSeconds + s.countdownSeconds + 2; // +2 s de animación de extracción
  };
  const total = $derived(balls.reduce((a, i) => a + perBall(i), 0));

  async function clearCache() {
    const ks = (await keys()).filter((k) => String(k).startsWith('cache:'));
    for (const k of ks) await del(k);
    msg = `Caché de medios borrada (${ks.length} ficheros).`;
  }
</script>

{#if !event.frozen}
  <p class="warn">Primero genera los cartones (pestaña Cartones).</p>
{:else}
  <div class="grid2">
    <section class="card-panel">
      <h3>Pantalla del bombo</h3>
      <p>{balls.length} bolas · duración si salen todas: <strong>{formatSeconds(total)}</strong> (min:s), sin contar pausas.</p>
      <p class="hint">Según la simulación, el bingo suele cantarse cuando han salido entre el 50 % y el 90 % de las bolas (depende de cuántos elementos tenga cada categoría).</p>
      <ol class="hint">
        <li>Abre la pantalla en el equipo conectado a la TV, preferiblemente con Chrome o Edge.</li>
        <li>Espera a que termine la precarga (los medios quedan guardados para funcionar sin red).</li>
        <li>Pulsa «Comenzar»: el navegador exige un clic para reproducir con sonido.</li>
      </ol>
      <a class="btn" href={href(['bombo', event.slug])} target="_blank">Abrir pantalla del bombo ↗</a>
      <h4>Atajos de teclado</h4>
      <ul class="hint keys">
        <li><kbd>Espacio</kbd> pausar / continuar</li>
        <li><kbd>→</kbd> siguiente paso (saltar)</li>
        <li><kbd>R</kbd> repetir la bola actual</li>
        <li><kbd>V</kbd> verificar un cartón</li>
        <li><kbd>F</kbd> pantalla completa</li>
      </ul>
    </section>
    <section class="card-panel">
      <h3>Mantenimiento (este navegador)</h3>
      <p class="hint">El estado de la partida se guarda en el navegador de la pantalla anfitrión.</p>
      <div class="row">
        <button class="danger small" onclick={() => { if (confirm('¿Reiniciar la partida en este navegador? Se perderá el orden de bolas actual.')) { clearGame(event.slug); msg = 'Partida reiniciada.'; } }}>Reiniciar partida</button>
        <button class="secondary small" onclick={clearCache}>Borrar caché de medios</button>
      </div>
      {#if msg}<p class="ok">{msg}</p>{/if}
    </section>
  </div>
{/if}

<style>
  .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 1rem; align-items: start; }
  kbd { background: var(--surface-strong); border-radius: 6px; padding: .05em .45em; border: 1px solid var(--border); }
  .keys { list-style: none; padding: 0; display: grid; gap: .3rem; }
</style>
