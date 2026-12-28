<script lang="ts">
  import { backend, BackendError, MAX_FILE_BYTES } from '../lib/backend';
  import { ACCEPT, formatBytes, formatSeconds, kindOf, normalizeMime, probeDuration, processImage, videoThumbnail } from '../lib/media';
  import type { ItemKind, NewItem, UploadContext } from '../lib/types';
  import { burst } from '../lib/fx';
  import { tituloBola } from '../lib/deezer';
  import BuscadorCanciones, { type CancionElegida } from '../components/BuscadorCanciones.svelte';
  import { onDestroy, onMount, untrack } from 'svelte';

  let { slug, code: initialCode }: { slug: string; code: string } = $props();

  function readStorage(key: string): string | null {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function writeStorage(key: string, val: string) {
    try { localStorage.setItem(key, val); } catch { /* cuota llena o modo privado */ }
  }

  let code = $state(untrack(() => initialCode));
  let ctx = $state<UploadContext | null>(null);
  let loadError = $state('');

  let name = $state(readStorage('bingo:uploader') ?? '');
  let mode = $state<'file' | 'song' | 'text'>('file');
  let elegida = $state.raw<CancionElegida | null>(null);
  let tituloPuesto = ''; // título propuesto al elegir canción (se cambia con ella si no se ha editado)
  let file = $state<File | null>(null);
  let kind = $state<ItemKind | null>(null);
  let previewUrl = $state<string | null>(null);
  let duration = $state(0);
  let playableHere = $state(true);
  let clipStart = $state(0);
  let clipEnd = $state(0);
  let title = $state('');
  let text = $state('');
  let busy = $state(false);
  let status = $state('');
  let error = $state('');
  const sentKey = $derived(`bingo:sent:${slug}`);
  let sent = $state<{ title: string; kind: string }[]>([]);
  let mediaEl = $state<HTMLMediaElement | null>(null);
  let fileInput = $state<HTMLInputElement | null>(null);
  let fileSeq = 0;

  const maxClip = $derived(ctx?.max_clip_seconds ?? 20);
  const clipLen = $derived(clipEnd - clipStart);

  async function loadContext() {
    loadError = '';
    try {
      ctx = await backend.getUploadContext(slug, code.trim());
      writeStorage(`bingo:code:${slug}`, code.trim());
    } catch (e) {
      loadError = e instanceof Error ? e.message : String(e);
    }
  }
  onMount(() => {
    try {
      const saved = JSON.parse(readStorage(sentKey) ?? '[]');
      sent = Array.isArray(saved) ? saved : [];
    } catch { sent = []; }
    if (!code) code = readStorage(`bingo:code:${slug}`) ?? '';
    if (code) loadContext();
  });
  onDestroy(() => { fileSeq++; resetFile(); });

  function switchMode(next: 'file' | 'song' | 'text') {
    if (mode === 'song' && next !== 'song' && tituloPuesto && title === tituloPuesto) {
      title = '';
      tituloPuesto = '';
    }
    mode = next;
  }

  function resetFile() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    file = null; kind = null; previewUrl = null; duration = 0; clipStart = 0; clipEnd = 0; playableHere = true;
    if (fileInput) fileInput.value = '';
  }

  async function onFile(e: Event) {
    error = '';
    const f = (e.target as HTMLInputElement).files?.[0];
    const seq = ++fileSeq;
    resetFile();
    if (!f) return;
    const k = kindOf(f);
    if (!k) { error = 'Formato no admitido. Usa imagen, vídeo o audio.'; return; }
    if (k !== 'image') {
      if (!normalizeMime(f)) { error = `Formato no admitido (${f.type || f.name}).`; return; }
      if (f.size > MAX_FILE_BYTES) {
        error = `El fichero ocupa ${formatBytes(f.size)}; el máximo es ${formatBytes(MAX_FILE_BYTES)}. Recórtalo o grábalo con menos calidad.`;
        return;
      }
    }
    const url = URL.createObjectURL(f);
    file = f; kind = k; previewUrl = url;
    if (k === 'video' || k === 'audio') {
      try {
        const d = await probeDuration(url, k);
        if (seq !== fileSeq) return;
        duration = d;
        clipStart = 0;
        clipEnd = Math.min(duration, maxClip);
      } catch {
        if (seq !== fileSeq) return;
        playableHere = false;
      }
    }
  }

  function setStart(v: number) {
    clipStart = Math.min(v, Math.max(0, duration - 0.5));
    if (clipEnd <= clipStart + 0.5) clipEnd = Math.min(duration, clipStart + 0.5);
    if (clipEnd - clipStart > maxClip) clipEnd = clipStart + maxClip;
    if (mediaEl) mediaEl.currentTime = clipStart;
  }
  function setEnd(v: number) {
    clipEnd = Math.max(v, Math.min(duration, clipStart + 0.5));
    if (clipEnd - clipStart > maxClip) clipStart = clipEnd - maxClip;
    if (mediaEl) mediaEl.currentTime = Math.max(clipStart, clipEnd - 2);
  }
  function playClip() {
    if (!mediaEl) return;
    mediaEl.currentTime = clipStart;
    mediaEl.play().catch(() => {});
  }
  function onTime() {
    if (mediaEl && playableHere && mediaEl.currentTime >= clipEnd) mediaEl.pause();
  }

  function onElegir(c: CancionElegida) {
    if (!title.trim() || title === tituloPuesto) title = tituloPuesto = tituloBola(c.cancion);
  }

  async function submit(e: Event) {
    e.preventDefault();
    error = '';
    if (!ctx) return;
    if (!title.trim()) { error = 'Escribe un título corto.'; return; }
    if (mode === 'text' && !text.trim()) { error = 'Escribe el texto.'; return; }
    if (mode === 'file' && !file) { error = 'Elige un fichero.'; return; }
    if (mode === 'song' && !elegida) { error = 'Elige una canción.'; return; }
    busy = true;
    writeStorage('bingo:uploader', name.trim());
    try {
      const item: NewItem = {
        kind: mode === 'text' ? 'text' : mode === 'song' ? 'audio' : kind!, title: title.trim(),
        text_content: mode === 'text' ? text.trim() : null, storage_path: null, thumb_path: null,
        mime: null, size_bytes: null, duration_s: null, clip_start: null, clip_end: null,
        uploader_name: name.trim() || null,
      };
      if (mode === 'song' && elegida) {
        item.deezer_id = elegida.cancion.id;
        item.duration_s = round(elegida.duracion); item.clip_start = elegida.inicio; item.clip_end = elegida.fin;
      }
      if (mode === 'file' && file && kind) {
        if (kind === 'image') {
          status = 'Preparando imagen…';
          const img = await processImage(file);
          if (img.main.size > MAX_FILE_BYTES) throw new Error('La imagen es demasiado grande.');
          status = 'Subiendo imagen…';
          item.storage_path = await backend.uploadMedia(img.main, img.mainExt, img.mainMime);
          item.thumb_path = await backend.uploadMedia(img.thumb, 'jpg', 'image/jpeg');
          item.mime = img.mainMime; item.size_bytes = img.main.size;
        } else {
          const { mime, ext } = normalizeMime(file)!;
          if (kind === 'video' && playableHere && previewUrl) {
            status = 'Creando miniatura…';
            try {
              const th = await videoThumbnail(previewUrl, clipStart + Math.min(0.5, clipLen / 2));
              item.thumb_path = await backend.uploadMedia(th, 'jpg', 'image/jpeg');
            } catch { /* sin miniatura: se usará un icono */ }
          }
          status = `Subiendo ${kind === 'video' ? 'vídeo' : 'audio'} (${formatBytes(file.size)})…`;
          item.storage_path = await backend.uploadMedia(file, ext, mime);
          item.mime = mime; item.size_bytes = file.size;
          if (playableHere && duration > 0) {
            item.duration_s = duration;
            const cs = round(clipStart), ce = round(clipEnd);
            if (ce > cs) { item.clip_start = cs; item.clip_end = ce; }
          }
        }
      }
      status = 'Registrando…';
      await backend.submitItem(slug, code.trim(), item);
      sent = [{ title: item.title, kind: item.kind }, ...sent];
      writeStorage(sentKey, JSON.stringify(sent));
      title = ''; text = ''; elegida = null; tituloPuesto = '';
      resetFile();
      status = '';
      burst(0.6);
    } catch (err) {
      error = err instanceof BackendError || err instanceof Error ? err.message : String(err);
      status = '';
    } finally {
      busy = false;
    }
  }
  const round = (n: number) => Math.round(n * 10) / 10;
  const kindLabel: Record<string, string> = { image: '🖼️', video: '🎬', audio: '🎵', text: '💬' };
