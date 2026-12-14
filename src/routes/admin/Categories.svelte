<script lang="ts">
  import { backend } from '../../lib/backend';
  import { CELLS, RECOMMENDED_CATEGORIES } from '../../lib/cards';
  import type { BingoEvent, Category, Item } from '../../lib/types';

  let { event, categories, items, reload }: { event: BingoEvent; categories: Category[]; items: Item[]; reload: () => Promise<void> } = $props();
  let newNames = $state('');
  let error = $state('');
  let editing = $state<string | null>(null);
  let editName = $state('');

  const counts = $derived.by(() => {
    const m = new Map<string, { approved: number; pending: number }>();
    for (const i of items) {
      const c = m.get(i.category_id) ?? { approved: 0, pending: 0 };
      if (i.status === 'approved') c.approved++;
      if (i.status === 'pending') c.pending++;
      m.set(i.category_id, c);
    }
    return m;
  });
  const withApproved = $derived(categories.filter((c) => (counts.get(c.id)?.approved ?? 0) > 0).length);

  async function run(fn: () => Promise<void>) {
    error = '';
    try { await fn(); await reload(); } catch (e) { error = (e as Error).message; }
  }
  async function add(e: Event) {
    e.preventDefault();
    const names = newNames.split('\n').map((s) => s.trim()).filter(Boolean);
    await run(async () => { for (const n of names) await backend.addCategory(event.id, n.slice(0, 40)); newNames = ''; });
  }
</script>

<div class="grid2">
  <section class="card-panel">
    <h3>Categorías ({categories.length})</h3>
    <p class="hint">Cada casilla del cartón es una categoría. Mínimo {CELLS}; se recomiendan {RECOMMENDED_CATEGORIES} o más para que los cartones sean distintos y haya pocos empates.</p>
    {#if event.frozen}<p class="warn">Los cartones están generados: las categorías no se pueden modificar.</p>{/if}
    <p>Con contenido aprobado: <strong class:low={withApproved < CELLS}>{withApproved}</strong> / {categories.length}</p>
    <ul class="cats">
      {#each categories as c (c.id)}
        {@const n = counts.get(c.id)}
        <li>
          {#if editing === c.id}
            <form class="row" onsubmit={(e) => { e.preventDefault(); run(() => backend.renameCategory(c.id, editName.trim())).then(() => (editing = null)); }}>
              <input class="grow" bind:value={editName} maxlength="40" aria-label="Nuevo nombre" />
              <button class="small" type="submit">OK</button>
              <button class="small secondary" type="button" onclick={() => (editing = null)}>✕</button>
            </form>
          {:else}
            <span class="grow">{c.name}</span>
            <span class="chip" title="aprobados / pendientes">{n?.approved ?? 0} ✓ · {n?.pending ?? 0} ⏳</span>
            {#if !event.frozen}
              <button class="small secondary" onclick={() => { editing = c.id; editName = c.name; }} aria-label="Renombrar {c.name}">✎</button>
              <button class="small danger" onclick={() => confirm(`¿Borrar «${c.name}»?`) && run(() => backend.deleteCategory(c.id))} aria-label="Borrar {c.name}">🗑</button>
            {/if}
          {/if}
        </li>
      {/each}
    </ul>
  </section>
  {#if !event.frozen}
    <form class="card-panel" onsubmit={add}>
      <h3>Añadir categorías</h3>
      <label for="nc">Una por línea (máx. 40 caracteres)</label>
      <textarea id="nc" rows="10" bind:value={newNames} placeholder={'Abuela Carmen\nCanciones de los 80\nViaje a Galicia 2019'}></textarea>
      <div class="row" style="margin-top:1rem"><button type="submit">Añadir</button></div>
    </form>
  {/if}
</div>
{#if error}<p class="error">{error}</p>{/if}

<style>
  .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 1rem; align-items: start; }
  .cats { list-style: none; padding: 0; margin: 0; display: grid; gap: .4rem; }
  .cats li { display: flex; gap: .5rem; align-items: center; background: rgba(0,0,0,.2); border-radius: 10px; padding: .4rem .6rem; }
  .cats form { width: 100%; }
  .low { color: var(--red); }
</style>
