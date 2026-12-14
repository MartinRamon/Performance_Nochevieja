<script lang="ts">
  import { backend } from '../../lib/backend';
  import type { BingoEvent, Category, Item, ItemStatus } from '../../lib/types';
  import ModItem from './ModItem.svelte';

  let { event, categories, items, reload }: { event: BingoEvent; categories: Category[]; items: Item[]; reload: () => Promise<void> } = $props();

  let filter = $state<ItemStatus | 'all'>('pending');
  let catFilter = $state('');
  let playable = $state<Record<string, boolean>>({});
  let busy = $state(false);
  let error = $state('');

  const shown = $derived(items.filter((i) => (filter === 'all' || i.status === filter) && (!catFilter || i.category_id === catFilter)));
  const count = (s: ItemStatus) => items.filter((i) => i.status === s).length;
  const frozenIds = $derived(event.frozen && event.card_categories ? new Set(event.card_categories.map((c) => c.id)) : null);
  const approvable = $derived(shown.filter((i) => i.status === 'pending' && playable[i.id] === true));

  async function approveAll() {
    if (!confirm(`¿Aprobar ${approvable.length} elementos pendientes que se reproducen correctamente en este navegador?`)) return;
    busy = true; error = '';
    try { for (const i of approvable) await backend.updateItem(i.id, { status: 'approved' }); await reload(); }
    catch (e) { error = (e as Error).message; }
    finally { busy = false; }
  }
</script>

<p class="hint">Revisa el contenido <strong>en el mismo equipo y navegador que hará de pantalla del bombo</strong>: si aquí aparece «No reproducible», tampoco se verá en la partida (p. ej. vídeos HEVC de iPhone en equipos sin decodificador).</p>
<div class="row bar">
  {#each [['pending', `Pendientes (${count('pending')})`], ['approved', `Aprobados (${count('approved')})`], ['rejected', `Rechazados (${count('rejected')})`], ['all', `Todos (${items.length})`]] as [id, label] (id)}
    <button class="small" class:secondary={filter !== id} onclick={() => (filter = id as typeof filter)}>{label}</button>
  {/each}
  <select bind:value={catFilter} class="catf" aria-label="Filtrar por categoría">
    <option value="">Todas las categorías</option>
    {#each categories as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
  </select>
  <span class="grow"></span>
  {#if approvable.length}<button class="small" disabled={busy} onclick={approveAll}>Aprobar {approvable.length} reproducibles</button>{/if}
  <button class="small secondary" onclick={reload}>↻</button>
</div>
{#if error}<p class="error">{error}</p>{/if}
<div class="grid">
  {#each shown as item (item.id + item.status + item.category_id + item.title)}
    <ModItem {item} {categories} frozen={event.frozen} frozenCategoryIds={frozenIds} onChanged={reload}
      onPlayable={(id, ok) => (playable[id] = ok)} />
  {:else}
    <p class="hint">No hay elementos en esta vista.</p>
  {/each}
</div>

<style>
  .bar { margin-bottom: 1rem; }
  .catf { width: auto; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 1rem; }
</style>
