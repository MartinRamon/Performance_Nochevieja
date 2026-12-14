<script lang="ts">
  import { untrack } from 'svelte';
  import { backend } from '../../lib/backend';
  import { CELLS, RECOMMENDED_CATEGORIES, generateCards } from '../../lib/cards';
  import { absoluteUrl, href } from '../../lib/router.svelte';
  import type { BingoEvent, CardRow, Category, Item } from '../../lib/types';
  import Qr from '../../components/Qr.svelte';
  import BingoCard from '../../components/BingoCard.svelte';

  let { event, categories, items, reload }: { event: BingoEvent; categories: Category[]; items: Item[]; reload: () => Promise<void> } = $props();

  let numCards = $state(untrack(() => Math.max(event.num_cards, 30)));
  let error = $state('');
  let busy = $state(false);
  let rows = $state<CardRow[]>([]);
  let printFrom = $state(1);
  let printTo = $state(10);
  let previewN = $state(1);

  const approvedCats = $derived(new Set(items.filter((i) => i.status === 'approved').map((i) => i.category_id)));
  const valid = $derived(categories.filter((c) => approvedCats.has(c.id)));
  const excluded = $derived(categories.filter((c) => !approvedCats.has(c.id)));
  const playerUrl = $derived(absoluteUrl(href(['carton', event.slug])));
  const names = $derived(Object.fromEntries((event.card_categories ?? []).map((c) => [c.id, c.name])));
  const cards = $derived(event.frozen && event.card_categories && event.card_seed
    ? generateCards(event.card_categories.map((c) => c.id), event.num_cards, event.card_seed) : []);
  const stats = $derived({
    digital: rows.filter((r) => r.channel === 'digital').length,
    printed: rows.filter((r) => r.channel === 'impreso').length,
    free: rows.filter((r) => !r.channel).length,
  });

  $effect(() => { if (event.frozen) loadRows(); });
  async function loadRows() {
    try {
      rows = await backend.listCards(event.id);
      const firstFree = rows.find((r) => !r.channel)?.number ?? 1;
      printFrom = firstFree;
      printTo = Math.min(event.num_cards, firstFree + 9);
    } catch (e) { error = (e as Error).message; }
  }

  async function run(fn: () => Promise<void>) {
    busy = true; error = '';
    try { await fn(); await reload(); } catch (e) { error = (e as Error).message; } finally { busy = false; }
  }
  function freeze() {
    if (!confirm(`Se cerrará la recogida de contenido y se generarán ${numCards} cartones con ${valid.length} categorías. ¿Continuar?`)) return;
    run(() => backend.freezeEvent(event.id, numCards));
  }
  function unfreeze() {
    if (!confirm('Se borrarán los cartones actuales. Los cartones ya impresos o repartidos dejarán de ser válidos. ¿Continuar?')) return;
    run(() => backend.unfreezeEvent(event.id));
  }
  async function print() {
    // Fijar el rango antes de recargar: loadRows() propone el siguiente rango libre.
    const from = printFrom, to = printTo;
    if (from < 1 || to < from || to > event.num_cards) { error = 'Rango no válido.'; return; }
    await run(() => backend.markPrinted(event.id, from, to));
    await loadRows();
    window.open(href(['imprimir', event.slug], { desde: from, hasta: to }), '_blank');
  }
</script>

{#if !event.frozen}
  <section class="card-panel">
    <h3>Generar cartones</h3>
    <p>Categorías con contenido aprobado: <strong class:low={valid.length < CELLS}>{valid.length}</strong>
      (mínimo {CELLS}, recomendado ≥ {RECOMMENDED_CATEGORIES}).</p>
    {#if valid.length < CELLS}
      <p class="error">Faltan {CELLS - valid.length} categorías con contenido aprobado.</p>
    {:else if valid.length < RECOMMENDED_CATEGORIES}
      <p class="warn">Con {valid.length} categorías los cartones se parecerán mucho entre sí y serán frecuentes los empates (simulación: con 20 categorías y 20 jugadores, ~50 % de los bingos con empate; con 30, ~32 %; con 40, ~23 %).</p>
    {/if}
    {#if excluded.length}<p class="hint">Quedan fuera (sin contenido aprobado): {excluded.map((c) => c.name).join(', ')}.</p>{/if}
    <label for="nc">Número de cartones (impresos + digitales)</label>
    <input id="nc" type="number" min="1" max="999" bind:value={numCards} style="max-width:160px" />
    <p class="hint">Al generar se cierra la recogida y se fija el conjunto de categorías. El contenido aprobado después seguirá saliendo en el bombo si su categoría está en los cartones.</p>
    <button disabled={busy || valid.length < CELLS} onclick={freeze}>Generar cartones</button>
  </section>
{:else}
  <div class="grid2">
    <section class="card-panel">
      <h3>Cartones generados</h3>
      <p>{event.num_cards} cartones · {event.card_categories?.length} categorías</p>
      <p><span class="chip">📱 Digitales: {stats.digital}</span> <span class="chip">🖨️ Impresos: {stats.printed}</span> <span class="chip">Libres: {stats.free}</span></p>
      <h4>Imprimir</h4>
      <p class="hint">Los cartones impresos se reservan para que no se asignen a un móvil.</p>
      <div class="row">
        <label for="pf">Del</label><input id="pf" type="number" min="1" max={event.num_cards} bind:value={printFrom} style="width:90px" />
        <label for="pt">al</label><input id="pt" type="number" min="1" max={event.num_cards} bind:value={printTo} style="width:90px" />
        <button disabled={busy} onclick={print}>Reservar e imprimir</button>
      </div>
      <h4>Cartones digitales</h4>
      <p class="hint">Los jugadores escanean este QR y reciben el siguiente cartón libre.</p>
      <div class="row">
        <Qr value={playerUrl} size={150} />
        <div class="grow"><input readonly value={playerUrl} onfocus={(e) => e.currentTarget.select()} aria-label="Enlace de jugadores" /></div>
      </div>
      <hr />
      <button class="danger small" disabled={busy} onclick={unfreeze}>Deshacer cartones</button>
    </section>
    <section class="card-panel">
      <h3>Vista previa</h3>
      <div class="row"><label for="pn">Cartón nº</label><input id="pn" type="number" min="1" max={event.num_cards} bind:value={previewN} style="width:100px" /></div>
      {#if cards[previewN - 1]}
        <div style="margin-top:1rem"><BingoCard number={previewN} cells={cards[previewN - 1].cells} {names} eventName={event.name} /></div>
      {/if}
      <h4>Asignaciones</h4>
      <div class="assign">
        {#each rows.filter((r) => r.channel) as r (r.number)}
          <div><strong>{r.number}</strong> · {r.channel === 'impreso' ? '🖨️' : '📱'} {r.player_name ?? ''}</div>
        {:else}<p class="hint">Ninguno todavía.</p>{/each}
      </div>
    </section>
  </div>
{/if}
{#if error}<p class="error">{error}</p>{/if}

<style>
  .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 1rem; align-items: start; }
  .low { color: var(--red); }
  .row label { margin: 0; }
  hr { border: 0; border-top: 1px solid var(--border); margin: 1.2rem 0; }
  .assign { max-height: 240px; overflow: auto; display: grid; gap: .2rem; font-size: .9em; }
</style>
