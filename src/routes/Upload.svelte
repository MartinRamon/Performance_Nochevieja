<script lang="ts">
  import { backend, BackendError, MAX_FILE_BYTES } from '../lib/backend';
  import { ACCEPT, formatBytes, formatSeconds, kindOf, normalizeMime, probeDuration, processImage, videoThumbnail } from '../lib/media';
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
  let playPos = $state(0);
  let playing = $state(false);
  let dragging = $state(false);
  let title = $state('');
  let text = $state('');
  let busy = $state(false);
  let status = $state('');
  let error = $state('');
  const sentKey = $derived(`bingo:sent:${slug}`);
  let sent = $state<{ title: string; kind: string }[]>([]);
  let mediaEl = $state<HTMLMediaElement | null>(null);
  let fileInput = $state<HTMLInputElement | null>(null);
  let trackEl = $state<HTMLElement | null>(null);
  let fileSeq = 0;

  const maxClip = $derived(ctx?.max_clip_seconds ?? 20);
  const clipLen = $derived(Math.max(0, clipEnd - clipStart));
  const winLeft = $derived(duration > 0 ? (clipStart / duration) * 100 : 0);
  const winWidth = $derived(duration > 0 ? Math.max(2, (clipLen / duration) * 100) : 100);
  const headLeft = $derived(duration > 0 ? Math.min(100, Math.max(0, (playPos / duration) * 100)) : 0);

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
    file = null; kind = null; previewUrl = null; duration = 0; clipStart = 0; clipEnd = 0; playPos = 0; playing = false; playableHere = true;
    if (fileInput) fileInput.value = '';
  }

  async function acceptFile(f: File | undefined) {
    error = '';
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
        playPos = 0;
      } catch {
        if (seq !== fileSeq) return;
        playableHere = false;
      }
    }
  }

  function onFile(e: Event) {
    acceptFile((e.target as HTMLInputElement).files?.[0]);
  }
  function onDrop(e: DragEvent) {
    e.preventDefault();
    dragging = false;
    acceptFile(e.dataTransfer?.files?.[0]);
  }

  function setStart(v: number) {
    clipStart = Math.min(v, Math.max(0, duration - 0.5));
    if (clipEnd <= clipStart + 0.5) clipEnd = Math.min(duration, clipStart + 0.5);
    if (clipEnd - clipStart > maxClip) clipEnd = clipStart + maxClip;
    playPos = clipStart;
    if (mediaEl) mediaEl.currentTime = clipStart;
  }
  function setEnd(v: number) {
    clipEnd = Math.max(v, Math.min(duration, clipStart + 0.5));
    if (clipEnd - clipStart > maxClip) clipStart = clipEnd - maxClip;
    playPos = Math.max(clipStart, clipEnd - 2);
    if (mediaEl) mediaEl.currentTime = playPos;
  }
  function onWindowDrag(e: PointerEvent) {
    if (!trackEl || duration <= 0) return;
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const rect = trackEl.getBoundingClientRect();
    const x0 = e.clientX;
    const s0 = clipStart;
    const len = clipLen;
    const move = (ev: PointerEvent) => {
      const ds = ((ev.clientX - x0) / Math.max(1, rect.width)) * duration;
      const next = Math.max(0, Math.min(duration - len, s0 + ds));
      clipStart = round(next);
      clipEnd = round(next + len);
      playPos = clipStart;
      if (mediaEl) mediaEl.currentTime = clipStart;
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
    if (duration <= 0) return;
    const step = e.key === 'ArrowRight' ? 0.5 : e.key === 'ArrowLeft' ? -0.5 : 0;
    if (!step) return;
    e.preventDefault();
    const len = clipLen;
    const next = Math.max(0, Math.min(duration - len, clipStart + step));
    clipStart = round(next);
    clipEnd = round(next + len);
    playPos = clipStart;
    if (mediaEl) mediaEl.currentTime = clipStart;
  }
  function playClip() {
    if (!mediaEl) return;
    if (playing) { mediaEl.pause(); return; }
    mediaEl.currentTime = clipStart;
    mediaEl.play().catch(() => {});
  }
  function onTime() {
    if (!mediaEl) return;
    playPos = mediaEl.currentTime;
    if (playableHere && mediaEl.currentTime >= clipEnd) mediaEl.pause();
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
      <p class="hint">Sube una foto, un vídeo, un audio{ctx.songs ? ', una canción' : ''} o una frase. Cuando salga su bola en la fiesta sonará en la pantalla grande y el título se revelará al final.</p>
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
            class:hasfile={!!file}
            ondragover={(e) => { e.preventDefault(); dragging = true; }}
            ondragleave={() => (dragging = false)}
            ondrop={onDrop}
          >
            <input bind:this={fileInput} type="file" accept={ACCEPT} onchange={onFile} aria-label="Fichero" />
            <span class="dz-icon" aria-hidden="true">{file ? kindLabel[kind ?? 'image'] : '✨'}</span>
            <strong>{file ? file.name : 'Toca para elegir o arrastra un fichero'}</strong>
            <span class="hint">{file ? `${formatBytes(file.size)}${duration ? ` · ${formatSeconds(duration)}` : ''} · toca para cambiar` : `Foto, vídeo o audio · máx. ${formatBytes(MAX_FILE_BYTES)}`}</span>
          </label>
          {#if file && previewUrl}
            <div class="preview">
              {#if kind === 'image'}
                <img src={previewUrl} alt="Vista previa" />
              {:else if kind === 'video'}
                <!-- svelte-ignore a11y_media_has_caption -->
                <video bind:this={mediaEl} src={previewUrl} playsinline controls ontimeupdate={onTime} onplay={() => (playing = true)} onpause={() => (playing = false)}></video>
              {:else}
                <audio bind:this={mediaEl} src={previewUrl} controls ontimeupdate={onTime} onplay={() => (playing = true)} onpause={() => (playing = false)}></audio>
              {/if}
            </div>
            {#if (kind === 'video' || kind === 'audio') && playableHere && duration > 0}
              <fieldset class="clip">
                <legend>Recorte (máx. {maxClip} s) — se reproducirá solo este tramo</legend>
                <div class="vtrack" bind:this={trackEl}>
                  <div
                    class="vwin"
                    role="slider"
                    tabindex="0"
                    aria-label="Mover tramo seleccionado"
                    aria-valuemin={0}
                    aria-valuemax={Math.max(0, round(duration - clipLen))}
                    aria-valuenow={round(clipStart)}
                    style="left:{winLeft}%; width:{winWidth}%"
                    onpointerdown={onWindowDrag}
                    onkeydown={onWindowKey}
                    title="Arrastra para mover el tramo"
                  ></div>
                  <div class="vhead" style="left:{headLeft}%"></div>
                </div>
                <div class="clip-grid">
                  <div>
                    <label for="cs">Inicio: {clipStart.toFixed(1)} s</label>
                    <input id="cs" type="range" min="0" max={duration} step="0.1" value={clipStart} oninput={(e) => setStart(+e.currentTarget.value)} />
                  </div>
                  <div>
                    <label for="ce">Fin: {clipEnd.toFixed(1)} s</label>
                    <input id="ce" type="range" min="0" max={duration} step="0.1" value={clipEnd} oninput={(e) => setEnd(+e.currentTarget.value)} />
                  </div>
                </div>
                <div class="row" style="margin-top:.55rem">
                  <span class="chip">Duración: {clipLen.toFixed(1)} s</span>
                  <button type="button" class="secondary small" onclick={playClip}>{playing ? '❚❚ Parar' : '▶ Probar recorte'}</button>
                </div>
              </fieldset>
            {:else if !playableHere}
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

        <label for="title">Título corto de la bola</label>
        <input id="title" bind:value={title} maxlength="60" placeholder="Ej.: El baile del tío Paco" required />
        {#if !title && mode !== 'song'}
          <div class="prompts" aria-label="Ideas de título">
            {#each PROMPTS as p (p)}
              <button type="button" class="prompt-chip" onclick={() => (title = p)}>{p}</button>
            {/each}
          </div>
        {/if}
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
  .dropzone.hasfile { border-style: solid; border-color: var(--border); background: rgba(255, 248, 234, .04); padding: .85rem 1rem; }
  .dropzone input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
  .dz-icon { font-size: 1.7rem; line-height: 1; }
  .dropzone strong { font-size: .96rem; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .preview { margin-top: .8rem; border-radius: 14px; overflow: hidden; background: #000; border: 1px solid var(--border); }
  .preview img, .preview video { display: block; width: 100%; max-height: 48vh; object-fit: contain; }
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
  .actions { justify-content: flex-end; margin-top: 1rem; }
  .sent { margin-top: 1.2rem; }
  .sent-list { list-style: none; margin: .5rem 0 0; padding: 0; display: grid; gap: .4rem; }
  .sent-list li {
    display: flex; align-items: center; gap: .6rem; padding: .5rem .75rem; border-radius: 10px;
    background: rgba(255, 248, 234, .05); border: 1px solid rgba(255, 248, 234, .08);
  }
  .sk { font-size: 1.1rem; }
  @media (max-width: 460px) { .clip-grid { grid-template-columns: 1fr; } }
</style>
