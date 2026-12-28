<script lang="ts">
  import { onDestroy, onMount, tick, untrack } from 'svelte';
  import { backend } from '../../lib/backend';
  import { formatBytes } from '../../lib/media';
  import { TOTAL_BALLS } from '../../lib/cards';
  import { SinConexion, cancion as pedirCancion, tituloCompleto, type Cancion } from '../../lib/deezer';
  import LogoDeezer from '../../components/LogoDeezer.svelte';
  import ConfirmModal from '../../components/ConfirmModal.svelte';
  import { showToast } from '../../lib/toast.svelte';
  import type { Item, ItemPatch } from '../../lib/types';

  interface Props {
    item: Item; frozen: boolean;
    onChanged: () => Promise<void>; onPlayable: (id: string, ok: boolean) => void;
  }
  let { item, frozen, onChanged, onPlayable }: Props = $props();

  let url = $state<string | null>(null);
  let thumbUrl = $state<string | null>(null);
  let playable = $state<boolean | null>(untrack(() => (item.kind === 'image' || item.kind === 'text' ? true : null)));
  let title = $state(untrack(() => item.title));
  let ball = $state<number | null>(untrack(() => item.ball_number));
  let error = $state('');
  let mediaEl = $state<HTMLMediaElement | null>(null);
  let cancion = $state.raw<Cancion | null>(null);
  let sonando = $state(false);
  let confirmDelete = $state(false);
  let alive = true;

  $effect(() => { title = item.title; });
  $effect(() => { ball = item.ball_number; });

  onMount(async () => {
    try {
      if (item.deezer_id != null) {
        const c = await pedirCancion(item.deezer_id);
        if (!alive) return;
        cancion = c;
        playable = !!cancion?.fragmento;
        if (!playable) { error = cancion ? 'Deezer no ofrece un fragmento de esta canción aquí.' : 'Esta canción ya no está en Deezer.'; onPlayable(item.id, false); }
      }
      if (item.storage_path) {
        const u = await backend.mediaUrl(item.storage_path);
        if (!alive) return;
        url = u;
      }
      if (item.thumb_path) {
        const tu = await backend.mediaUrl(item.thumb_path);
        if (!alive) return;
        thumbUrl = tu;
      }
    } catch (e) {
      if (!alive) return;
      error = (e as Error).message;
      if (e instanceof SinConexion) return; // no se sabe si se podrá reproducir
      playable = false;
      onPlayable(item.id, false);
    }
    if (alive && playable) onPlayable(item.id, true);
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
  async function playClip() {
    if (sonando) { mediaEl?.pause(); return; }
    if (item.deezer_id != null) {
      error = '';
      try {
        const c = await pedirCancion(item.deezer_id);
        if (!alive) return;
        cancion = c;
      } catch (e) { error = (e as Error).message; return; }
      await tick();
    }
    if (!mediaEl) return;
    mediaEl.currentTime = item.clip_start ?? 0;
    mediaEl.play().catch(() => { error = 'No se ha podido reproducir.'; });
  }
  onDestroy(() => { alive = false; mediaEl?.pause(); });
  async function patch(p: ItemPatch) {
    error = '';
    try { await backend.updateItem(item.id, p); await onChanged(); } catch (e) { error = (e as Error).message; }
  }
  async function changeBall() {
    error = '';
    if (ball == null || !Number.isInteger(ball) || ball < 1 || ball > TOTAL_BALLS) {
      error = `El número debe estar entre 1 y ${TOTAL_BALLS}.`; ball = item.ball_number; return;
    }
    if (ball === item.ball_number) return;
    try { await backend.setBallNumber(item.id, ball); await onChanged(); } catch (e) { error = (e as Error).message; ball = item.ball_number; }
  }
  async function remove() {
    confirmDelete = false;
    try {
      await backend.deleteItem(item.id);
      await onChanged();
      showToast(`«${item.title}» borrado.`, { tone: 'info' });
    } catch (e) { error = (e as Error).message; }
  }
  const icon: Record<string, string> = { image: '🖼️', video: '🎬', audio: '🎵', text: '💬' };
</script>

<article class="mod card-panel {item.status}">
  <div class="media">
    {#if item.kind === 'image' && url}
      <img src={thumbUrl ?? url} alt={item.title} />
    {:else if item.kind === 'video' && url}
      <!-- svelte-ignore a11y_media_has_caption -->
      <video bind:this={mediaEl} src={url} poster={thumbUrl ?? undefined} preload="metadata" playsinline controls
        onloadeddata={onLoaded} onerror={onError} ontimeupdate={onTime}
        onplay={() => (sonando = true)} onpause={() => (sonando = false)}></video>
    {:else if item.kind === 'audio' && url}
      <div class="audio"><span>🎵</span><audio bind:this={mediaEl} src={url} preload="metadata" controls onloadedmetadata={onLoaded} onerror={onError} ontimeupdate={onTime}
        onplay={() => (sonando = true)} onpause={() => (sonando = false)}></audio></div>
    {:else if item.deezer_id != null}
      {#if cancion?.portadaGrande}<img src={cancion.portadaGrande} alt="" />{:else}<div class="audio">🎵</div>{/if}
      {#if cancion?.fragmento}
        <audio bind:this={mediaEl} src={cancion.fragmento} preload="none" ontimeupdate={onTime}
          onplay={() => (sonando = true)} onpause={() => (sonando = false)}></audio>
      {/if}
      <span class="sello"><LogoDeezer alto={14} /></span>
    {:else if item.kind === 'text'}
      <blockquote>{item.text_content}</blockquote>
    {:else}
      <div class="audio">…</div>
    {/if}
  </div>
  <div class="meta">
    <div class="row">
      <span>{icon[item.kind]}</span>
      {#if item.ball_number != null}<span class="chip ballchip">🎱 {item.ball_number}</span>{/if}
      <span class="chip">{item.status === 'pending' ? '⏳ Pendiente' : item.status === 'approved' ? '✓ Aprobado' : '✕ Rechazado'}</span>
      {#if playable === false}<span class="chip bad" title="Este navegador no puede reproducirlo. Si este es el equipo anfitrión, no servirá en la partida.">⚠ No reproducible aquí</span>{/if}
    </div>
    <input bind:value={title} maxlength="60" onchange={() => title.trim() && patch({ title: title.trim() })} aria-label="Título" />
    {#if frozen && item.status === 'approved'}
      <div class="row ballrow">
        <label for="ball-{item.id}">Bola nº</label>
        <input id="ball-{item.id}" class="ball" type="number" min="1" max={TOTAL_BALLS} bind:value={ball} onchange={changeBall} />
      </div>
    {/if}
    <p class="hint">
      {item.uploader_name ?? 'Anónimo'}{item.size_bytes ? ` · ${formatBytes(item.size_bytes)}` : ''}
      {#if item.clip_start != null && item.clip_end != null} · recorte {item.clip_start}–{item.clip_end} s
        <button class="small secondary" onclick={playClip} aria-label={sonando ? 'Parar' : 'Escuchar el recorte'}>{sonando ? '❚❚' : '▶'}</button>{/if}
    </p>
    {#if cancion && !tituloCompleto(item.title, cancion)}<p class="hint">Canción: {cancion.titulo} – {cancion.artista}</p>{/if}
    <div class="row">
      {#if item.status !== 'approved'}<button class="small" onclick={() => patch({ status: 'approved' })}>Aprobar</button>{/if}
      {#if item.status !== 'rejected'}<button class="small secondary" onclick={() => patch({ status: 'rejected' })}>Rechazar</button>{/if}
      <button class="small danger" onclick={() => (confirmDelete = true)} aria-label="Borrar">🗑</button>
    </div>
    {#if error}<p class="error">{error}</p>{/if}
  </div>
</article>

<ConfirmModal
  open={confirmDelete}
  title="Borrar elemento"
  message={`¿Borrar definitivamente «${item.title}»? Esta acción no se puede deshacer.`}
  confirmLabel="Borrar"
  danger
  onConfirm={remove}
  onCancel={() => (confirmDelete = false)}
/>

<style>
  .mod { padding: .7rem; display: grid; gap: .6rem; align-content: start; }
  .mod.approved { border-color: rgba(61,220,132,.6); }
  .mod.rejected { opacity: .6; }
  .media { position: relative; background: #000; border-radius: 10px; overflow: hidden; aspect-ratio: 16 / 10; display: grid; place-items: center; }
  .media img, .media video { width: 100%; height: 100%; object-fit: contain; }
  .audio { display: grid; place-items: center; gap: .5rem; font-size: 2.5rem; width: 100%; padding: .5rem; }
  .audio audio { width: 100%; }
  .sello { position: absolute; right: 6px; bottom: 6px; background: rgba(0, 0, 0, .7); border-radius: 8px; }
  blockquote { margin: 0; padding: 1rem; font-size: 1.05rem; font-style: italic; color: var(--gold-2); }
  .meta { display: grid; gap: .45rem; }
  .meta .hint { margin: 0; }
  .ballrow label { margin: 0; }
  .ball { width: 90px; }
  .ballchip { background: linear-gradient(180deg, var(--gold-2), var(--gold)); color: #2a1600; font-weight: 700; }
  .bad { background: rgba(255,92,108,.25); color: #ffd6da; }
</style>
