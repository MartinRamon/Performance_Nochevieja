<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import { flip } from 'svelte/animate';
  import { backend } from '../lib/backend';
  import { TOTAL_BALLS, checkCard, generateCards } from '../lib/cards';
  import { fireworks, burst } from '../lib/fx';
  import { drawnNumbers, loadGame, newGame, saveGame, type GameState } from '../lib/game';
  import { preloadItems, type LoadedItem } from '../lib/preload';
  import { LiveHost, type LivePhase, type LiveStatus, type SalaEvent } from '../lib/live';
  import { href } from '../lib/router.svelte';
  import type { BingoEvent, CardRow, Item } from '../lib/types';
  import Ball from '../components/Ball.svelte';
  import Drum from '../components/Drum.svelte';
  import BingoCard from '../components/BingoCard.svelte';
  import Totem from '../components/Totem.svelte';
  import { MOOD_RANK, totemDef, totemStatus } from '../lib/totems';

  let { slug }: { slug: string } = $props();

  type Phase = 'loading' | 'error' | 'ready' | 'countdown' | 'extract' | 'play' | 'reveal' | 'finished';
  let phase = $state<Phase>('loading');
  let errorMsg = $state('');
  let offlineNote = $state('');
  let event = $state<BingoEvent | null>(null);
  let loaded = $state.raw<Map<string, LoadedItem>>(new Map());
  let progress = $state({ done: 0, total: 0 });
  let g = $state<GameState | null>(null);
  let paused = $state(false);
  let needsGesture = $state(false);
  let count = $state(0);
  let tProgress = $state(0);
  let mediaEl = $state<HTMLMediaElement | null>(null);
  let cardRows = $state<CardRow[]>([]);
  let verifyOpen = $state(false);
  let verifyN = $state<number | null>(null);
  let wasPausedBeforeVerify = false;
  let celebration = $state<string | null>(null);
  let showControls = $state(true);
  let hideControlsTimer: ReturnType<typeof setTimeout> | undefined;
  // Tiempo real (opcional: la partida no depende de él)
  let live = $state.raw<LiveHost | null>(null);
  let liveStatus = $state<LiveStatus>('connecting');
  let cantos = $state<{ id: number; text: string }[]>([]);
  let cantoSeq = 0;
  // Grada: toques recibidos por cartón (cada cambio hace saltar su tótem)
  let pokes = $state<Record<number, number>>({});
  let pokeTimes: number[] = [];
  const GRADA_REFRESH_MS = 20_000;
  const MAX_TOQUES_A_LA_VEZ = 3;
  const TOQUE_MS = 1200;

  const ALL_BALLS = Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1);
  const settings = $derived(event!.settings);
  /** Contenido de cada número de bola. */
  const byBall = $derived(new Map([...loaded.values()].filter((l) => l.item.ball_number != null).map((l) => [l.item.ball_number!, l])));
  const currentBall = $derived(g && g.index > 0 ? g.order[g.index - 1] : null);
  const current = $derived(currentBall != null ? (byBall.get(currentBall) ?? null) : null);
  const drawn = $derived(drawnNumbers(g));
  const drawnSet = $derived(new Set(drawn));
  const cards = $derived(event?.card_seed && event.num_cards ? generateCards(event.num_cards, event.card_seed) : []);
  const playingFor = $derived(g && g.lineWinners.length ? 'BINGO' : 'LÍNEA');
  const isAV = $derived(!!current && (current.item.kind === 'video' || current.item.kind === 'audio') && current.playable && !!current.mediaUrl);
  const unplayable = $derived([...loaded.values()].filter((l) => !l.playable));
  /** El contenido de la bola actual no se desvela hasta el final de la reproducción. */
  const hidingCurrent = $derived(phase === 'extract' || phase === 'play' || phase === 'countdown');

  // ---------- temporizador pausable ----------
  let timer: ReturnType<typeof setTimeout> | null = null;
  let deadline = 0, remaining = 0, total = 1;
  let onDone: (() => void) | null = null;
  let raf = 0;
  function startTimer(ms: number, done: () => void) {
    clearTimer();
    total = Math.max(1, ms); remaining = ms; onDone = done; tProgress = 0;
    if (!paused) runTimer();
  }
  function runTimer() {
    deadline = performance.now() + remaining;
    timer = setTimeout(() => { const f = onDone; clearTimer(); tProgress = 1; f?.(); }, remaining);
    const loop = () => {
      if (!timer) return;
      tProgress = 1 - Math.max(0, deadline - performance.now()) / total;
      raf = requestAnimationFrame(loop);
    };
    loop();
  }
  function pauseTimer() {
    if (!timer) return;
    clearTimeout(timer); timer = null; cancelAnimationFrame(raf);
    remaining = Math.max(0, deadline - performance.now());
  }
  function resumeTimer() { if (onDone && !timer) runTimer(); }
  function clearTimer() { if (timer) clearTimeout(timer); timer = null; onDone = null; cancelAnimationFrame(raf); }

  // ---------- carga ----------
  const snapKey = $derived(`bingo:hostsnap:${slug}`);
  async function init() {
    let items: Item[];
    try {
      if (!(await backend.adminSession())) {
        phase = 'error'; errorMsg = 'Inicia sesión como organizador para abrir el bombo.'; return;
      }
      event = await backend.getEvent(slug);
      items = await backend.listItems(event.id);
      cardRows = await backend.listCards(event.id).catch(() => []);
      localStorage.setItem(snapKey, JSON.stringify({ event, items, cardRows }));
    } catch (e) {
      // Sin red: usar la última copia guardada (los medios están en caché).
      const snap = localStorage.getItem(snapKey);
      if (!snap) { phase = 'error'; errorMsg = (e as Error).message; return; }
      ({ event, items, cardRows } = JSON.parse(snap));
      offlineNote = 'Sin conexión: usando la última copia guardada del evento.';
    }
    if (!event!.frozen || !event!.card_seed) { phase = 'error'; errorMsg = 'Primero hay que generar los cartones.'; return; }
    const withContent = items!.filter((i) => i.status === 'approved' && i.ball_number != null);
    loaded = await preloadItems(backend, withContent, (done, t) => (progress = { done, total: t }));
    g = loadGame(slug, event!.card_seed!);
    phase = 'ready';
    startLive();
  }

  // ---------- tiempo real ----------
  function startLive() {
    const h = new LiveHost(backend.openLive(slug, 'host'));
    h.onStatus((s) => (liveStatus = s));
    h.onEvent(onSala);
    live = h;
  }
  const livePhase = $derived<LivePhase>(
    phase === 'finished' ? 'finished' : g && (g.index > 0 || ['countdown', 'extract', 'play', 'reveal'].includes(phase)) ? 'playing' : 'ready');
  // Estado completo que se publica a los móviles (solo números: el contenido no se desvela).
  const liveSnapshot = $derived(event?.card_seed ? {
    seed: event.card_seed, game: g?.startedAt ?? '', drawn: [...drawn],
    line: g ? [...g.lineWinners] : [], bingo: g ? [...g.bingoWinners] : [], phase: livePhase,
  } : null);
  $effect(() => { if (live && liveSnapshot) live.publish(liveSnapshot); });

  function refreshCards() {
    if (event) backend.listCards(event.id).then((r) => (cardRows = r)).catch(() => {});
  }
  function onSala(e: SalaEvent) {
    if (e.t === 'toque') { onToque(e.card); return; }
    if (e.t !== 'canto') return;
    let who = cardRows.find((r) => r.number === e.card)?.player_name;
    if (who === undefined) refreshCards();
    const id = ++cantoSeq;
    const text = `📣 Cartón nº ${e.card}${who ? ` · ${who}` : ''} canta ${e.kind === 'linea' ? '¡LÍNEA!' : '¡BINGO!'}`;
    cantos = [...cantos.slice(-2), { id, text }];
    setTimeout(() => (cantos = cantos.filter((c) => c.id !== id)), 10_000);
    // §6.1: con la partida en marcha, pausa y abre la comprobación con ese cartón.
    // Si ya hay una comprobación abierta no se cambia de cartón: queda el aviso.
    if (!verifyOpen && ['countdown', 'extract', 'play', 'reveal'].includes(phase) && e.card >= 1 && e.card <= cards.length) {
      openVerify(e.card);
    }
  }
  function onToque(n: number) {
    if (!grada.some((t) => t.number === n)) { refreshCards(); return; }
    // Como mucho 3 tótems saltando a la vez: el resto se descarta (el móvil ya limita a 1 cada 8 s).
    const t = Date.now();
    pokeTimes = pokeTimes.filter((x) => t - x < TOQUE_MS);
    if (pokeTimes.length >= MAX_TOQUES_A_LA_VEZ) return;
    pokeTimes.push(t);
    pokes[n] = (pokes[n] ?? 0) + 1;
  }

  // ---------- grada ----------
  /** Tótems de los cartones asignados (digitales e impresos), con su estado calculado aquí. */
  const grada = $derived.by(() => {
    if (!cards.length) return [];
    const lineW = g?.lineWinners ?? [], bingoW = g?.bingoWinners ?? [];
    return cardRows
      .filter((r) => totemDef(r.totem) && r.number >= 1 && r.number <= cards.length)
      .map((r) => ({
        number: r.number,
        totem: r.totem!,
        name: shortName(r.player_name) ?? `nº ${r.number}`,
        status: totemStatus(cards[r.number - 1].grid, drawn, lineW.length > 0, {
          line: lineW.includes(r.number), bingo: bingoW.includes(r.number),
        }),
      }))
      .sort((a, b) => MOOD_RANK[a.status.mood] - MOOD_RANK[b.status.mood] || a.number - b.number);
  });
  function shortName(name: string | null) {
    const first = name?.trim().split(/\s+/)[0];
    return first ? (first.length > 10 ? `${first.slice(0, 9)}…` : first) : null;
  }
  // Con muchos jugadores, tótems más pequeños para que la grada quepa en la columna (≈48 px con 40, §5.4).
  const gradaSize = $derived(grada.length <= 12 ? 52 : grada.length <= 24 ? 44 : 38);
  // Con la grada llena, menos historial para que todo quepa en la columna.
  const history = $derived(drawn.slice().reverse().slice(0, grada.length > 24 ? 3 : grada.length > 12 ? 4 : 8));
  const gradaCerca = $derived(grada.filter((t) => t.status.mood === 'cerca').length);

  // ---------- flujo de la partida ----------
  // cuenta atrás → extracción (se canta el número: es cuando se marca) →
  //   con contenido: reproducción → revelado del título;  sin contenido: solo el número.
  async function begin() {
    if (!g) { g = newGame(slug, event!.card_seed!); persist(); }
    try { await (navigator as any).wakeLock?.request('screen'); } catch { /* opcional */ }
    if (g.bingoWinners.length || g.index >= g.order.length) { phase = 'finished'; return; }
    nextBall();
  }
  function persist() { if (g) saveGame($state.snapshot(g) as GameState); }

  function nextBall() {
    if (!g) return;
    if (g.index >= g.order.length) { phase = 'finished'; return; }
    phase = 'countdown';
    const n = settings.countdownSeconds;
    if (n <= 0) { extract(); return; }
    count = n;
    const step = () => { if (count <= 1) { extract(); return; } count--; startTimer(1000, step); };
    startTimer(1000, step);
  }
  function extract() {
    g!.index++;
    persist();
    phase = 'extract';
    burst(0.3);
    startTimer(current ? 2600 : 1800, afterExtract);
  }
  function afterExtract() {
    if (current) play();
    else showNumberOnly();
  }
  function showNumberOnly() {
    clearTimer();
    phase = 'reveal';
    scheduleNext(settings.numberSeconds);
  }
  function scheduleNext(secs: number) {
    if (g!.index >= g!.order.length) startTimer(secs * 1000, () => (phase = 'finished'));
    else if (settings.autoAdvance) startTimer(secs * 1000, nextBall);
  }
  async function play() {
    phase = 'play';
    const li = current;
    if (!li) { showNumberOnly(); return; }
    if (isAV) {
      clearTimer();
      await tick();
      startMedia();
    } else {
      const secs = li.item.kind === 'text' ? settings.textSeconds : settings.imageSeconds;
      startTimer(secs * 1000, reveal);
    }
  }
  function clipBounds(it: Item, el: HTMLMediaElement) {
    const start = it.clip_start ?? 0;
    const dur = Number.isFinite(el.duration) ? el.duration : start + settings.maxClipSeconds;
    const end = Math.min(it.clip_end ?? start + settings.maxClipSeconds, start + settings.maxClipSeconds, dur);
    return { start, end };
  }
  function startMedia() {
    if (!mediaEl || !current) return;
    const el = mediaEl;
    const go = () => {
      el.currentTime = clipBounds(current!.item, el).start;
      if (!paused) el.play().catch(() => { needsGesture = true; paused = true; });
    };
    if (el.readyState >= 1) go(); else el.addEventListener('loadedmetadata', go, { once: true });
  }
  function onMediaTime() {
    if (!mediaEl || !current || phase !== 'play') return;
    const { start, end } = clipBounds(current.item, mediaEl);
    tProgress = Math.min(1, (mediaEl.currentTime - start) / Math.max(0.1, end - start));
    if (mediaEl.currentTime >= end) reveal();
  }
  function reveal() {
    if (phase !== 'play' || !g || !current) return;
    clearTimer();
    mediaEl?.pause();
    phase = 'reveal';
    burst(0.35);
    scheduleNext(settings.revealSeconds);
  }
  function replay() {
    if (!current || !(phase === 'reveal' || phase === 'play' || phase === 'finished')) return;
    clearTimer();
    play();
  }
  function skip() {
    if (verifyOpen) return;
    if (paused) togglePause();
    if (phase === 'ready') begin();
    else if (phase === 'countdown') { clearTimer(); extract(); }
    else if (phase === 'extract') { clearTimer(); afterExtract(); }
    else if (phase === 'play') reveal();
    else if (phase === 'reveal') { clearTimer(); nextBall(); }
  }
  function togglePause() {
    if (!['countdown', 'extract', 'play', 'reveal'].includes(phase)) return;
    paused = !paused;
    if (paused) { pauseTimer(); mediaEl?.pause(); }
    else {
      needsGesture = false;
      resumeTimer();
      if (phase === 'play' && isAV) mediaEl?.play().catch(() => { needsGesture = true; paused = true; });
    }
  }

  // ---------- verificación ----------
  function openVerify(n: number | null = null) {
    if (!g) return;
    wasPausedBeforeVerify = paused;
    if (!paused) togglePause();
    verifyOpen = true; verifyN = n;
    refreshCards();
  }
  function closeVerify() {
    verifyOpen = false;
    if (!wasPausedBeforeVerify && paused) togglePause();
  }
  const vCard = $derived(verifyN && verifyN >= 1 && verifyN <= cards.length ? cards[verifyN - 1] : null);
  const vCheck = $derived(vCard ? checkCard(vCard, drawnSet) : null);
  const vRow = $derived(verifyN ? cardRows.find((r) => r.number === verifyN) : undefined);
  const winnerNames = $derived((g?.bingoWinners ?? []).map((n) => cardRows.find((r) => r.number === n)?.player_name).filter(Boolean).join(' · '));
  const currentWinners = $derived(cards.filter((c) => { const r = checkCard(c, drawnSet); return playingFor === 'LÍNEA' ? r.line : r.bingo; }).map((c) => c.number));

  function award(kind: 'line' | 'bingo') {
    if (!g || !verifyN) return;
    const list = kind === 'line' ? g.lineWinners : g.bingoWinners;
    if (!list.includes(verifyN)) list.push(verifyN);
    persist();
    celebration = `${kind === 'line' ? '¡LÍNEA!' : '¡BINGO!'} Cartón nº ${verifyN}${vRow?.player_name ? ` · ${vRow.player_name}` : ''}`;
    fireworks(kind === 'bingo' ? 7000 : 3500);
    verifyOpen = false;
    if (kind === 'bingo') { celebration = null; clearTimer(); mediaEl?.pause(); paused = false; phase = 'finished'; }
    else setTimeout(() => { celebration = null; if (!wasPausedBeforeVerify && paused) togglePause(); }, 4000);
  }

  // ---------- teclado y controles ----------
  function onKey(e: KeyboardEvent) {
    if (e.target instanceof HTMLInputElement) { if (e.key === 'Escape') closeVerify(); return; }
    if (e.key === ' ') { e.preventDefault(); togglePause(); }
    else if (e.key === 'ArrowRight') skip();
    else if (e.key.toLowerCase() === 'r') replay();
    else if (e.key.toLowerCase() === 'v') (verifyOpen ? closeVerify() : openVerify());
    else if (e.key.toLowerCase() === 'f') fullscreen();
    else if (e.key === 'Escape' && verifyOpen) closeVerify();
  }
  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }
  function poke() {
    showControls = true;
    clearTimeout(hideControlsTimer);
    hideControlsTimer = setTimeout(() => (showControls = false), 3500);
  }

  // Nuevos jugadores y tótems cambiados aparecen en la grada sin recargar.
  const gradaTimer = setInterval(() => { if (phase !== 'loading' && phase !== 'error') refreshCards(); }, GRADA_REFRESH_MS);

  onMount(() => { init(); poke(); });
  onDestroy(() => { clearTimer(); clearTimeout(hideControlsTimer); clearInterval(gradaTimer); live?.close(); });
