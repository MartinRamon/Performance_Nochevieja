<script lang="ts">
  import { backend, BackendError, MAX_FILE_BYTES } from '../lib/backend';
  import { MAX_BATCH_FILES, fillEmptyTitles, partitionBatchFiles } from '../lib/batch';
  import { ACCEPT, createSmallPreview, formatBytes, formatSeconds, normalizeMime, probeDuration, processImage, videoThumbnail } from '../lib/media';
  import type { ItemKind, NewItem, UploadContext } from '../lib/types';
  import { burst } from '../lib/fx';
  import { tituloBola } from '../lib/deezer';
  import { showToast } from '../lib/toast.svelte';
  import BuscadorCanciones, { type CancionElegida } from '../components/BuscadorCanciones.svelte';
  import { onDestroy, onMount, untrack } from 'svelte';

  let { slug, code: initialCode }: { slug: string; code: string } = $props();

  function readStorage(key: string): string | null {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function writeStorage(key: string, val: string) {
    try { localStorage.setItem(key, val); } catch { /* cuota llena o modo privado */ }
  }

  const PROMPTS = [
    'El momentazo del año',
    'Una foto que nadie recuerda',
    'El temazo de las 3 AM',
    'Una frase mítica de la cena',
  ];

  interface BatchItem {
    id: number;
    file: File;
    kind: ItemKind;
    previewUrl: string;
    /** Miniatura ligera (≤160 px) para la tira del lote sin mantener fotos de 12 MP en RAM. */
    stripUrl: string | null;
    duration: number;
    playableHere: boolean;
    clipStart: number;
    clipEnd: number;
    title: string;
    state: 'ready' | 'uploading' | 'error';
    err?: string;
  }

  let code = $state(untrack(() => initialCode));
  let ctx = $state<UploadContext | null>(null);
  let loadError = $state('');

  let name = $state(readStorage('bingo:uploader') ?? '');
  let mode = $state<'file' | 'song' | 'text'>('file');
  let elegida = $state.raw<CancionElegida | null>(null);
  let tituloPuesto = ''; // título propuesto al elegir canción (se cambia con ella si no se ha editado)
  let queue = $state<BatchItem[]>([]);
  let activeIdx = $state(0);
  let playPos = $state(0);
  let playing = $state(false);
  let dragging = $state(false);
  let title = $state(''); // título para modo canción o texto
  let text = $state('');
  let batchBaseTitle = $state('');
  let busy = $state(false);
  let batchProgress = $state<{ done: number; total: number } | null>(null);
  let status = $state('');
  let error = $state('');
  const sentKey = $derived(`bingo:sent:${slug}`);
  let sent = $state<{ title: string; kind: string }[]>([]);
  let mediaEl = $state<HTMLMediaElement | null>(null);
  let fileInput = $state<HTMLInputElement | null>(null);
  let titleInput = $state<HTMLInputElement | null>(null);
  let trackEl = $state<HTMLElement | null>(null);
  let entrySeq = 0;
  let alive = true;

  const maxClip = $derived(ctx?.max_clip_seconds ?? 20);
  const safeIdx = $derived(queue.length ? Math.min(activeIdx, queue.length - 1) : 0);
  const cur = $derived<BatchItem | null>(mode === 'file' && queue.length ? (queue[safeIdx] ?? null) : null);
  const clipLen = $derived(cur ? Math.max(0, cur.clipEnd - cur.clipStart) : 0);
  const winLeft = $derived(cur && cur.duration > 0 ? (cur.clipStart / cur.duration) * 100 : 0);
  const winWidth = $derived(cur && cur.duration > 0 ? Math.max(2, (clipLen / cur.duration) * 100) : 100);
  const headLeft = $derived(cur && cur.duration > 0 ? Math.min(100, Math.max(0, (playPos / cur.duration) * 100)) : 0);
  const missingTitles = $derived(queue.filter((x) => !x.title.trim()).length);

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
  onDestroy(() => { alive = false; clearQueue(); });

  function switchMode(next: 'file' | 'song' | 'text') {
    if (mode === 'song' && next !== 'song' && tituloPuesto && title === tituloPuesto) {
      title = '';
      tituloPuesto = '';
    }
    playing = false;
    mode = next;
  }

  function revokeEntry(item: BatchItem) {
    URL.revokeObjectURL(item.previewUrl);
    if (item.stripUrl) URL.revokeObjectURL(item.stripUrl);
  }

  function clearQueue() {
    for (const item of queue) revokeEntry(item);
    queue = [];
    activeIdx = 0;
    playPos = 0;
    playing = false;
    if (fileInput) fileInput.value = '';
  }

  function removeAt(idx: number) {
    if (busy || idx < 0 || idx >= queue.length) return;
    const [removed] = queue.splice(idx, 1);
    if (removed) revokeEntry(removed);
    if (activeIdx >= queue.length) activeIdx = Math.max(0, queue.length - 1);
    playPos = queue[activeIdx]?.clipStart ?? 0;
    playing = false;
    if (!queue.length && fileInput) fileInput.value = '';
  }

  function selectIdx(idx: number) {
    if (idx < 0 || idx >= queue.length) return;
    mediaEl?.pause();
    playing = false;
    activeIdx = idx;
    playPos = queue[idx].clipStart;
  }

  async function addFiles(list: FileList | File[] | null | undefined) {
    if (!list || !list.length) return;
    error = '';
    const { accepted, rejected, truncated } = partitionBatchFiles(Array.from(list), queue.length, MAX_FILE_BYTES, MAX_BATCH_FILES);
    if (fileInput) fileInput.value = '';

    const notes: string[] = [];
    if (rejected.length === 1) notes.push(rejected[0].reason);
    else if (rejected.length > 1) notes.push(`${rejected.length} ficheros descartados por formato o tamaño.`);
    if (truncated > 0) notes.push(`Límite de ${MAX_BATCH_FILES} ficheros por lote (${truncated} no añadidos).`);
    if (notes.length) error = notes.join(' ');
    if (!accepted.length) return;

    const hadItems = queue.length > 0;
    const carryTitle = !hadItems && accepted.length === 1 && title.trim() ? title : '';
    if (carryTitle) title = '';
    const added: BatchItem[] = accepted.map(({ file, kind }, idx) => ({
      id: ++entrySeq,
      file,
      kind,
      previewUrl: URL.createObjectURL(file),
      stripUrl: null,
      duration: 0,
      playableHere: true,
      clipStart: 0,
      clipEnd: 0,
      title: idx === 0 ? carryTitle : '',
      state: 'ready',
    }));
    queue.push(...added);
    if (!hadItems) { activeIdx = 0; playPos = 0; }
    else if (added.length === 1) { activeIdx = queue.length - 1; playPos = 0; }

    // Procesar miniaturas ligeras (imágenes) y duraciones (vídeo/audio) de una en una para cuidar la RAM móvil.
    for (const entry of added) {
      if (!alive || !queue.some((q) => q.id === entry.id)) continue;
      if (entry.kind === 'image') {
        const small = await createSmallPreview(entry.file);
        if (!alive) { if (small) URL.revokeObjectURL(small); return; }
        const live = queue.find((q) => q.id === entry.id);
        if (!live) { if (small) URL.revokeObjectURL(small); continue; }
        if (small) live.stripUrl = small;
        continue;
      }
      if (entry.kind !== 'video' && entry.kind !== 'audio') continue;
      try {
        const d = await probeDuration(entry.previewUrl, entry.kind);
        if (!alive) return;
        const live = queue.find((q) => q.id === entry.id);
        if (!live) continue;
        live.duration = d;
        live.clipStart = 0;
        live.clipEnd = Math.min(d, maxClip);
      } catch {
        if (!alive) return;
        const live = queue.find((q) => q.id === entry.id);
        if (live) live.playableHere = false;
      }
    }
  }

  function onFile(e: Event) {
    addFiles((e.target as HTMLInputElement).files);
  }
  function onDrop(e: DragEvent) {
    e.preventDefault();
    dragging = false;
    addFiles(e.dataTransfer?.files);
  }

  function applyBaseTitle() {
    if (!batchBaseTitle.trim()) return;
    const filled = fillEmptyTitles(queue.map((x) => x.title), batchBaseTitle);
    queue.forEach((x, i) => { x.title = filled[i]; });
    batchBaseTitle = '';
    showToast('Títulos vacíos rellenados.', { tone: 'ok' });
  }

  function setStart(v: number) {
    if (!cur) return;
    cur.clipStart = Math.min(v, Math.max(0, cur.duration - 0.5));
    if (cur.clipEnd <= cur.clipStart + 0.5) cur.clipEnd = Math.min(cur.duration, cur.clipStart + 0.5);
    if (cur.clipEnd - cur.clipStart > maxClip) cur.clipEnd = cur.clipStart + maxClip;
    playPos = cur.clipStart;
    if (mediaEl) mediaEl.currentTime = cur.clipStart;
  }
  function setEnd(v: number) {
    if (!cur) return;
    cur.clipEnd = Math.max(v, Math.min(cur.duration, cur.clipStart + 0.5));
    if (cur.clipEnd - cur.clipStart > maxClip) cur.clipStart = cur.clipEnd - maxClip;
    playPos = Math.max(cur.clipStart, cur.clipEnd - 2);
    if (mediaEl) mediaEl.currentTime = playPos;
  }
  function onWindowDrag(e: PointerEvent) {
    if (!cur || !trackEl || cur.duration <= 0) return;
    const item = cur;
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const rect = trackEl.getBoundingClientRect();
    const x0 = e.clientX;
    const s0 = item.clipStart;
    const len = Math.max(0, item.clipEnd - item.clipStart);
    const move = (ev: PointerEvent) => {
      const ds = ((ev.clientX - x0) / Math.max(1, rect.width)) * item.duration;
      const next = Math.max(0, Math.min(item.duration - len, s0 + ds));
      item.clipStart = round(next);
      item.clipEnd = round(next + len);
      playPos = item.clipStart;
      if (mediaEl) mediaEl.currentTime = item.clipStart;
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  }
  function onWindowKey(e: KeyboardEvent) {
    if (!cur || cur.duration <= 0) return;
    const step = e.key === 'ArrowRight' ? 0.5 : e.key === 'ArrowLeft' ? -0.5 : 0;
    if (!step) return;
    e.preventDefault();
    const len = Math.max(0, cur.clipEnd - cur.clipStart);
    const next = Math.max(0, Math.min(cur.duration - len, cur.clipStart + step));
    cur.clipStart = round(next);
    cur.clipEnd = round(next + len);
    playPos = cur.clipStart;
    if (mediaEl) mediaEl.currentTime = cur.clipStart;
  }
  function playClip() {
    if (!mediaEl || !cur) return;
    if (playing) { mediaEl.pause(); return; }
    mediaEl.currentTime = cur.clipStart;
    mediaEl.play().catch(() => {});
  }
  function onTime() {
    if (!mediaEl || !cur) return;
    playPos = mediaEl.currentTime;
    if (cur.playableHere && mediaEl.currentTime >= cur.clipEnd) mediaEl.pause();
  }

  function onElegir(c: CancionElegida) {
    if (!title.trim() || title === tituloPuesto) title = tituloPuesto = tituloBola(c.cancion);
  }

  async function uploadEntry(entry: BatchItem, prefix: string): Promise<NewItem> {
    const item: NewItem = {
      kind: entry.kind,
      title: entry.title.trim(),
      text_content: null,
      storage_path: null,
      thumb_path: null,
      mime: null,
      size_bytes: null,
      duration_s: null,
      clip_start: null,
      clip_end: null,
      uploader_name: name.trim() || null,
    };
    if (entry.kind === 'image') {
      status = `${prefix}Preparando imagen…`;
      const img = await processImage(entry.file);
      if (img.main.size > MAX_FILE_BYTES) throw new Error('La imagen es demasiado grande.');
      status = `${prefix}Subiendo imagen…`;
      item.storage_path = await backend.uploadMedia(img.main, img.mainExt, img.mainMime);
      item.thumb_path = await backend.uploadMedia(img.thumb, 'jpg', 'image/jpeg');
      item.mime = img.mainMime;
      item.size_bytes = img.main.size;
    } else {
      const { mime, ext } = normalizeMime(entry.file)!;
      const len = Math.max(0, entry.clipEnd - entry.clipStart);
      if (entry.kind === 'video' && entry.playableHere && entry.previewUrl) {
        status = `${prefix}Creando miniatura…`;
        try {
          const th = await videoThumbnail(entry.previewUrl, entry.clipStart + Math.min(0.5, len / 2));
          item.thumb_path = await backend.uploadMedia(th, 'jpg', 'image/jpeg');
        } catch { /* sin miniatura: se usará un icono */ }
      }
      status = `${prefix}Subiendo ${entry.kind === 'video' ? 'vídeo' : 'audio'} (${formatBytes(entry.file.size)})…`;
      item.storage_path = await backend.uploadMedia(entry.file, ext, mime);
      item.mime = mime;
      item.size_bytes = entry.file.size;
      if (entry.playableHere && entry.duration > 0) {
        item.duration_s = entry.duration;
        const cs = round(entry.clipStart), ce = round(entry.clipEnd);
        if (ce > cs) { item.clip_start = cs; item.clip_end = ce; }
      }
    }
    status = `${prefix}Registrando…`;
    await backend.submitItem(slug, code.trim(), item);
    return item;
  }

  async function submit(e: Event) {
    e.preventDefault();
    error = '';
    if (!ctx) return;

    if (mode === 'file') {
      if (!queue.length) { error = 'Elige al menos un fichero.'; return; }
      const missingIdx = queue.findIndex((x) => !x.title.trim());
      if (missingIdx >= 0) {
        selectIdx(missingIdx);
        error = queue.length === 1
          ? 'Escribe un título corto.'
          : `Falta el título en el fichero ${missingIdx + 1} de ${queue.length}.`;
        titleInput?.focus();
        return;
      }
      busy = true;
      mediaEl?.pause();
      writeStorage('bingo:uploader', name.trim());
      const snapshot = [...queue];
      const total = snapshot.length;
      let done = 0;
      let failed = 0;
      let lastErr = '';
      batchProgress = total > 1 ? { done: 0, total } : null;

      for (const entry of snapshot) {
        const prefix = total > 1 ? `(${done + 1}/${total}) ` : '';
        entry.state = 'uploading';
        entry.err = undefined;
        try {
          const item = await uploadEntry(entry, prefix);
          sent = [{ title: item.title, kind: item.kind }, ...sent];
          writeStorage(sentKey, JSON.stringify(sent));
          const pos = queue.findIndex((x) => x.id === entry.id);
          if (pos >= 0) {
            revokeEntry(queue[pos]);
            queue.splice(pos, 1);
          }
          done++;
          if (batchProgress) batchProgress = { done, total };
          // Pausa mínima entre ficheros del lote para dejar respirar al GC y la red móvil.
          if (total > 1 && done < total) await new Promise((r) => setTimeout(r, 60));
        } catch (err) {
          failed++;
          lastErr = err instanceof BackendError || err instanceof Error ? err.message : String(err);
          entry.state = 'error';
          entry.err = lastErr;
        }
      }

      activeIdx = Math.min(activeIdx, Math.max(0, queue.length - 1));
      status = '';
      batchProgress = null;
      busy = false;
      if (done > 0) {
        burst(total > 1 ? 0.85 : 0.6);
        showToast(
          done === 1 ? '¡Recuerdo enviado! Queda pendiente de aprobación.' : `¡${done} recuerdos enviados! Quedan pendientes de aprobación.`,
          { tone: 'ok' },
        );
      }
      if (failed > 0) {
        error = done > 0
          ? `Se enviaron ${done} de ${total}. ${failed} quedaron pendientes para reintentar (${lastErr}).`
          : lastErr;
      }
      return;
    }

    if (!title.trim()) { error = 'Escribe un título corto.'; return; }
    if (mode === 'text' && !text.trim()) { error = 'Escribe el texto.'; return; }
    if (mode === 'song' && !elegida) { error = 'Elige una canción.'; return; }
    busy = true;
    writeStorage('bingo:uploader', name.trim());
    try {
      const item: NewItem = {
        kind: mode === 'text' ? 'text' : 'audio',
        title: title.trim(),
        text_content: mode === 'text' ? text.trim() : null,
        storage_path: null,
        thumb_path: null,
        mime: null,
        size_bytes: null,
        duration_s: null,
        clip_start: null,
        clip_end: null,
        uploader_name: name.trim() || null,
      };
      if (mode === 'song' && elegida) {
        item.deezer_id = elegida.cancion.id;
        item.duration_s = round(elegida.duracion);
        item.clip_start = elegida.inicio;
        item.clip_end = elegida.fin;
      }
      status = 'Registrando…';
      await backend.submitItem(slug, code.trim(), item);
      sent = [{ title: item.title, kind: item.kind }, ...sent];
      writeStorage(sentKey, JSON.stringify(sent));
      title = ''; text = ''; elegida = null; tituloPuesto = '';
      status = '';
      burst(0.6);
      showToast('¡Recuerdo enviado! Queda pendiente de aprobación.', { tone: 'ok' });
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
    <header class="uhead">
      <span class="eyebrow">Recogida de recuerdos</span>
      <h1>{ctx.event_name}</h1>
    </header>
    {#if !ctx.uploads_open}
      <p class="warn">La recogida de contenido está cerrada.</p>
    {:else}
      <p class="hint">Sube fotos, vídeos, audios{ctx.songs ? ', canciones' : ''} o frases — puedes seleccionar varios a la vez de tu galería. Cuando salga su bola sonará en la pantalla grande y el título se revelará al final.</p>
      <form class="card-panel" onsubmit={submit}>
        <label for="name">Tu nombre (opcional)</label>
        <input id="name" bind:value={name} maxlength="40" placeholder="Para que sepan quién lo subió al revelarse" autocomplete="given-name" />

        <div class="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'file'} class:secondary={mode !== 'file'} onclick={() => switchMode('file')}>📎 Foto, vídeo o audio</button>
          {#if ctx.songs}<button type="button" role="tab" aria-selected={mode === 'song'} class:secondary={mode !== 'song'} onclick={() => switchMode('song')}>🎵 Canción</button>{/if}
          <button type="button" role="tab" aria-selected={mode === 'text'} class:secondary={mode !== 'text'} onclick={() => switchMode('text')}>💬 Texto</button>
        </div>

        {#if mode === 'file'}
          <label
            class="dropzone"
            class:dragging
            class:hasfile={queue.length > 0}
            ondragover={(e) => { e.preventDefault(); dragging = true; }}
            ondragleave={() => (dragging = false)}
            ondrop={onDrop}
          >
            <input bind:this={fileInput} type="file" accept={ACCEPT} multiple onchange={onFile} disabled={busy} aria-label="Fichero" />
            <span class="dz-icon" aria-hidden="true">{queue.length ? '➕' : '✨'}</span>
            <strong>{queue.length ? `Añadir más fotos, vídeos o audios (${queue.length} en cola)` : 'Toca para elegir uno o varios ficheros'}</strong>
            <span class="hint">{queue.length ? `Puedes seguir añadiendo hasta ${MAX_BATCH_FILES} por lote` : `Foto, vídeo o audio · selección múltiple · máx. ${formatBytes(MAX_FILE_BYTES)} cada uno`}</span>
          </label>

          {#if queue.length > 1}
            <div class="batch-bar">
              <div class="strip" role="listbox" aria-label="Ficheros del lote">
                {#each queue as item, i (item.id)}
                  <div class="sthumb" class:active={i === safeIdx} class:err={item.state === 'error'}>
                    <button type="button" class="spick" onclick={() => selectIdx(i)} aria-selected={i === safeIdx} role="option">
                      {#if item.kind === 'image'}
                        {#if item.stripUrl}
                          <img src={item.stripUrl} alt="" decoding="async" />
                        {:else}
                          <span class="sico" aria-hidden="true">🖼️</span>
                        {/if}
                      {:else}
                        <span class="sico" aria-hidden="true">{kindLabel[item.kind]}</span>
                      {/if}
                      <span class="sbadge" class:ok={!!item.title.trim()} aria-hidden="true">
                        {item.state === 'uploading' ? '⏳' : item.state === 'error' ? '!' : item.title.trim() ? '✓' : i + 1}
                      </span>
                    </button>
                    <button type="button" class="sdel" disabled={busy} onclick={() => removeAt(i)} aria-label={`Quitar ${item.file.name}`}>✕</button>
                  </div>
                {/each}
              </div>

              {#if missingTitles > 1}
                <div class="quick-fill">
                  <input bind:value={batchBaseTitle} maxlength="54" placeholder="Título rápido para los vacíos (ej.: Viaje a Lisboa)" aria-label="Título común para los vacíos" />
                  <button type="button" class="secondary small" disabled={busy || !batchBaseTitle.trim()} onclick={applyBaseTitle}>Aplicar a {missingTitles}</button>
                </div>
              {/if}
            </div>
          {/if}

          {#if cur}
            <div class="active-head">
              <span class="hint grow">
                {#if queue.length > 1}<strong>{safeIdx + 1} / {queue.length}</strong> · {/if}{cur.file.name} · {formatBytes(cur.file.size)}{cur.duration ? ` · ${formatSeconds(cur.duration)}` : ''}
              </span>
              {#if queue.length > 1}
                <button type="button" class="secondary small" disabled={busy || safeIdx <= 0} onclick={() => selectIdx(safeIdx - 1)} aria-label="Anterior">←</button>
                <button type="button" class="secondary small" disabled={busy || safeIdx >= queue.length - 1} onclick={() => selectIdx(safeIdx + 1)} aria-label="Siguiente">→</button>
              {/if}
              <button type="button" class="secondary small" disabled={busy} onclick={() => removeAt(safeIdx)} aria-label="Quitar este fichero">✕</button>
            </div>
            {#if cur.err}<p class="error">{cur.err}</p>{/if}

            {#key cur.id}
              <div class="preview">
                {#if cur.kind === 'image'}
                  <img src={cur.previewUrl} alt="Vista previa" />
                {:else if cur.kind === 'video'}
                  <!-- svelte-ignore a11y_media_has_caption -->
                  <video bind:this={mediaEl} src={cur.previewUrl} playsinline controls ontimeupdate={onTime} onplay={() => (playing = true)} onpause={() => (playing = false)}></video>
                {:else}
                  <audio bind:this={mediaEl} src={cur.previewUrl} controls ontimeupdate={onTime} onplay={() => (playing = true)} onpause={() => (playing = false)}></audio>
                {/if}
              </div>
            {/key}

            {#if (cur.kind === 'video' || cur.kind === 'audio') && cur.playableHere && cur.duration > 0}
              <fieldset class="clip">
                <legend>Recorte (máx. {maxClip} s) — se reproducirá solo este tramo</legend>
                <div class="vtrack" bind:this={trackEl}>
                  <div
                    class="vwin"
                    role="slider"
                    tabindex="0"
                    aria-label="Mover tramo seleccionado"
                    aria-valuemin={0}
                    aria-valuemax={Math.max(0, round(cur.duration - clipLen))}
                    aria-valuenow={round(cur.clipStart)}
                    style="left:{winLeft}%; width:{winWidth}%"
                    onpointerdown={onWindowDrag}
                    onkeydown={onWindowKey}
                    title="Arrastra para mover el tramo"
                  ></div>
                  <div class="vhead" style="left:{headLeft}%"></div>
                </div>
                <div class="clip-grid">
                  <div>
                    <label for="cs">Inicio: {cur.clipStart.toFixed(1)} s</label>
                    <input id="cs" type="range" min="0" max={cur.duration} step="0.1" value={cur.clipStart} oninput={(e) => setStart(+e.currentTarget.value)} />
                  </div>
                  <div>
                    <label for="ce">Fin: {cur.clipEnd.toFixed(1)} s</label>
                    <input id="ce" type="range" min="0" max={cur.duration} step="0.1" value={cur.clipEnd} oninput={(e) => setEnd(+e.currentTarget.value)} />
                  </div>
                </div>
                <div class="row" style="margin-top:.55rem">
                  <span class="chip">Duración: {clipLen.toFixed(1)} s</span>
                  <button type="button" class="secondary small" onclick={playClip}>{playing ? '❚❚ Parar' : '▶ Probar recorte'}</button>
                </div>
              </fieldset>
            {:else if !cur.playableHere}
              <p class="warn">Este navegador no puede reproducir el fichero, así que no se puede recortar aquí. Se subirá entero y el organizador comprobará si funciona (en iPhone: Ajustes › Cámara › Formatos › «Más compatible»).</p>
            {/if}
          {/if}
        {:else if mode === 'song'}
          <BuscadorCanciones max={maxClip} bind:elegida {onElegir} />
        {:else}
          <label for="txt">Texto (máx. 280)</label>
          <textarea id="txt" bind:value={text} maxlength="280" rows="4" placeholder="Escribe una frase, anécdota o pregunta que todos puedan adivinar…"></textarea>
          <p class="hint charcount">{text.length} / 280</p>
        {/if}

        <label for="title">
          {mode === 'file' && queue.length > 1 ? `Título corto de esta bola (${safeIdx + 1} de ${queue.length})` : 'Título corto de la bola'}
        </label>
        {#if mode === 'file' && cur}
          <input id="title" bind:this={titleInput} bind:value={cur.title} maxlength="60" placeholder="Ej.: El baile del tío Paco" required={queue.length === 1} />
          {#if !cur.title}
            <div class="prompts" aria-label="Ideas de título">
              {#each PROMPTS as p (p)}
                <button type="button" class="prompt-chip" onclick={() => { if (cur) cur.title = p; }}>{p}</button>
              {/each}
            </div>
          {/if}
        {:else}
          <input id="title" bind:this={titleInput} bind:value={title} maxlength="60" placeholder="Ej.: El baile del tío Paco" required />
          {#if !title && mode !== 'song'}
            <div class="prompts" aria-label="Ideas de título">
              {#each PROMPTS as p (p)}
                <button type="button" class="prompt-chip" onclick={() => (title = p)}>{p}</button>
              {/each}
            </div>
          {/if}
        {/if}
        {#if mode === 'song'}<p class="hint titulo-cancion">Se verá en la pantalla al desvelar la bola, junto con la portada.</p>{/if}

        {#if error}<p class="error">{error}</p>{/if}
        {#if batchProgress}
          <div class="bprog" aria-label="Progreso del lote">
            <div style="width:{(batchProgress.done / batchProgress.total) * 100}%"></div>
          </div>
        {/if}
        {#if status}<p class="ok">{status}</p>{/if}
        <div class="row actions">
          {#if mode === 'file' && queue.length > 1}
            <button type="button" class="secondary small" disabled={busy} onclick={clearQueue}>Vaciar lote</button>
            <span class="grow"></span>
          {/if}
          <button type="submit" disabled={busy}>
            {#if busy}Enviando…{:else if mode === 'file' && queue.length > 1}Enviar {queue.length} recuerdos{:else}Enviar{/if}
          </button>
        </div>
      </form>
    {/if}

    {#if sent.length}
      <section class="card-panel sent">
        <h3>Tus envíos ({sent.length})</h3>
        <p class="hint">Quedan pendientes de aprobación por el organizador.</p>
        <ul class="sent-list">{#each sent as s, i (i)}<li><span class="sk">{kindLabel[s.kind]}</span><span>{s.title}</span></li>{/each}</ul>
      </section>
    {/if}
  {/if}
</main>

<style>
  .uhead { display: grid; gap: .35rem; margin-bottom: .35rem; }
  .eyebrow {
    justify-self: start; font-size: .75rem; letter-spacing: .14em; text-transform: uppercase; font-weight: 600;
    color: var(--gold-2); padding: .22em .8em; border-radius: 999px;
    background: rgba(247, 201, 72, .12); border: 1px solid var(--border-gold);
  }
  .tabs { display: flex; gap: .45rem; margin: 1.15rem 0 .85rem; flex-wrap: wrap; }
  .dropzone {
    position: relative; display: grid; justify-items: center; gap: .25rem; text-align: center;
    padding: 1.35rem 1rem; margin: 0; border-radius: 16px; cursor: pointer;
    border: 1.5px dashed rgba(247, 201, 72, .45);
    background: rgba(247, 201, 72, .05);
    transition: border-color .2s, background .2s, transform .15s;
  }
  .dropzone:hover, .dropzone.dragging { border-color: var(--gold); background: rgba(247, 201, 72, .13); }
  .dropzone.hasfile { border-style: solid; border-color: var(--border); background: rgba(255, 248, 234, .04); padding: .78rem 1rem; }
  .dropzone input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
  .dz-icon { font-size: 1.6rem; line-height: 1; }
  .dropzone strong { font-size: .95rem; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  .batch-bar { display: grid; gap: .6rem; margin-top: .8rem; }
  .strip {
    display: flex; gap: .5rem; overflow-x: auto; padding: .25rem .1rem .35rem;
    scroll-snap-type: x proximity;
  }
  .sthumb {
    position: relative; flex: none; width: 68px; height: 68px; border-radius: 12px;
    border: 2px solid var(--border); background: rgba(0, 0, 0, .45); scroll-snap-align: start;
    transition: border-color .18s, transform .15s;
  }
  .sthumb.active { border-color: var(--gold); box-shadow: 0 0 0 2px rgba(247, 201, 72, .28); transform: translateY(-2px); }
  .sthumb.err { border-color: var(--red); }
  .spick {
    all: unset; position: relative; width: 100%; height: 100%; border-radius: 10px; overflow: hidden;
    display: grid; place-items: center; cursor: pointer;
  }
  .spick:focus-visible { outline: 2px solid var(--cyan); outline-offset: 2px; }
  .spick img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .sico { font-size: 1.6rem; }
  .sbadge {
    position: absolute; left: 4px; bottom: 4px; min-width: 20px; height: 20px; padding: 0 4px;
    border-radius: 999px; display: grid; place-items: center; font-size: .72rem; font-weight: 700;
    background: rgba(12, 5, 28, .85); color: var(--gold-2); border: 1px solid rgba(255, 255, 255, .2);
  }
  .sbadge.ok { background: var(--green); color: #0b2615; border-color: transparent; }
  .sdel {
    position: absolute; top: -6px; right: -6px; width: 22px; height: 22px; padding: 0;
    justify-content: center; font-size: .7rem; border-radius: 50%;
    background: rgba(18, 8, 36, .95); color: var(--text); border: 1px solid var(--border); box-shadow: none;
  }
  .sdel:hover { background: var(--red); color: #2b0006; transform: none; }
  .quick-fill { display: flex; gap: .45rem; align-items: center; }
  .quick-fill input { padding: .46em .75em; font-size: .88rem; }
  .quick-fill button { flex: none; }

  .active-head { display: flex; align-items: center; gap: .4rem; margin-top: .75rem; }
  .active-head .grow { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  .preview { margin-top: .45rem; border-radius: 14px; overflow: hidden; background: #000; border: 1px solid var(--border); }
  .preview img, .preview video { display: block; width: 100%; max-height: 46vh; object-fit: contain; }
  .preview audio { width: 100%; display: block; }

  .clip { border: 1px solid var(--border); border-radius: 14px; margin-top: .85rem; padding: .75rem .9rem .9rem; background: rgba(0, 0, 0, .2); }
  .clip legend { font-weight: 600; color: var(--gold-2); padding: 0 .35rem; font-size: .9rem; }
  .vtrack {
    position: relative; height: 34px; border-radius: 10px; background: rgba(255, 255, 255, .07);
    border: 1px solid rgba(255, 255, 255, .1); overflow: hidden; margin: .35rem 0 .75rem;
  }
  .vwin {
    position: absolute; top: 0; bottom: 0; border-radius: 9px; cursor: grab; touch-action: none;
    background: linear-gradient(90deg, rgba(247, 201, 72, .35), rgba(255, 79, 163, .3));
    border: 2px solid var(--gold);
  }
  .vwin:active { cursor: grabbing; }
  .vhead { position: absolute; top: 0; bottom: 0; width: 2.5px; margin-left: -1px; background: #fff; box-shadow: 0 0 8px var(--pink); pointer-events: none; }
  .clip-grid { display: grid; grid-template-columns: 1fr 1fr; gap: .75rem; }
  .clip-grid label { margin: 0 0 .25rem; font-size: .84rem; font-variant-numeric: tabular-nums; }
  .clip input[type='range'] { padding: 0; accent-color: var(--gold); }
  .charcount { margin: .25rem 0 0; text-align: right; font-size: .8rem; font-variant-numeric: tabular-nums; }
  .prompts { display: flex; flex-wrap: wrap; gap: .35rem; margin-top: .5rem; }
  .prompt-chip {
    padding: .25em .7em; font-size: .78rem; font-weight: 500; border-radius: 999px;
    background: rgba(255, 248, 234, .06); color: var(--text-dim); border: 1px solid var(--border); box-shadow: none;
  }
  .prompt-chip:hover { color: var(--gold-2); border-color: var(--border-gold); transform: none; }
  .titulo-cancion { margin: .4rem 0 0; }
  .bprog { height: 8px; border-radius: 999px; background: var(--surface-strong); overflow: hidden; margin-top: .8rem; }
  .bprog div { height: 100%; background: linear-gradient(90deg, var(--gold), var(--pink)); transition: width .25s var(--ease-out); }
  .actions { justify-content: flex-end; margin-top: 1rem; }
  .sent { margin-top: 1.2rem; }
  .sent-list { list-style: none; margin: .5rem 0 0; padding: 0; display: grid; gap: .4rem; }
  .sent-list li {
    display: flex; align-items: center; gap: .6rem; padding: .5rem .75rem; border-radius: 10px;
    background: rgba(255, 248, 234, .05); border: 1px solid rgba(255, 248, 234, .08);
  }
  .sk { font-size: 1.1rem; }
  @media (max-width: 460px) { .clip-grid { grid-template-columns: 1fr; } .quick-fill { flex-direction: column; align-items: stretch; } }
</style>
