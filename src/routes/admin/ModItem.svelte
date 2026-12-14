<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { backend } from '../../lib/backend';
  import { formatBytes } from '../../lib/media';
  import type { Category, Item, ItemPatch } from '../../lib/types';

  interface Props {
    item: Item; categories: Category[]; frozen: boolean; frozenCategoryIds: Set<string> | null;
    onChanged: () => Promise<void>; onPlayable: (id: string, ok: boolean) => void;
  }
  let { item, categories, frozen, frozenCategoryIds, onChanged, onPlayable }: Props = $props();

  let url = $state<string | null>(null);
  let thumbUrl = $state<string | null>(null);
  let playable = $state<boolean | null>(untrack(() => (item.kind === 'image' || item.kind === 'text' ? true : null)));
  let title = $state(untrack(() => item.title));
  let error = $state('');
  let mediaEl = $state<HTMLMediaElement | null>(null);

  onMount(async () => {
    try {
      if (item.storage_path) url = await backend.mediaUrl(item.storage_path);
      if (item.thumb_path) thumbUrl = await backend.mediaUrl(item.thumb_path);
    } catch (e) {
      error = (e as Error).message;
      playable = false;
      onPlayable(item.id, false);
    }
    if (playable) onPlayable(item.id, true);
  });

  function onLoaded() {
    const ok = item.kind !== 'video' || (mediaEl as HTMLVideoElement).videoWidth > 0;
    playable = ok;
    onPlayable(item.id, ok);
    if (mediaEl && item.clip_start != null) mediaEl.currentTime = item.clip_start;
  }
  function onError() {
    playable = false;
    onPlayable(item.id, false);
  }
  function onTime() {
    if (mediaEl && item.clip_end != null && mediaEl.currentTime >= item.clip_end) mediaEl.pause();
  }
  function playClip() {
    if (!mediaEl) return;
    mediaEl.currentTime = item.clip_start ?? 0;
    mediaEl.play();
  }
  async function patch(p: ItemPatch) {
    error = '';
    try { await backend.updateItem(item.id, p); await onChanged(); } catch (e) { error = (e as Error).message; }
  }
  async function remove() {
    if (!confirm(`¿Borrar definitivamente «${item.title}»?`)) return;
    try { await backend.deleteItem(item.id); await onChanged(); } catch (e) { error = (e as Error).message; }
  }
  const icon: Record<string, string> = { image: '🖼️', video: '🎬', audio: '🎵', text: '💬' };
  const outOfCards = $derived(frozenCategoryIds != null && !frozenCategoryIds.has(item.category_id));
</script>

<article class="mod card-panel {item.status}">
  <div class="media">
    {#if item.kind === 'image' && url}
      <img src={thumbUrl ?? url} alt={item.title} />
    {:else if item.kind === 'video' && url}
      <!-- svelte-ignore a11y_media_has_caption -->
      <video bind:this={mediaEl} src={url} poster={thumbUrl ?? undefined} preload="metadata" playsinline controls
        onloadeddata={onLoaded} onerror={onError} ontimeupdate={onTime}></video>
    {:else if item.kind === 'audio' && url}
      <div class="audio"><span>🎵</span><audio bind:this={mediaEl} src={url} preload="metadata" controls onloadedmetadata={onLoaded} onerror={onError} ontimeupdate={onTime}></audio></div>
    {:else if item.kind === 'text'}
      <blockquote>{item.text_content}</blockquote>
    {:else}
      <div class="audio">…</div>
    {/if}
  </div>
  <div class="meta">
    <div class="row">
      <span>{icon[item.kind]}</span>
      <span class="chip">{item.status === 'pending' ? '⏳ Pendiente' : item.status === 'approved' ? '✓ Aprobado' : '✕ Rechazado'}</span>
      {#if playable === false}<span class="chip bad" title="Este navegador no puede reproducirlo. Si este es el equipo anfitrión, no servirá en la partida.">⚠ No reproducible aquí</span>{/if}
      {#if outOfCards}<span class="chip bad" title="La categoría no está en los cartones generados">Fuera de cartones</span>{/if}
    </div>
    <input bind:value={title} maxlength="60" onchange={() => title.trim() && patch({ title: title.trim() })} aria-label="Título" />
    <select value={item.category_id} disabled={frozen} onchange={(e) => patch({ category_id: e.currentTarget.value })} aria-label="Categoría">
      {#each categories as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
    </select>
    <p class="hint">
      {item.uploader_name ?? 'Anónimo'}{item.size_bytes ? ` · ${formatBytes(item.size_bytes)}` : ''}
      {#if item.clip_start != null && item.clip_end != null} · recorte {item.clip_start}–{item.clip_end} s
        <button class="small secondary" onclick={playClip}>▶</button>{/if}
    </p>
    <div class="row">
      {#if item.status !== 'approved'}<button class="small" onclick={() => patch({ status: 'approved' })}>Aprobar</button>{/if}
      {#if item.status !== 'rejected'}<button class="small secondary" onclick={() => patch({ status: 'rejected' })}>Rechazar</button>{/if}
      <button class="small danger" onclick={remove} aria-label="Borrar">🗑</button>
    </div>
    {#if error}<p class="error">{error}</p>{/if}
  </div>
</article>

<style>
  .mod { padding: .7rem; display: grid; gap: .6rem; align-content: start; }
  .mod.approved { border-color: rgba(61,220,132,.6); }
  .mod.rejected { opacity: .6; }
  .media { background: #000; border-radius: 10px; overflow: hidden; aspect-ratio: 16 / 10; display: grid; place-items: center; }
  .media img, .media video { width: 100%; height: 100%; object-fit: contain; }
  .audio { display: grid; place-items: center; gap: .5rem; font-size: 2.5rem; width: 100%; padding: .5rem; }
  .audio audio { width: 100%; }
  blockquote { margin: 0; padding: 1rem; font-size: 1.05rem; font-style: italic; color: var(--gold-2); }
  .meta { display: grid; gap: .45rem; }
  .meta .hint { margin: 0; }
  .bad { background: rgba(255,92,108,.25); color: #ffd6da; }
</style>