</script>

<svelte:window onkeydown={onKey} onmousemove={poke} />

<div class="bombo" class:paused>
  <section class="stage">
    {#if g && phase !== 'loading' && phase !== 'ready' && phase !== 'error'}
      <div class="topbar">
        <span class="playing">Jugamos a <strong>{playingFor}</strong></span>
        {#if g.lineWinners.length}<span class="chip">Línea: {g.lineWinners.join(', ')}</span>{/if}
        <span class="grow"></span>
        <span class="live" class:on={liveStatus === 'online'} title={liveStatus === 'online' ? 'Los móviles reciben las bolas en directo' : 'Sin conexión en directo: la partida sigue igual'}>📡</span>
        <span class="counter">Bola {g.index} / {g.order.length}</span>
      </div>
    {/if}

    {#if phase === 'loading'}
      <div class="center">
        <Drum spinning size={220} />
        <h2>Preparando el bombo…</h2>
        {#if progress.total}
          <div class="bar"><div style="width:{(progress.done / progress.total) * 100}%"></div></div>
          <p class="hint">Descargando contenido {progress.done} / {progress.total}</p>
        {/if}
      </div>
    {:else if phase === 'error'}
      <div class="center">
        <h2>No se puede abrir el bombo</h2>
        <p class="error">{errorMsg}</p>
        <a class="btn" href={href(['admin', slug, 'partida'])}>Ir al panel</a>
      </div>
    {:else if phase === 'ready'}
      <div class="center">
        <h1 class="big">{event?.name}</h1>
        <Drum size={240} />
        <p>{TOTAL_BALLS} bolas · {byBall.size} con contenido · {event?.num_cards} cartones</p>
        {#if offlineNote}<p class="warn">{offlineNote}</p>{/if}
        <p class="hint live-ready" class:on={liveStatus === 'online'}>
          {liveStatus === 'online' ? '📡 En directo: los móviles reciben las bolas' : liveStatus === 'connecting' ? '📡 Conectando el directo…' : '📡 Sin directo: los móviles no reciben las bolas (la partida funciona igual)'}
        </p>
        {#if unplayable.length}
          <p class="warn">{unplayable.length} elementos no se pueden reproducir en este navegador; se mostrará su miniatura y su título.</p>
        {/if}
        {#if g && g.index > 0}
          <p class="hint">Partida en curso: han salido {g.index} de {g.order.length} bolas.</p>
          <button class="start" onclick={begin}>Continuar partida</button>
        {:else}
          <button class="start" onclick={begin}>¡Comenzar!</button>
        {/if}
      </div>
    {:else if phase === 'countdown'}
      <div class="center">
        <Drum spinning size={260} />
        {#key count}<div class="count">{count}</div>{/key}
      </div>
    {:else if phase === 'extract' && currentBall != null}
      <div class="center">
        <div class="pop"><Ball number={currentBall} size={280} /></div>
        <h2 class="ballno">¡El {currentBall}!</h2>
        <p class="hint big-hint">{current ? 'Marcadlo… y atentos a la pantalla' : '¡A marcar!'}</p>
      </div>
    {:else if phase === 'play' && current && currentBall != null}
      <div class="media">
        {#if isAV && current.item.kind === 'video'}
          <!-- svelte-ignore a11y_media_has_caption -->
          <video bind:this={mediaEl} src={current.mediaUrl} playsinline preload="auto" ontimeupdate={onMediaTime} onended={reveal}></video>
        {:else if isAV}
          <audio bind:this={mediaEl} src={current.mediaUrl} preload="auto" ontimeupdate={onMediaTime} onended={reveal}></audio>
          <div class="eq" aria-hidden="true">{#each Array(9) as _, i (i)}<span style="--i:{i}"></span>{/each}</div>
          <p class="question">🎵 ¿Qué suena?</p>
        {:else if current.item.kind === 'text'}
          <blockquote class="quote">“{current.item.text_content}”</blockquote>
        {:else if current.mediaUrl || current.thumbUrl}
          <img class="kenburns" src={current.item.kind === 'image' ? current.mediaUrl : current.thumbUrl} alt="" />
          {#if !current.playable}<p class="warn floating">No se puede reproducir este {current.item.kind === 'video' ? 'vídeo' : 'audio'} aquí.</p>{/if}
        {:else}
          <p class="question">🎬 (sin vista previa)</p>
        {/if}
        <div class="progress"><div style="width:{tProgress * 100}%"></div></div>
        <div class="corner"><Ball number={currentBall} size={110} /></div>
        <span class="ask">¿Sabes qué es?</span>
      </div>
    {:else if (phase === 'reveal' || phase === 'finished') && currentBall != null && !(phase === 'finished' && g?.bingoWinners.length)}
      <div class="center reveal">
        {#if current}
          <div class="pop"><Ball number={currentBall} thumbUrl={current.thumbUrl} size={230} /></div>
          {#if current.thumbUrl}<div class="bignum">{currentBall}</div>{/if}
          <h2 class="title">{current.item.title}</h2>
          {#if current.item.uploader_name}<p class="hint">Subido por {current.item.uploader_name}</p>{/if}
        {:else}
          <div class="pop"><Ball number={currentBall} size={300} /></div>
          <h2 class="ballno">¡El {currentBall}!</h2>
        {/if}
        {#if phase === 'reveal' && !settings.autoAdvance}<button onclick={nextBall}>Siguiente bola →</button>{/if}
        {#if phase === 'finished'}<p class="warn">Se han acabado las bolas.</p>{/if}
      </div>
    {:else if phase === 'finished'}
      <div class="center">
        <h1 class="big">¡BINGO!</h1>
        <p class="winners">Cartón{g!.bingoWinners.length > 1 ? 'es' : ''} nº {g!.bingoWinners.join(', ')}</p>
        {#if winnerNames}<p class="names">{winnerNames}</p>{/if}
        <p class="hint">¡Feliz Año Nuevo!</p>
      </div>
    {/if}

    {#if paused && !verifyOpen}
      <button class="pause-overlay" onclick={togglePause}>{needsGesture ? '▶ Pulsa para reproducir' : '⏸ Pausa'}</button>
    {/if}
    {#if celebration}<div class="celebration">{celebration}</div>{/if}
    {#if cantos.length}
      <div class="cantos" aria-live="polite">{#each cantos as c (c.id)}<div class="canto">{c.text}</div>{/each}</div>
    {/if}

    {#if ['countdown', 'extract', 'play', 'reveal'].includes(phase)}
      <div class="controls" class:visible={showControls || paused}>
        <button class="secondary small" onclick={togglePause} title="Espacio">{paused ? '▶ Continuar' : '⏸ Pausa'}</button>
        <button class="secondary small" onclick={skip} title="→">⏭ Siguiente</button>
        <button class="secondary small" onclick={replay} title="R" disabled={!current}>🔁 Repetir</button>
        <button class="pink small" onclick={() => openVerify()} title="V">✅ Comprobar cartón</button>
        <button class="secondary small" onclick={fullscreen} title="F">⛶</button>
      </div>
    {/if}
  </section>

  <aside class="side">
    <h3>Tablero <span class="chip">{drawn.length} / {TOTAL_BALLS}</span></h3>
    <div class="board">
      {#each ALL_BALLS as n (n)}
        <div class="cell" class:on={drawnSet.has(n)} class:just={n === currentBall && phase !== 'finished'}>{n}</div>
      {/each}
    </div>
    {#if grada.length}
      <h3>Grada {#if gradaCerca}<span class="chip cerca">{gradaCerca} a una</span>{/if}</h3>
      <ul class="grada" style="--gs:{gradaSize}px">
        {#each grada as t (t.number)}
          <li animate:flip={{ duration: 600 }} class="m-{t.status.mood}">
            <Totem id={t.totem} mood={t.status.mood} crown={t.status.crown} size={gradaSize} poke={pokes[t.number] ?? 0}
              title={`${t.name}, cartón nº ${t.number}`} />
            <span>{t.name}</span>
          </li>
        {/each}
      </ul>
    {/if}
    {#if history.length}
      <h3>Últimas bolas</h3>
      <div class="history">
        {#each history as n, i (n)}
          {@const li = byBall.get(n)}
          {@const hide = i === 0 && hidingCurrent}
          <div class="hist">
            <Ball number={n} thumbUrl={hide ? null : (li?.thumbUrl ?? null)} size={54} />
            <span>{hide ? (li ? '…' : '') : (li?.item.title ?? '')}</span>
          </div>
        {/each}
      </div>
    {/if}
  </aside>
</div>

{#if verifyOpen}
  <div class="modal" role="dialog" aria-modal="true" aria-label="Comprobar cartón">
    <div class="card-panel box">
      <div class="row"><h2 class="grow">Comprobar cartón · {playingFor}</h2><button class="secondary small" onclick={closeVerify}>✕</button></div>
      <div class="row">
        <label for="vn">Número de cartón</label>
        <!-- svelte-ignore a11y_autofocus -->
        <input id="vn" type="number" min="1" max={cards.length} bind:value={verifyN} autofocus style="max-width:160px;font-size:1.4rem" />
        {#if vRow}<span class="chip">{vRow.channel === 'impreso' ? '🖨️ Impreso' : vRow.channel === 'digital' ? `📱 ${vRow.player_name ?? 'Digital'}` : 'Sin asignar'}</span>{/if}
      </div>
      {#if vCard && vCheck}
        <div class="vcard"><BingoCard number={vCard.number} grid={vCard.grid} series={vCard.series} marked={vCheck.marked} winningRows={vCheck.completeRows} eventName={event?.name} highlight={currentBall} /></div>
        {#if playingFor === 'LÍNEA'}
          {#if vCheck.line}
            <p class="ok big-msg">✓ Línea correcta (fila {vCheck.completeRows.map((r) => r + 1).join(', ')})</p>
            <button onclick={() => award('line')}>Dar línea por buena 🎉</button>
          {:else}<p class="error big-msg">✕ No hay línea completa</p>{/if}
        {:else}
          {#if vCheck.bingo}
            <p class="ok big-msg">✓ ¡Bingo correcto!</p>
            <button onclick={() => award('bingo')}>Dar bingo por bueno 🎆</button>
          {:else}<p class="error big-msg">✕ Faltan {vCheck.missing} números</p>{/if}
        {/if}
      {:else if verifyN}
        <p class="error">No existe el cartón nº {verifyN}.</p>
      {/if}
      <details class="hint"><summary>Ver qué cartones cumplen ahora ({currentWinners.length})</summary>{currentWinners.join(', ') || 'Ninguno'}</details>
    </div>
  </div>
{/if}

<style>
  .bombo { display: grid; grid-template-columns: 1fr minmax(280px, 24vw); height: 100vh; overflow: hidden; }
  .stage { position: relative; display: grid; place-items: center; overflow: hidden; }
  .center { display: grid; justify-items: center; gap: 1rem; text-align: center; padding: 2rem; }
  .big { font-size: clamp(2.5rem, 6vw, 5rem); margin: 0; }
  .start { font-size: 1.8rem; padding: .6em 1.6em; animation: pulse 1.6s ease-in-out infinite; }
  @keyframes pulse { 50% { transform: scale(1.06); box-shadow: 0 4px 0 var(--gold-3), 0 0 40px rgba(247,201,72,.7); } }
  .bar { width: min(500px, 70vw); height: 14px; border-radius: 999px; background: var(--surface-strong); overflow: hidden; }
  .bar div, .progress div { height: 100%; background: linear-gradient(90deg, var(--gold), var(--pink)); transition: width .2s; }

  .topbar { position: absolute; top: 0; left: 0; right: 0; display: flex; gap: 1rem; align-items: center; padding: 1rem 1.5rem; z-index: 3; }
  .playing { font-family: var(--font-display); font-size: 1.3rem; }
  .playing strong { color: var(--gold); }
  .counter { font-family: var(--font-display); font-size: 1.3rem; color: var(--gold-2); }

  .count {
    position: absolute; font-family: var(--font-display); font-size: min(38vh, 30vw); color: var(--gold);
    text-shadow: 0 0 60px rgba(247,201,72,.8), 0 8px 0 var(--gold-3); animation: countpop 1s ease-out both;
  }
  @keyframes countpop { from { transform: scale(2.2); opacity: 0; } 40% { transform: scale(1); opacity: 1; } to { transform: scale(.85); opacity: .2; } }
  .pop { animation: pop .9s cubic-bezier(.2, 1.6, .4, 1) both; }
  @keyframes pop { from { transform: translateY(-120px) scale(.2) rotate(-200deg); opacity: 0; } to { transform: none; opacity: 1; } }
  .ballno { font-size: clamp(2.6rem, 6vw, 5rem); margin: 0; color: var(--gold-2); animation: fadeup .6s .5s both; }
  .big-hint { font-size: 1.4rem; animation: fadeup .6s .8s both; }
  .bignum { font-family: var(--font-display); font-size: clamp(3rem, 8vw, 6rem); line-height: 1; color: var(--gold); text-shadow: 0 0 30px rgba(247,201,72,.6); animation: fadeup .6s .2s both; }
  .corner { position: absolute; top: 4.5rem; left: 1.5rem; z-index: 2; }
  @keyframes fadeup { from { transform: translateY(20px); opacity: 0; } }

  .media { position: absolute; inset: 0; display: grid; place-items: center; background: #000; }
  .media video, .media img { width: 100%; height: 100%; object-fit: contain; }
  .kenburns { animation: kb 14s ease-out both; }
  @keyframes kb { from { transform: scale(1); } to { transform: scale(1.12); } }
  .progress { position: absolute; left: 0; right: 0; bottom: 0; height: 8px; background: rgba(255,255,255,.1); }
  .ask {
    position: absolute; top: 4.2rem; left: 50%; transform: translateX(-50%); font-family: var(--font-display);
    background: rgba(0,0,0,.55); padding: .3em 1em; border-radius: 999px; color: var(--gold); font-size: 1.3rem;
  }
  .question { font-family: var(--font-display); font-size: 2.2rem; color: var(--gold); }
  .quote {
    margin: 0 8%; font-size: clamp(1.8rem, 4.5vw, 4rem); line-height: 1.25; text-align: center; color: var(--gold-2);
    font-weight: 600; animation: fadeup .8s both;
  }
  .eq { display: flex; gap: 12px; align-items: flex-end; height: 40vh; }
  .eq span {
    width: 34px; border-radius: 8px; background: linear-gradient(0deg, var(--pink), var(--gold));
    animation: eq .9s ease-in-out infinite alternate; animation-delay: calc(var(--i) * -.13s); height: 20%;
  }
  .paused .eq span { animation-play-state: paused; }
  @keyframes eq { to { height: 100%; } }
  .floating { position: absolute; bottom: 2rem; }

  .reveal .title { font-size: clamp(2rem, 4.5vw, 3.6rem); margin: .5rem 0 0; color: var(--text); animation: fadeup .6s .3s both; }
  .winners { font-family: var(--font-display); font-size: 2.5rem; color: var(--gold-2); margin: 0; }
  .names { font-size: 2rem; font-weight: 700; margin: 0; }

  .pause-overlay {
    position: absolute; inset: 0; z-index: 5; border-radius: 0; background: rgba(10,5,32,.6); color: var(--gold);
    font-family: var(--font-display); font-size: 3rem; box-shadow: none; justify-content: center;
  }
  .celebration {
    position: absolute; z-index: 6; top: 40%; left: 50%; transform: translate(-50%, -50%); text-align: center;
    font-family: var(--font-display); font-size: clamp(2.5rem, 6vw, 5rem); color: var(--gold);
    text-shadow: 0 0 40px rgba(247,201,72,.9), 0 6px 0 var(--gold-3); animation: countpop 4s ease-out both; width: 90%; line-height: 1.15;
  }
  .controls {
    position: absolute; bottom: 1.2rem; left: 50%; transform: translateX(-50%); display: flex; gap: .5rem; z-index: 7;
    background: rgba(0,0,0,.5); padding: .5rem; border-radius: 999px; opacity: 0; transition: opacity .3s;
  }
  .controls.visible { opacity: 1; }

  .live { font-size: 1.1rem; filter: grayscale(1); opacity: .45; }
  .live.on { filter: none; opacity: 1; }
  .live-ready { margin: 0; }
  .live-ready.on { color: var(--green); }
  .cantos { position: absolute; top: 4.5rem; right: 1.5rem; z-index: 8; display: grid; gap: .5rem; justify-items: end; }
  .canto {
    background: var(--pink); color: #fff; font-family: var(--font-display); font-size: 1.4rem; padding: .5em 1em;
    border-radius: 999px; box-shadow: 0 6px 24px rgba(0,0,0,.45); animation: fadeup .4s both;
  }

  .side { background: rgba(0,0,0,.35); border-left: 1px solid var(--border); padding: 1rem; overflow: auto; }
  .side h3 { font-size: 1rem; display: flex; gap: .5rem; align-items: center; }
  .board { display: grid; grid-template-columns: repeat(10, 1fr); gap: 4px; margin-bottom: 1.2rem; }
  .board .cell {
    aspect-ratio: 1; display: grid; place-items: center; border-radius: 50%; background: var(--surface);
    font-family: var(--font-display); font-size: clamp(.7rem, 1vw, 1rem); color: var(--text-dim); border: 1px solid transparent;
  }
  .board .cell.on { background: linear-gradient(180deg, var(--gold-2), var(--gold)); color: #2a1600; }
  .board .cell.just { animation: just 1s ease-in-out 3; border-color: var(--pink); }
  @keyframes just { 50% { transform: scale(1.08); box-shadow: 0 0 24px var(--pink); } }
  .history { display: grid; gap: .5rem; }
  .grada { list-style: none; margin: 0 0 1.2rem; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(calc(var(--gs) + 8px), 1fr)); gap: .4rem .2rem; }
  .grada li { display: grid; justify-items: center; gap: .1rem; font-size: clamp(.68rem, calc(var(--gs) / 70 * 1rem), .78rem); line-height: 1.1; color: var(--text-dim); text-align: center; min-width: 0; }
  .grada li span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .grada li.m-cerca span { color: var(--gold-2); font-weight: 700; }
  .chip.cerca { background: var(--gold); color: #2a1600; }
  .hist { display: flex; align-items: center; gap: .6rem; font-size: .9rem; }

  .modal { position: fixed; inset: 0; z-index: 20; background: rgba(5,2,18,.75); display: grid; place-items: center; padding: 1rem; }
  .box { width: min(760px, 96vw); max-height: 94vh; overflow: auto; background: #1b0b33; }
  .vcard { margin: 1rem 0; }
  .big-msg { font-size: 1.3rem; font-weight: 700; }
  .row label { margin: 0; }
</style>
