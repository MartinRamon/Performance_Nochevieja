<script lang="ts">
  import { backend } from '../../lib/backend';
  import { TOTAL_BALLS } from '../../lib/cards';
  import type { BingoEvent, Item, ItemStatus } from '../../lib/types';
  import ModItem from './ModItem.svelte';

  let { event, items, reload }: { event: BingoEvent; items: Item[]; reload: () => Promise<void> } = $props();

  let filter = $state<ItemStatus | 'all'>('pending');
  let playable = $state<Record<string, boolean>>({});
  let busy = $state(false);
  let error = $state('');

  // Con cartones generados, los aprobados se ordenan por número de bola.
  const shown = $derived(items.filter((i) => filter === 'all' || i.status === filter)
    .sort((a, b) => (a.ball_number ?? 999) - (b.ball_number ?? 999)));
  const approvedCount = $derived(items.filter((i) => i.status === 'approved').length);
  const count = (s: ItemStatus) => items.filter((i) => i.status === s).length;
  const approvable = $derived(shown.filter((i) => i.status === 'pending' && playable[i.id] === true));

  async function approveAll() {
    if (!confirm(`¿Aprobar ${approvable.length} elementos pendientes que se reproducen correctamente en este navegador?`)) return;
    busy = true; error = '';
    try { for (const i of approvable) await backend.updateItem(i.id, { status: 'approved' }); await reload(); }
    catch (e) { error = (e as Error).message; }
    finally { busy = false; }
  }
</script>

<p class="hint">Aprobados: <strong class:over={approvedCount > TOTAL_BALLS}>{approvedCount} / {TOTAL_BALLS}</strong> bolas con contenido.
  {#if approvedCount > TOTAL_BALLS}<span class="error">Sobran {approvedCount - TOTAL_BALLS}: solo hay {TOTAL_BALLS} bolas.</span>{/if}
  {#if event.frozen}Los números se asignaron al azar al generar los cartones; puedes cambiar el de cualquier elemento aprobado (si el número lo tenía otro, se intercambian).{:else}Los números se asignarán al azar al generar los cartones.{/if}</p>
<p class="hint">Revisa el contenido <strong>en el mismo equipo y navegador que hará de pantalla del bombo</strong>: si aquí aparece «No reproducible», tampoco se verá en la partida (p. ej. vídeos HEVC de iPhone en equipos sin decodificador).</p>
<div class="row bar">
  {#each [['pending', `Pendientes (${count('pending')})`], ['approved', `Aprobados (${count('approved')})`], ['rejected', `Rechazados (${count('rejected')})`], ['all', `Todos (${items.length})`]] as [id, label] (id)}
    <button class="small" class:secondary={filter !== id} onclick={() => (filter = id as typeof filter)}>{label}</button>
  {/each}
  <span class="grow"></span>
  {#if approvable.length}<button class="small" disabled={busy} onclick={approveAll}>Aprobar {approvable.length} reproducibles</button>{/if}
  <button class="small secondary" onclick={reload}>↻</button>
</div>
{#if error}<p class="error">{error}</p>{/if}
<div class="grid">
  {#each shown as item (item.id + item.status + item.ball_number + item.title)}
    <ModItem {item} frozen={event.frozen} onChanged={reload}
      onPlayable={(id, ok) => (playable[id] = ok)} />
  {:else}
    <p class="hint">No hay elementos en esta vista.</p>
  {/each}
</div>

<style>
  .bar { margin-bottom: 1rem; }
  .over { color: var(--red); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 1rem; }
</style>
