<script lang="ts">
  import { DURACION } from '../../lib/extraccion';
  import { keys, del } from 'idb-keyval';
  import { TOTAL_BALLS } from '../../lib/cards';
  import { clearGame } from '../../lib/game';
  import { formatSeconds } from '../../lib/media';
  import { href } from '../../lib/router.svelte';
  import { showToast } from '../../lib/toast.svelte';
  import type { BingoEvent, Item } from '../../lib/types';
  import ConfirmModal from '../../components/ConfirmModal.svelte';

  let { event, items }: { event: BingoEvent; items: Item[] } = $props();
  let msg = $state('');
  let confirmReset = $state(false);

  const balls = $derived(items.filter((i) => i.status === 'approved' && i.ball_number != null));
  const ANIM = 2; // s de animación de extracción
  const perBall = (i: Item) => {
    const s = event.settings;
    const show = i.kind === 'image' ? s.imageSeconds : i.kind === 'text' ? s.textSeconds
      : i.clip_start != null && i.clip_end != null ? i.clip_end - i.clip_start : Math.min(i.duration_s ?? s.maxClipSeconds, s.maxClipSeconds);
    return show + s.revealSeconds + s.countdownSeconds + ANIM + DURACION.asomar / 1000;
  };
  const canciones = $derived(balls.filter((i) => i.deezer_id != null).length);
  const numberOnly = $derived(event.settings.countdownSeconds + ANIM + event.settings.numberSeconds);
  const total = $derived(balls.reduce((a, i) => a + perBall(i), 0) + (TOTAL_BALLS - balls.length) * numberOnly);

  async function clearCache() {
    const ks = (await keys()).filter((k) => String(k).startsWith('cache:'));
    for (const k of ks) await del(k);
    msg = `Caché de medios borrada (${ks.length} ficheros).`;
    showToast(msg, { tone: 'ok' });
  }
  function doReset() {
    confirmReset = false;
    clearGame(event.slug);
    msg = 'Partida reiniciada.';
    showToast(msg, { tone: 'ok' });
  }
</script>

{#if !event.frozen}
  <p class="warn">Primero genera los cartones (pestaña Cartones).</p>
{:else}
  <div class="grid2">
    <section class="card-panel">
      <h3>Pantalla del bombo</h3>
      <p>{TOTAL_BALLS} bolas, {balls.length} con contenido · duración si salen todas: <strong>{formatSeconds(total)}</strong> (min:s), sin contar pausas.</p>
      <p class="hint">Según la simulación (series de 6 cartones, 20 jugadores), la primera línea llega hacia la bola 38 y el bingo hacia la 73 (≈ 80 % de la duración anterior).</p>
      <ol class="hint">
        <li>Abre la pantalla en el equipo conectado a la TV, preferiblemente con Chrome o Edge.</li>
        <li>Espera a que termine la precarga (los medios quedan guardados para funcionar sin red).</li>
        {#if canciones}<li>{canciones === 1 ? 'La canción de Deezer no se puede precargar: necesita' : `Las ${canciones} canciones de Deezer no se pueden precargar: necesitan`} internet durante la partida.</li>{/if}
        <li>Pulsa «Comenzar»: el navegador exige un clic para reproducir con sonido.</li>
      </ol>
      <p class="hint">El presentador sale por defecto. Su cabeza (dibujada o foto), traje y voz se guardan en el navegador: configúralo en el mismo equipo de la TV.</p>
      <div class="acciones">
        <a class="btn" href={href(['bombo', event.slug])} target="_blank">Abrir pantalla del bombo ↗</a>
        <a class="btn secondary" href={href(['presentador'])} target="_blank">Configurar presentador ↗</a>
        <a class="btn secondary" href={href(['extracciones'])} target="_blank">Ensayar extracciones ↗</a>
        <a class="btn secondary" href={href(['premios'])} target="_blank">Ensayar premios y reacciones ↗</a>
        <a class="btn secondary" href={href(['bombo', event.slug], { presentador: 0 })} target="_blank">Bombo sin presentador ↗</a>
      </div>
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
        <button class="danger small" onclick={() => (confirmReset = true)}>Reiniciar partida</button>
        <button class="secondary small" onclick={clearCache}>Borrar caché de medios</button>
      </div>
      {#if msg}<p class="ok">{msg}</p>{/if}
    </section>
  </div>
{/if}

<ConfirmModal
  open={confirmReset}
  title="Reiniciar partida"
  message="Se perderá el orden de bolas actual en este navegador y la partida volverá a empezar desde cero."
  confirmLabel="Reiniciar"
  danger
  onConfirm={doReset}
  onCancel={() => (confirmReset = false)}
/>

<style>
  .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 1rem; align-items: start; }
  .acciones { display: flex; flex-wrap: wrap; gap: .5rem; }
  kbd { background: var(--surface-strong); border-radius: 6px; padding: .05em .45em; border: 1px solid var(--border); }
  .keys { list-style: none; padding: 0; display: grid; gap: .3rem; }
</style>