</script>

<main class="container narrow">
  {#if !ctx}
    <h1>Subir contenido</h1>
    <form class="card-panel" onsubmit={(e) => { e.preventDefault(); loadContext(); }}>
      <label for="code">Código del evento</label>
      <div class="row">
        <input id="code" class="grow" bind:value={code} autocomplete="off" autocapitalize="characters" />
        <button type="submit">Entrar</button>
      </div>
      {#if loadError}<p class="error">{loadError}</p>{/if}
    </form>
  {:else}
    <h1>{ctx.event_name}</h1>
    {#if !ctx.uploads_open}
      <p class="warn">La recogida de contenido está cerrada.</p>
    {:else}
      <p class="hint">Sube una foto, un vídeo, un audio{ctx.songs ? ', una canción' : ''} o una frase. Cada contenido aprobado se asociará a un número del bingo: cuando salga esa bola se reproducirá en la pantalla grande y el título se revelará al final, así que elige algo que dé juego para adivinar.</p>
      <form class="card-panel" onsubmit={submit}>
        <label for="name">Tu nombre (opcional)</label>
        <input id="name" bind:value={name} maxlength="40" />

        <div class="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'file'} class:secondary={mode !== 'file'} onclick={() => switchMode('file')}>📎 Foto, vídeo o audio</button>
          {#if ctx.songs}<button type="button" role="tab" aria-selected={mode === 'song'} class:secondary={mode !== 'song'} onclick={() => switchMode('song')}>🎵 Canción</button>{/if}
          <button type="button" role="tab" aria-selected={mode === 'text'} class:secondary={mode !== 'text'} onclick={() => switchMode('text')}>💬 Texto</button>
        </div>

        {#if mode === 'file'}
          <input bind:this={fileInput} type="file" accept={ACCEPT} onchange={onFile} aria-label="Fichero" />
          {#if file && previewUrl}
            <div class="preview">
              {#if kind === 'image'}
                <img src={previewUrl} alt="Vista previa" />
              {:else if kind === 'video'}
                <!-- svelte-ignore a11y_media_has_caption -->
                <video bind:this={mediaEl} src={previewUrl} playsinline controls ontimeupdate={onTime}></video>
              {:else}
                <audio bind:this={mediaEl} src={previewUrl} controls ontimeupdate={onTime}></audio>
              {/if}
            </div>
            <p class="hint">{file.name} · {formatBytes(file.size)}{duration ? ` · ${formatSeconds(duration)}` : ''}</p>
            {#if (kind === 'video' || kind === 'audio') && playableHere && duration > 0}
              <fieldset class="clip">
                <legend>Recorte (máx. {maxClip} s) — se reproducirá solo este tramo</legend>
                <label for="cs">Inicio: {clipStart.toFixed(1)} s</label>
                <input id="cs" type="range" min="0" max={duration} step="0.1" value={clipStart} oninput={(e) => setStart(+e.currentTarget.value)} />
                <label for="ce">Fin: {clipEnd.toFixed(1)} s</label>
                <input id="ce" type="range" min="0" max={duration} step="0.1" value={clipEnd} oninput={(e) => setEnd(+e.currentTarget.value)} />
                <div class="row"><span class="chip">Duración: {clipLen.toFixed(1)} s</span><button type="button" class="secondary small" onclick={playClip}>▶ Probar recorte</button></div>
              </fieldset>
            {:else if !playableHere}
              <p class="warn">Este navegador no puede reproducir el fichero, así que no se puede recortar aquí. Se subirá entero y el organizador comprobará si funciona (en iPhone: Ajustes › Cámara › Formatos › «Más compatible»).</p>
            {/if}
          {/if}
        {:else if mode === 'song'}
          <BuscadorCanciones max={maxClip} bind:elegida {onElegir} />
        {:else}
          <label for="txt">Texto (máx. 280)</label>
          <textarea id="txt" bind:value={text} maxlength="280" rows="4"></textarea>
        {/if}

        <label for="title">Título corto de la bola</label>
        <input id="title" bind:value={title} maxlength="60" placeholder="Ej.: El baile del tío Paco" required />
        {#if mode === 'song'}<p class="hint titulo-cancion">Se verá en la pantalla al desvelar la bola, junto con la portada.</p>{/if}

        {#if error}<p class="error">{error}</p>{/if}
        {#if status}<p class="ok">{status}</p>{/if}
        <div class="row actions"><button type="submit" disabled={busy}>{busy ? 'Enviando…' : 'Enviar'}</button></div>
      </form>
    {/if}

    {#if sent.length}
      <section class="card-panel sent">
        <h3>Tus envíos ({sent.length})</h3>
        <p class="hint">Quedan pendientes de aprobación por el organizador.</p>
        <ul>{#each sent as s, i (i)}<li>{kindLabel[s.kind]} {s.title}</li>{/each}</ul>
      </section>
    {/if}
  {/if}
</main>

<style>
  .tabs { display: flex; gap: .5rem; margin: 1.2rem 0 .8rem; flex-wrap: wrap; }
  .preview { margin-top: .8rem; border-radius: 12px; overflow: hidden; background: #000; }
  .preview img, .preview video { display: block; width: 100%; max-height: 50vh; object-fit: contain; }
  .preview audio { width: 100%; display: block; }
  .clip { border: 1px solid var(--border); border-radius: 12px; margin-top: .8rem; }
  .clip input[type='range'] { padding: 0; accent-color: var(--gold); }
  .titulo-cancion { margin: .4rem 0 0; }
  .actions { justify-content: flex-end; margin-top: 1rem; }
  .sent { margin-top: 1.2rem; }
  .sent ul { margin: 0; padding-left: 1.2rem; }
</style>
