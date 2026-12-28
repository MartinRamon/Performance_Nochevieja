<script lang="ts">
  import { backend } from '../../lib/backend';
  import { TOTAL_BALLS } from '../../lib/cards';
  import { showToast } from '../../lib/toast.svelte';
  import type { BingoEvent, Item, ItemKind, ItemStatus } from '../../lib/types';
  import ModItem from './ModItem.svelte';

  let { event, items, reload }: { event: BingoEvent; items: Item[]; reload: () => Promise<void> } = $props();

  let filter = $state<ItemStatus | 'all'>('pending');
  let kindFilter = $state<ItemKind | 'song' | 'all'>('all');
  let query = $state('');
  let playable = $state<Record<string, boolean>>({});
  let busy = $state(false);
  let error = $state('');
  let focusMode = $state(false);
  let focusIdx = $state(0);

  const matchesKind = (i: Item) => {
    if (kindFilter === 'all') return true;
    if (kindFilter === 'song') return i.deezer_id != null;
    if (kindFilter === 'audio') return i.kind === 'audio' && i.deezer_id == null;
    return i.kind === kindFilter;
  };
  const matchesQuery = (i: Item) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return i.title.toLowerCase().includes(q)
      || (i.uploader_name ?? '').toLowerCase().includes(q)
      || (i.text_content ?? '').toLowerCase().includes(q)
      || String(i.ball_number ?? '') === q;
  };

  // Con cartones generados, los aprobados se ordenan por número de bola.
  const shown = $derived(
    items
      .filter((i) => (filter === 'all' || i.status === filter) && matchesKind(i) && matchesQuery(i))
      .sort((a, b) => (a.ball_number ?? 999) - (b.ball_number ?? 999)),
  );
  const approvedCount = $derived(items.filter((i) => i.status === 'approved').length);
  const count = (s: ItemStatus) => items.filter((i) => i.status === s).length;
  const approvable = $derived(shown.filter((i) => i.status === 'pending' && playable[i.id] === true));
  const byAuthor = $derived.by(() => {
    const map = new Map<string, number>();
    for (const i of items) {
      const k = i.uploader_name?.trim() || 'Anónimo';
      map.set(k, (map.get(k) ?? 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  });

  const safeFocusIdx = $derived(shown.length ? Math.min(focusIdx, shown.length - 1) : 0);
  const focusItem = $derived(focusMode && shown.length ? shown[safeFocusIdx] : null);

  async function approveAll() {
    if (!approvable.length) return;
    const total = approvable.length;
    busy = true; error = '';
    try {
      for (const i of approvable) await backend.updateItem(i.id, { status: 'approved' });
      await reload();
      showToast(`${total} ${total === 1 ? 'elemento aprobado' : 'elementos aprobados'}.`, { tone: 'ok' });
    } catch (e) { error = (e as Error).message; }
    finally { busy = false; }
  }

  async function quickDecide(status: 'approved' | 'rejected') {
    const it = focusItem;
    if (!it || busy) return;
    busy = true; error = '';
    try {
      await backend.updateItem(it.id, { status });
      await reload();
      showToast(status === 'approved' ? `✓ Aprobado: ${it.title}` : `✕ Rechazado: ${it.title}`, { tone: status === 'approved' ? 'ok' : 'info' });
    } catch (e) { error = (e as Error).message; }
    finally { busy = false; }
  }

  function onKey(e: KeyboardEvent) {
    if (!focusMode) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
      if (e.key === 'Escape') focusMode = false;
      return;
    }
    if (e.key === 'Escape') focusMode = false;
    else if (e.key === 'ArrowRight') focusIdx = Math.min(shown.length - 1, safeFocusIdx + 1);
    else if (e.key === 'ArrowLeft') focusIdx = Math.max(0, safeFocusIdx - 1);
    else if (e.key.toLowerCase() === 'a') quickDecide('approved');
    else if (e.key.toLowerCase() === 'r') quickDecide('rejected');
  }

  const kinds: [ItemKind | 'song' | 'all', string][] = [
    ['all', 'Todo'], ['image', '🖼️ Fotos'], ['video', '🎬 Vídeos'],
    ['audio', '🎵 Audios'], ['song', '🎧 Canciones'], ['text', '💬 Textos'],
  ];
</script>

<svelte:window onkeydown={onKey} />

<p class="hint">Aprobados: <strong class:over={approvedCount > TOTAL_BALLS}>{approvedCount} / {TOTAL_BALLS}</strong> bolas con contenido.
  {#if approvedCount > TOTAL_BALLS}<span class="error">Sobran {approvedCount - TOTAL_BALLS}: solo hay {TOTAL_BALLS} bolas.</span>{/if}
  {#if event.frozen}Los números se asignaron al azar al generar los cartones; puedes cambiar el de cualquier elemento aprobado (si el número lo tenía otro, se intercambian).{:else}Los números se asignarán al azar al generar los cartones.{/if}</p>
<p class="hint">Revisa el contenido <strong>en el mismo equipo y navegador que hará de pantalla del bombo</strong>: si aquí aparece «No reproducible», tampoco se verá en la partida (p. ej. vídeos HEVC de iPhone en equipos sin decodificador).</p>

<div class="row bar">
  {#each [['pending', `Pendientes (${count('pending')})`], ['approved', `Aprobados (${count('approved')})`], ['rejected', `Rechazados (${count('rejected')})`], ['all', `Todos (${items.length})`]] as [id, label] (id)}
    <button class="small" class:secondary={filter !== id} onclick={() => { filter = id as typeof filter; focusIdx = 0; }}>{label}</button>
  {/each}
  <span class="grow"></span>
  {#if shown.length}
    <button class="small secondary" onclick={() => { focusIdx = 0; focusMode = !focusMode; }}>
      {focusMode ? '▦ Vista rejilla' : '⚡ Revisión rápida'}
    </button>
  {/if}
  {#if approvable.length}<button class="small" disabled={busy} onclick={approveAll}>Aprobar {approvable.length} reproducibles</button>{/if}
  <button class="small secondary" onclick={reload} aria-label="Recargar">↻</button>
</div>

<div class="row subbar">
  <div class="row kind-pills">
    {#each kinds as [id, label] (id)}
      <button type="button" class="pill" class:on={kindFilter === id} onclick={() => { kindFilter = id; focusIdx = 0; }}>{label}</button>
    {/each}
  </div>
  <input class="search" type="search" placeholder="Buscar por título, autor o bola…" bind:value={query} aria-label="Buscar contenido" />
</div>

{#if byAuthor.length > 1}
  <details class="authors hint">
    <summary>Reparto por autor ({byAuthor.length})</summary>
    <div class="author-chips">
      {#each byAuthor as [who, n] (who)}
        <button type="button" class="chip achip" onclick={() => (query = who === 'Anónimo' ? '' : who)}>{who} <strong>{n}</strong></button>
      {/each}
    </div>
  </details>
{/if}

{#if error}<p class="error">{error}</p>{/if}

{#if focusMode && focusItem}
  <section class="focus-deck card-panel">
    <div class="row focus-head">
      <span class="chip">{safeFocusIdx + 1} / {shown.length}</span>
      <span class="hint grow">Atajos: <kbd>A</kbd> aprobar · <kbd>R</kbd> rechazar · <kbd>←</kbd><kbd>→</kbd> mover · <kbd>Esc</kbd> salir</span>
      <button type="button" class="secondary small" disabled={safeFocusIdx <= 0} onclick={() => (focusIdx = Math.max(0, safeFocusIdx - 1))}>← Anterior</button>
      <button type="button" class="secondary small" disabled={safeFocusIdx >= shown.length - 1} onclick={() => (focusIdx = Math.min(shown.length - 1, safeFocusIdx + 1))}>Siguiente →</button>
    </div>
    <div class="focus-card">
      {#key focusItem.id}
        <ModItem item={focusItem} frozen={event.frozen} onChanged={reload}
          onPlayable={(id, ok) => (playable[id] = ok)} />
      {/key}
    </div>
  </section>
{:else}
  <div class="grid">
    {#each shown as item (item.id)}
      <ModItem {item} frozen={event.frozen} onChanged={reload}
        onPlayable={(id, ok) => (playable[id] = ok)} />
    {:else}
      <p class="hint">No hay elementos en esta vista.</p>
    {/each}
  </div>
{/if}

<style>
  .bar { margin-bottom: .7rem; }
  .subbar { margin-bottom: .8rem; justify-content: space-between; gap: .6rem; }
  .kind-pills { gap: .35rem; }
  .pill {
    padding: .3em .75em; font-size: .82rem; font-weight: 500; border-radius: 999px;
    background: rgba(255, 248, 234, .05); color: var(--text-dim); border: 1px solid var(--border); box-shadow: none;
  }
  .pill.on { background: rgba(247, 201, 72, .18); color: var(--gold-2); border-color: var(--gold); }
  .pill:hover { transform: none; }
  .search { max-width: 280px; padding: .45em .8em; font-size: .9rem; }
  .authors { margin-bottom: .9rem; }
  .authors summary { cursor: pointer; font-weight: 600; }
  .author-chips { display: flex; flex-wrap: wrap; gap: .35rem; margin-top: .45rem; }
  .achip { box-shadow: none; background: var(--surface-strong); color: var(--text); cursor: pointer; font-weight: 500; }
  .achip:hover { border-color: var(--gold); transform: none; }
  .over { color: var(--red); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 1rem; }
  .focus-deck { display: grid; gap: 1rem; border-color: var(--border-gold); }
  .focus-head kbd { background: var(--surface-strong); border: 1px solid var(--border); border-radius: 5px; padding: .05em .4em; font-size: .85em; }
  .focus-card { max-width: 520px; width: 100%; margin: 0 auto; }
</style>
