<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import { backend } from '../lib/backend';
  import { TOTAL_BALLS, checkCard, generateCards } from '../lib/cards';
  import { fireworks, burst } from '../lib/fx';
  import { drawnNumbers, loadGame, newGame, saveGame, type GameState } from '../lib/game';
  import { ponerCancion, preloadItems, releaseLoadedItems, type LoadedItem } from '../lib/preload';
  import { cancion as pedirCancion, tituloCompleto } from '../lib/deezer';
  import { LiveHost, type LivePhase, type LiveStatus, type SalaEvent } from '../lib/live';
  import { href, route } from '../lib/router.svelte';
  import Presentador from '../components/Presentador.svelte';
  import { APODOS, debeDecirSuelta, esperaSueltaMs, siguienteInicio, varsBola, type Disparador, type Vars } from '../lib/presentador';
  import { vocesEs } from '../lib/voz';
  import { DURACION, ESPECIALES, dentroDe, duracionSalida, siguienteEntrada, type Entrada } from '../lib/extraccion';
  import { Actor, type Punto } from '../lib/actuacion';
  import { Escena } from '../lib/presentadorEscena';
  import { cargarConfig } from '../lib/presentadorConfig';
  import type { BingoEvent, CardRow, Item } from '../lib/types';
  import Ball from '../components/Ball.svelte';
  import LogoDeezer from '../components/LogoDeezer.svelte';
  import Drum from '../components/Drum.svelte';
  import BomboFisico from '../components/BomboFisico.svelte';
  import FondoBar from '../components/FondoBar.svelte';
  import Salida from '../components/Salida.svelte';
  import BingoCard from '../components/BingoCard.svelte';
  import Personaje, { type Reaccion } from '../components/Personaje.svelte';
  import Reacciones from '../components/Reacciones.svelte';
  import Premios, { type PasoPremios } from '../components/Premios.svelte';
  import { calcularPremios, juntar, type Premio } from '../lib/premios';
  import { totemDef, totemStatus } from '../lib/totems';
  import { sfx } from '../lib/sfx';
  import { VENTANA, anchorInStage, computeFlip, computeNacimiento, type BallAnchor, type Nacimiento } from '../lib/transicion';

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
  let tProgress = $state(0);
  let mediaEl = $state<HTMLMediaElement | null>(null);
  let cardRows = $state<CardRow[]>([]);
  let verifyOpen = $state(false);
  let verifyN = $state<number | null>(null);
  let wasPausedBeforeVerify = false;
  let celebration = $state<string | null>(null);
  let celebrationTotem = $state<string | null>(null);
  let sfxMuted = $state(sfx.muted);
  let rxCount = $state(0);
  let showControls = $state(true);
  let hideControlsTimer: ReturnType<typeof setTimeout> | undefined;
  // Tiempo real (opcional: la partida no depende de él)
  let live = $state.raw<LiveHost | null>(null);
  let liveStatus = $state<LiveStatus>('connecting');
  let cantos = $state<{ id: number; text: string }[]>([]);
  let cantoSeq = 0;
  // Fila de personajes al pie del escenario
  let reacs = $state<Record<number, Reaccion>>({});
  let activos = $state<Record<number, boolean>>({});
  let reacSeq = 0;
  let reacTimes: number[] = [];
  // Presentador: activo por defecto (?presentador=0 lo oculta); se puede alternar también en directo.
  let conPresentador = $state(route.query.presentador !== '0');
  const presCfg = cargarConfig();
  let presDice = $state<string | null>(null);
  const actor = new Actor({ calma: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches });
  const escena = new Escena(actor, () => presCfg, (t) => (presDice = t));
  let presEl = $state<HTMLElement | null>(null);
  let stageEl = $state<HTMLElement | null>(null);
  let cantoAbierto: number | null = null;
  let ultimoAUna = -Infinity;
  let sequiaDicha = false;
  let ultimaSuelta = 0;
  let sueltasDichas = 0;
  // Bombo físico: mientras la bola sube por el tubo todavía no ha «salido» (ni la TV ni los móviles la muestran).
  let saliendo = $state(false);
  let boca = $state({ dx: 0, dy: -200 });
  let entrada = $state<Entrada>('salto');
  /** La bola ya ha girado y enseña lo que lleva dentro. */
  let asoma = $state(false);
  let stageW = $state(0);
  let stageH = $state(0);
  // Transición Portal Iris + FLIP de la bola entre extracción, reproducción y revelado.
  let playSeq = $state(0);
  let portalOrigin = $state({ ox: 50, oy: 44, r0: 84 });
  let playBallOrigin = $state<BallAnchor | null>(null);
  /** La foto o el vídeo nacen de la miniatura de la bola; el vinilo, del que se ve en ella. */
  let nace = $state<Nacimiento | null>(null);
  let viniloOrigen = $state<BallAnchor | null>(null);
  /** El contenido se abre desde la cara girada de la bola (no al saltar ni al repetir). */
  let desdeDentro = $state(false);
  /** Un vídeo no se mueve hasta que la escena termina de abrirse: mientras, crece su miniatura. */
  let abriendo = $state(false);
  /** La miniatura sobre el vídeo se retira en cuanto el primer fotograma empieza a reproducirse. */
  let tapaVisible = $state(false);
  /** Referencia viva a la imagen en decodificación durante `asomar` para que el GC no la aborte. */
  let preloadImg: HTMLImageElement | null = null;
  /** Ancho que le queda al bocadillo del presentador sin tapar el título revelado (px). */
  let globoMax = $state<number | null>(null);
  let revealBallOrigin = $state<BallAnchor | null>(null);
  const reducedMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Canciones de Deezer: suenan desde su web, con un enlace que caduca a los 15 minutos.
  let cancionUrl = $state<string | null>(null);
  let sinSonido = $state(false);
  let mediaErrNote = $state<string | null>(null);
  let portadaRota = $state(false);
  let precarga: HTMLAudioElement | null = null;
  let vigia: ReturnType<typeof setInterval> | undefined;
  let inicioTimer: ReturnType<typeof setTimeout> | undefined;
  let aUnaTimer: ReturnType<typeof setTimeout> | undefined;
  let sequiaTimer: ReturnType<typeof setTimeout> | undefined;
  let lineCelebrationTimer: ReturnType<typeof setTimeout> | undefined;
  let lineActorTimer: ReturnType<typeof setTimeout> | undefined;
  let unsubVoz: (() => void) | null = null;
  let stopFireworks: (() => void) | null = null;
  let wakeLock: { release?: () => Promise<void> } | null = null;
  let wakeLockWanted = false;
  /** Segundos sin que avance el sonido de una canción antes de pasar al revelado. */
  const CORTE_S = 6;
  const GRADA_REFRESH_MS = 20_000;
  // Reacciones de los móviles: abiertas desde que se revela un contenido hasta que sale la bola siguiente.
  let rxBola = $state<number | null>(null);
  let reacciones = $state<Reacciones | null>(null);
  // Miniaturas firmadas (o portadas de Deezer) de bolas ya reveladas para enviar a los cartones móviles.
  let liveThumbs = $state<Record<number, string>>({});
  const shareInFlight = new Set<number>();
  let alive = true;
  // Premios del final: se calculan al empezar la entrega
  let premios = $state.raw<Premio[] | null>(null);
  let entrega = $state<Premios | null>(null);
  /** Reacciones por toque que pueden empezar en un mismo segundo (las demás se descartan). */
  const MAX_REACCIONES_POR_SEGUNDO = 10;

  const ALL_BALLS = Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1);
  const settings = $derived(event!.settings);
  /** Contenido de cada número de bola. */
  const byBall = $derived(new Map([...loaded.values()].filter((l) => l.item.ball_number != null).map((l) => [l.item.ball_number!, l])));
  const currentBall = $derived(g && g.index > 0 ? g.order[g.index - 1] : null);
  const current = $derived(currentBall != null ? (byBall.get(currentBall) ?? null) : null);
  const drawn = $derived(saliendo ? drawnNumbers(g).slice(0, -1) : drawnNumbers(g));
  /** Bolas que siguen en el bombo (incluida la que está subiendo por el tubo). */
  const enBombo = $derived(g ? g.order.slice(g.index - (saliendo ? 1 : 0)) : ALL_BALLS);
  const drawnSet = $derived(new Set(drawn));
  const cards = $derived(event?.card_seed && event.num_cards ? generateCards(event.num_cards, event.card_seed) : []);
  const playingFor = $derived(g && g.lineWinners.length ? 'BINGO' : 'LÍNEA');
  const isAV = $derived(!!current && (current.item.kind === 'video' || current.item.kind === 'audio') && current.playable && (!!current.mediaUrl || current.item.deezer_id != null));
  const playKind = $derived<'visual' | 'audio' | 'text'>(!current ? 'visual' : current.item.kind === 'text' ? 'text' : isAV && current.item.kind !== 'video' ? 'audio' : 'visual');
  const dentro = $derived(dentroDe(current));
  const previewImg = $derived(current ? (current.item.kind === 'image' ? current.mediaUrl : current.thumbUrl) : null);
  const unplayable = $derived([...loaded.values()].filter((l) => !l.playable));
  const canciones = $derived([...loaded.values()].filter((l) => l.item.deezer_id != null && l.playable));
  /** El contenido de la bola actual no se desvela hasta el final de la reproducción. */
  const hidingCurrent = $derived((phase === 'extract' && !saliendo) || phase === 'play');
  /** Bolas cuyo contenido ya se puede mostrar en el tablero lateral y en el cartón de verificación. */
  const revealedSet = $derived(new Set(hidingCurrent && currentBall != null ? drawn.filter((n) => n !== currentBall) : drawn));
  const tvThumbs = $derived.by(() => {
    const out = new Map<number, string>();
    for (const n of revealedSet) {
      const u = byBall.get(n)?.thumbUrl;
      if (u) out.set(n, u);
    }
    return out;
  });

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
      try { localStorage.setItem(snapKey, JSON.stringify({ event, items, cardRows })); } catch { /* cuota llena */ }
    } catch (e) {
      // Sin red: usar la última copia guardada (los medios están en caché).
      let snap: string | null = null;
      try { snap = localStorage.getItem(snapKey); } catch { /* sin almacenamiento */ }
      if (!snap) { phase = 'error'; errorMsg = (e as Error).message; return; }
      try { ({ event, items, cardRows } = JSON.parse(snap)); }
      catch { phase = 'error'; errorMsg = (e as Error).message; return; }
      offlineNote = 'Sin conexión: usando la última copia guardada del evento.';
    }
    if (!event!.frozen || !event!.card_seed) { phase = 'error'; errorMsg = 'Primero hay que generar los cartones.'; return; }
    const withContent = items!.filter((i) => i.status === 'approved' && i.ball_number != null);
    loaded = await preloadItems(backend, withContent, (done, t) => (progress = { done, total: t }));
    g = loadGame(slug, event!.card_seed!);
    if (g) {
      g.toques ??= {};
      for (const n of drawnNumbers(g)) shareThumb(n, byBall.get(n));
    }
    phase = 'ready';
    startLive();
  }

  /** Comparte la miniatura de una bola YA revelada con los móviles (URL firmada de 6 h o portada Deezer). */
  function shareThumb(ball: number, li: LoadedItem | undefined | null) {
    if (!li || liveThumbs[ball] || shareInFlight.has(ball)) return;
    if (li.item.deezer_id != null) {
      const u = li.cancion?.portada ?? li.thumbUrl;
      if (u && /^https?:\/\//i.test(u)) liveThumbs = { ...liveThumbs, [ball]: u };
      return;
    }
    const path = li.item.thumb_path ?? (li.item.kind === 'image' ? li.item.storage_path : null);
    if (!path) return;
    shareInFlight.add(ball);
    backend.mediaUrl(path)
      .then((u) => { if (alive && u) liveThumbs = { ...liveThumbs, [ball]: u }; })
      .catch(() => { /* sin red: la partida sigue igual (D12) */ })
      .finally(() => shareInFlight.delete(ball));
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
  // Estado completo que se publica a los móviles (las miniaturas solo se añaden tras revelarse cada bola).
  const liveSnapshot = $derived(event?.card_seed ? {
    seed: event.card_seed, game: g?.startedAt ?? '', drawn: [...drawn],
    line: g ? [...g.lineWinners] : [], bingo: g ? [...g.bingoWinners] : [], phase: livePhase,
    ...(rxBola != null ? { rx: rxBola } : {}),
    ...(Object.keys(liveThumbs).length ? { th: { ...liveThumbs } } : {}),
  } : null);
  $effect(() => { if (live && liveSnapshot) live.publish(liveSnapshot); });

  function refreshCards() {
    if (event) backend.listCards(event.id).then((r) => (cardRows = r)).catch(() => {});
  }
  function onSala(e: SalaEvent) {
    if (e.t === 'toque') {
      if (e.n > 0) onToque(e.card, e.n);
      if (e.rx && e.rx.ball === rxBola) {
        reacciones?.lanzar(e.rx.r);
        rxCount += e.rx.r.reduce((a, b) => a + b, 0);
      }
      return;
    }
    if (e.t !== 'canto') return;
    let who = cardRows.find((r) => r.number === e.card)?.player_name;
    if (who === undefined) refreshCards();
    const id = ++cantoSeq;
    const text = `📣 Cartón nº ${e.card}${who ? ` · ${who}` : ''} canta ${e.kind === 'linea' ? '¡LÍNEA!' : '¡BINGO!'}`;
    cantos = [...cantos.slice(-2), { id, text }];
    setTimeout(() => (cantos = cantos.filter((c) => c.id !== id)), 10_000);
    reaccionar(e.card, { n: 5, say: e.kind === 'linea' ? '¡LÍNEA!' : '¡BINGO!' });
    const quien = puntoCarton(e.card);
    if (conPresentador) actor.canto(quien);
    presentar('canto', { nombre: nombreDe(e.card) }, 2, { nombre: quien });
    // §6.1: con la partida en marcha, pausa y abre la comprobación con ese cartón.
    // Si ya hay una comprobación abierta no se cambia de cartón: queda el aviso.
    if (!verifyOpen && ['countdown', 'extract', 'play', 'reveal'].includes(phase) && e.card >= 1 && e.card <= cards.length) {
      openVerify(e.card);
      cantoAbierto = e.card;
    }
    if (phase !== 'play' || paused) sfx.canto();
  }

  // ---------- presentador ----------
  // El comportamiento (gestos, paseos, miradas) lo decide el actor (src/lib/actuacion.ts); aquí
  // solo se le cuenta lo que pasa en la partida y dónde están la bola y cada personaje.
  /** Dice una frase del guion. Una frase no corta a otra de más prioridad (celebraciones > avisos > bolas). */
  function presentar(on: Disparador, v: Vars = {}, prioridad = 1, o: { numero?: Punto; nombre?: Punto } = {}): string | null {
    return conPresentador ? escena.frase(on, v, { prioridad, ...o }) : null;
  }
  /** Calla al presentador (p. ej., antes de un vídeo o audio: el contenido manda). */
  function callar() {
    clearTimeout(inicioTimer);
    clearTimeout(aUnaTimer);
    clearTimeout(sequiaTimer);
    escena.callar();
  }
  /** Punto de un elemento respecto al sitio del presentador (centro, a la altura de los hombros), en anchos. */
  function puntoDe(el: Element | null | undefined): Punto | undefined {
    if (!el || !presEl) return undefined;
    const a = presEl.getBoundingClientRect(), b = el.getBoundingClientRect();
    if (!a.width) return undefined;
    return { dx: (b.left + b.width / 2 - (a.left + a.width / 2)) / a.width, dy: (b.top + b.height / 2 - (a.top + a.height * 0.618)) / a.width };
  }
  const puntoCarton = (card: number) => puntoDe(stageEl?.querySelector(`.fila [data-card="${card}"] .act, .fila [data-card="${card}"]`));
  /** Sitúa la bola (o el bombo) y la fila para que el presentador sepa a dónde mirar y señalar. */
  function ubicar() {
    if (!conPresentador || !presW) return;
    actor.limites.max = Math.max(0, (stageW * 0.5 - presW) / presW);
    actor.puntos = { bola: puntoDe(stageEl?.querySelector('.punto-bola .sale') ?? stageEl?.querySelector('.punto-bola')), fila: puntoDe(stageEl?.querySelector('.fila')) };
  }
  function nombreDe(card: number) {
    return cardRows.find((r) => r.number === card)?.player_name?.trim().split(/\s+/)[0] || `el cartón ${card}`;
  }
  // Tensión: cuando hay 3 o más a una (como mucho una vez por minuto)
  $effect(() => {
    if (!conPresentador || aUna < 3 || !['extract', 'reveal'].includes(phase)) return;
    const t = Date.now();
    if (t - ultimoAUna < 60_000) return;
    ultimoAUna = t;
    clearTimeout(aUnaTimer);
    aUnaTimer = setTimeout(() => {
      if (!paused && !verifyOpen && ['extract', 'reveal'].includes(phase)) {
        actor.aUna();
        presentar('aUna', { k: aUna });
      }
    }, 2500);
  });
  function onToque(card: number, n: number) {
    // Cuentan para los premios aunque no quepa su animación.
    if (g?.toques && livePhase === 'playing' && card <= cards.length) g.toques[card] = (g.toques[card] ?? 0) + n;
    if (!fila.some((t) => t.number === card)) { refreshCards(); return; }
    const t = Date.now();
    reacTimes = reacTimes.filter((x) => t - x < 1000);
    if (reacTimes.length >= MAX_REACCIONES_POR_SEGUNDO) return;
    reacTimes.push(t);
    reaccionar(card, { n });
    if (conPresentador) { const p = puntoCarton(card); if (p) actor.notarToque(p); }
  }
  /** Lanza la reacción del personaje de un cartón; mientras dura, se asoma aunque la fila esté agachada. */
  function reaccionar(card: number, r: Omit<Reaccion, 'seq'>) {
    reacs[card] = { seq: ++reacSeq, ...r };
    activos[card] = true;
    const s = reacSeq;
    setTimeout(() => { if (reacs[card]?.seq === s) delete activos[card]; }, r.quiet ? 900 : 1700);
  }
  /** Al salir una bola, saltan los personajes que la llevan en su cartón. */
  function saltanCon(ball: number) {
    for (const t of fila) if (cards[t.number - 1].grid.some((row) => row.includes(ball))) reaccionar(t.number, { n: 1, quiet: true });
  }

  // ---------- fila de personajes ----------
  /** Personajes de los cartones asignados (digitales e impresos), en orden fijo de cartón; su estado se calcula aquí. */
  const fila = $derived.by(() => {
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
      .sort((a, b) => a.number - b.number);
  });
  function shortName(name: string | null) {
    const first = name?.trim().split(/\s+/)[0];
    return first ? (first.length > 10 ? `${first.slice(0, 9)}…` : first) : null;
  }
  // Disposición: hasta 12 en una fila; con más, dos filas al tresbolillo (la de atrás, más alta y algo menor).
  // El ancho sale del hueco por personaje y de no ocupar más de ~24 % del alto de la pantalla.
  const dosFilas = $derived(fila.length > 12);
  const presW = $derived(conPresentador ? Math.round(Math.max(160, Math.min(300, stageW * 0.16))) : 0);
  const pjW = $derived.by(() => {
    if (!fila.length || !stageW) return 0;
    const slot = (stageW - presW) / fila.length;
    const byH = (stageH * 0.24 - 44) / (1.38 * (dosFilas ? 1.45 : 1));
    return Math.max(40, Math.floor(Math.min(140, dosFilas ? slot * 1.8 : slot * 0.85, byH)));
  });
  const filaH = $derived(fila.length ? Math.round(44 + pjW * 1.38 * (dosFilas ? 1.45 : 1)) : 0);
  // Mesa de billar amplia (680 × 420): protagonismo real y espacio abierto para ver entrar la bola.
  const drumW = $derived(Math.round(Math.max(420, Math.min(900, (stageW || 1200) * 0.7, ((stageH || 800) - filaH) * 1.12))));
  /** En la portada, algo menor para que quepan el título y el botón. */
  const bomboW = $derived(phase === 'ready' ? Math.round(drumW * 0.74) : drumW);
  /** La bola ya ha salido y está en el centro (extracción y, si no tiene contenido, su revelado). */
  const fuera = $derived((phase === 'extract' && !saliendo) || (phase === 'reveal' && !current));
  const ballSize = $derived(Math.round(Math.min(280, ((stageH || 800) - filaH) * 0.34, drumW * 0.38)));
  const history = $derived(drawn.slice().reverse().slice(0, 3));
  const aUnaList = $derived(fila.filter((t) => t.status.mood === 'cerca'));
  const aUna = $derived(aUnaList.length);
  const bingoWinnerRows = $derived((g?.bingoWinners ?? []).map((n) => ({
    number: n,
    row: cardRows.find((r) => r.number === n),
  })));

  async function acquireWakeLock() {
    if (!wakeLockWanted || document.visibilityState !== 'visible') return;
    try { wakeLock = await (navigator as any).wakeLock?.request('screen') ?? null; } catch { /* opcional */ }
  }
  function onVisibility() {
    if (document.visibilityState === 'visible') acquireWakeLock();
  }

  // ---------- flujo de la partida ----------
  // saque de billar → extracción (se canta el número y su frase) →
  //   con contenido: giro de miniatura → reproducción → revelado;  sin contenido: solo el número.
  function limpiarEsperaVoz() {
    unsubVoz?.();
    unsubVoz = null;
  }
  /** Espera a que el presentador acabe la frase en curso antes de pasar al siguiente paso (con tope). */
  function esperarVoz(done: () => void, maxMs = 4500) {
    limpiarEsperaVoz();
    if (!conPresentador || !escena.hablando) { done(); return; }
    let fired = false;
    const go = () => {
      if (fired) return;
      fired = true;
      limpiarEsperaVoz();
      clearTimer();
      done();
    };
    unsubVoz = escena.cuandoCalle(() => {
      if (!paused && !verifyOpen) go();
    });
    startTimer(maxMs, go);
  }
  async function begin() {
    sfx.unlock();
    if (!g) { g = newGame(slug, event!.card_seed!); ultimaSuelta = 0; sueltasDichas = 0; persist(); }
    wakeLockWanted = true;
    await acquireWakeLock();
    if (g.bingoWinners.length || g.index >= g.order.length) { phase = 'finished'; return; }
    if (g.index === 0 && conPresentador) {
      phase = 'countdown';
      actor.entrar();
      const keyInicio = 'bingo:presentador:ultimoInicio';
      let ultimo: string | null = null;
      try { ultimo = localStorage.getItem(keyInicio); } catch { /* sin almacenamiento */ }
      const intro = siguienteInicio(ultimo);
      if (intro) {
        try { localStorage.setItem(keyInicio, intro.id); } catch { /* cuota llena */ }
        escena.decir(intro.t, intro.gesto ?? 'celebra', { prioridad: 1 });
      } else {
        presentar('inicio');
      }
      esperarVoz(nextBall, 50_000);
      return;
    }
    nextBall();
  }
  function persist() { if (g) saveGame($state.snapshot(g) as GameState); }

  function nextBall() {
    limpiarEsperaVoz();
    if (!g) return;
    if (g.index >= g.order.length) { phase = 'finished'; return; }
    phase = 'countdown';
    prepararCancion(byBall.get(g.order[g.index]));
    if (conPresentador) tick().then(() => { ubicar(); actor.cuentaAtras(); });
    // Sin cuenta atrás numérica: breve gesto de apuntado con el taco antes de romper el triángulo.
    startTimer(650, extract);
  }
  function extract() {
    g!.index++;
    persist();
    const bola = g!.order[g!.index - 1];
    if (!sequiaDicha && g!.index === 20 && !g!.lineWinners.length) {
      sequiaDicha = true;
      clearTimeout(sequiaTimer);
      sequiaTimer = setTimeout(() => {
        if (!paused && !verifyOpen && ['extract', 'reveal'].includes(phase)) {
          actor.sequia();
          presentar('sequia');
        }
      }, 3200);
    }
    entrada = siguienteEntrada(entrada);
    saliendo = true;
    phase = 'extract';
    sfx.breakShot();
    // La mesa de billar avisa cuando la bola sale por la tronera; si no lo hiciera, sale igual.
    startTimer(1600, () => emerger(bola, null));
  }
  /** La bola sale del tubo: se muestra, se canta y cuenta como extraída. */
  function emerger(bola: number, b: { dx: number; dy: number } | null) {
    if (!saliendo || phase !== 'extract' || bola !== currentBall) return;
    clearTimer();
    if (b) boca = b;
    saliendo = false;
    asoma = false;
    rxBola = null;
    rxCount = 0;
    saltanCon(bola);
    sfx.pop(!!ESPECIALES[bola]);
    if (conPresentador) tick().then(() => { ubicar(); actor.bola(); presentar('bola', varsBola(bola), 1, { numero: actor.puntos.bola }); });
    if (!ESPECIALES[bola]) burst(0.3);
    startTimer(duracionSalida(bola, !!current), asomar);
  }
  /** Con contenido, la bola gira y enseña lo que lleva dentro antes de abrirse. */
  function asomar() {
    if (!current || !dentro) { afterExtract(); return; }
    asoma = true;
    if (conPresentador) actor.mirar(actor.puntos.bola ?? null, DURACION.asomar);
    // La foto grande, ya decodificada cuando le toque crecer desde la miniatura.
    if (current.item.kind === 'image' && current.mediaUrl) {
      const i = new Image();
      i.src = current.mediaUrl;
      preloadImg = i;
      i.decode?.().catch(() => {});
    }
    startTimer(DURACION.asomar, afterExtract);
  }
  function afterExtract() {
    // Espera a que el presentador termine de cantar la frase de la bola antes de abrir el contenido.
    esperarVoz(() => {
      if (current) play();
      else showNumberOnly();
    }, 4500);
  }
  function showNumberOnly() {
    limpiarEsperaVoz();
    clearTimer();
    phase = 'reveal';
    scheduleNext(settings.numberSeconds);
  }
  function scheduleNext(secs: number) {
    if (g!.index >= g!.order.length) {
      startTimer(secs * 1000, () => (phase = 'finished'));
      return;
    }
    const minFaltanBingo = cards.length
      ? cards.reduce((min, c) => Math.min(min, checkCard(c, drawnSet).missing), Infinity)
      : null;
    const tocaSuelta = conPresentador && !!g && debeDecirSuelta({
      bola: g.index,
      ultimaSuelta,
      dichas: sueltasDichas,
      minFaltanBingo,
    });
    if (tocaSuelta) {
      startTimer(esperaSueltaMs(secs), () => esperarVoz(() => {
        if (conPresentador && g && !paused && !verifyOpen) {
          const dicha = presentar('suelta', {}, 1);
          if (dicha) {
            ultimaSuelta = g.index;
            sueltasDichas++;
            if (settings.autoAdvance) esperarVoz(nextBall, 9500);
            return;
          }
        }
        if (settings.autoAdvance) nextBall();
      }, 3000));
      return;
    }
    if (settings.autoAdvance) {
      startTimer(secs * 1000, () => esperarVoz(nextBall, 3000));
    }
  }
  function captureBallAnchor(selector: string): BallAnchor | null {
    if (!stageEl) return null;
    const el = stageEl.querySelector(selector);
    if (!el) return null;
    return anchorInStage(el.getBoundingClientRect(), stageEl.getBoundingClientRect());
  }

  /** Acción FLIP síncrona al montarse una bola: evita cualquier parpadeo en el primer fotograma. */
  function flipFrom(node: HTMLElement, from: BallAnchor | null) {
    if (!from || !stageEl || reducedMotion) return;
    const to = anchorInStage(node.getBoundingClientRect(), stageEl.getBoundingClientRect());
    const delta = to ? computeFlip(from, to) : null;
    if (!delta) return;
    node.style.setProperty('--flip-dx', `${delta.dx}px`);
    node.style.setProperty('--flip-dy', `${delta.dy}px`);
    node.style.setProperty('--flip-scale', String(delta.scale));
    node.classList.add('flipping');
    const onEnd = () => node.classList.remove('flipping');
    node.addEventListener('animationend', onEnd, { once: true });
    return { destroy: () => node.removeEventListener('animationend', onEnd) };
  }

  async function play() {
    const li = current;
    if (!li) { showNumberOnly(); return; }
    const origin = captureBallAnchor('.sale, .reveal .bola, .reveal .reveal-ball');
    playBallOrigin = origin;
    const vista = asoma ? stageEl?.querySelector<HTMLImageElement>('.sale .dorso img') : null;
    nace = origin && vista && stageEl && playKind === 'visual' && !reducedMotion
      ? computeNacimiento(origin, { width: stageEl.clientWidth, height: stageEl.clientHeight }, { width: vista.naturalWidth, height: vista.naturalHeight })
      : null;
    desdeDentro = asoma;
    const abrirVideo = isAV && playKind === 'visual' && !!li.thumbUrl && !reducedMotion;
    abriendo = abrirVideo;
    tapaVisible = abrirVideo;
    preloadImg = null;
    viniloOrigen = asoma && origin && playKind === 'audio' ? { ...origin, size: origin.size * VENTANA } : null;
    portalOrigin = origin
      ? { ox: origin.ox, oy: origin.oy, r0: Math.round(origin.size * (asoma ? VENTANA / 2 : 0.34)) }
      : { ox: 50, oy: 44, r0: Math.round(ballSize * 0.34) };
    playSeq++;
    phase = 'play';
    asoma = false;
    rxBola = null; // al repetir un contenido, las reacciones esperan a su nuevo revelado
    clearInterval(vigia);
    const esCancion = li.item.deezer_id != null;
    sinSonido = false; mediaErrNote = null; portadaRota = false; tProgress = 0;
    if (esCancion && !li.playable) { sinSonido = true; reveal(); return; }
    if (isAV) {
      clearTimer();
      callar();
      actor.apartarse();
      if (esCancion) {
        const n = ++nCancion;
        cancionUrl = null;
        const url = await Promise.race([prepararCancion(li), new Promise<null>((r) => setTimeout(() => r(null), CORTE_S * 1000))]);
        if (n !== nCancion || phase !== 'play' || current !== li) return;
        if (!url) { sinSonido = true; reveal(); return; }
        cancionUrl = url;
      }
      await tick();
      if (abrirVideo) {
        const el = mediaEl;
        const seekStart = () => {
          if (el && phase === 'play' && mediaEl === el && current === li) {
            el.currentTime = clipBounds(li.item, el).start;
          }
        };
        if (el) {
          if (el.readyState >= 1) seekStart();
          else el.addEventListener('loadedmetadata', seekStart, { once: true });
        }
        startTimer(nace ? APERTURA.nace : APERTURA.iris, () => { abriendo = false; tProgress = 0; startMedia(); vigilar(); });
        return;
      }
      startMedia();
      vigilar();
    } else {
      sfx.portal();
      // Un texto hay que leerlo entero: el presentador se aparta, como en los vídeos, y no lo tapa su bocadillo.
      if (playKind === 'text') { callar(); actor.apartarse(); }
      else if (Math.random() < 0.35) presentar('antesClip');
      else if (conPresentador) tick().then(() => { ubicar(); actor.mirar(actor.puntos.bola ?? null, 2500); });
      const secs = li.item.kind === 'text' ? settings.textSeconds : settings.imageSeconds;
      startTimer(secs * 1000, reveal);
    }
  }
  /** Lo que tarda en abrirse la escena (ms): igual que `portal-nace` y `portal-iris` en los estilos. */
  const APERTURA = { nace: 900, iris: 560 };
  let nCancion = 0;
  /** Pide un enlace reciente al fragmento y empieza a cargarlo (se llama ya en la cuenta atrás).
   * Devuelve null si no hay conexión o la canción no está disponible. */
  async function prepararCancion(li: LoadedItem | undefined | null): Promise<string | null> {
    if (li?.item.deezer_id == null || !li.playable) return null;
    try {
      ponerCancion(li, await pedirCancion(li.item.deezer_id));
      loaded = new Map(loaded);
    } catch { return null; }
    const url = li.cancion?.fragmento ?? null;
    if (url && precarga?.src !== url) {
      precarga = new Audio();
      precarga.preload = 'auto';
      precarga.src = url;
      if (li.thumbUrl) new Image().src = li.thumbUrl;
    }
    return url;
  }
  /** Si la red se corta o un vídeo/audio local se atasca sin avanzar, pasa al revelado tras CORTE_S s. */
  function vigilar() {
    clearInterval(vigia);
    const el = mediaEl;
    let t = -1, quieto = 0;
    vigia = setInterval(() => {
      if (!el || phase !== 'play' || mediaEl !== el) { clearInterval(vigia); return; }
      if (paused || el.currentTime !== t) { t = el.currentTime; quieto = 0; return; }
      if (++quieto >= CORTE_S) cortar();
    }, 1000);
  }
  function cortar() {
    if (phase !== 'play' || !current || !isAV) return;
    clearInterval(vigia);
    const sinInicio = !mediaEl || mediaEl.currentTime - clipBounds(current.item, mediaEl).start < 1;
    if (current.item.deezer_id != null) sinSonido = sinInicio;
    else if (sinInicio) mediaErrNote = 'No se ha podido reproducir este contenido.';
    reveal();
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
      if (phase !== 'play' || mediaEl !== el || !current) return;
      el.currentTime = clipBounds(current.item, el).start;
      if (!paused) {
        el.play().catch((err) => {
          if (err?.name === 'AbortError' || phase !== 'play' || mediaEl !== el) return;
          needsGesture = true;
          if (!paused) { paused = true; pauseTimer(); }
        });
      }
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
    revealBallOrigin = captureBallAnchor('.corner');
    clearTimer();
    clearInterval(vigia);
    mediaEl?.pause();
    phase = 'reveal';
    abriendo = false;
    tapaVisible = false;
    if (currentBall != null) shareThumb(currentBall, current);
    medirGlobo();
    rxBola = currentBall;
    rxCount = 0;
    sfx.reveal();
    burst(0.35);
    actor.volver();
    if (current.item.uploader_name && Math.random() < 0.5) { actor.revelado(); presentar('revelado', { quien: current.item.uploader_name.trim() }); }
    scheduleNext(settings.revealSeconds);
  }
  /** El bocadillo se estrecha (y crece hacia arriba) para no tapar el título que se acaba de revelar. */
  function medirGlobo() {
    globoMax = null;
    tick().then(() => {
      const t = stageEl?.querySelector('.reveal .title'), p = presEl?.getBoundingClientRect();
      if (!t || !p?.width || phase !== 'reveal') return;
      const texto = document.createRange();
      texto.selectNodeContents(t);
      globoMax = Math.max(120, Math.round(texto.getBoundingClientRect().left - (p.left + p.width * 0.62) - 16));
    });
  }
  function replay() {
    if (verifyOpen || !current || premios || !(phase === 'reveal' || phase === 'play' || phase === 'finished')) return;
    clearTimer();
    play();
  }
  function skip() {
    if (verifyOpen) return;
    limpiarEsperaVoz();
    if (paused) togglePause();
    if (phase === 'ready') begin();
    else if (phase === 'countdown') { clearTimer(); if (g?.index === 0) escena.callar(); extract(); }
    else if (phase === 'extract') { if (saliendo) emerger(currentBall!, null); else { clearTimer(); if (current) play(); else showNumberOnly(); } }
    else if (phase === 'play') reveal();
    else if (phase === 'reveal') { clearTimer(); nextBall(); }
    else if (phase === 'finished') { if (premios) entrega?.avanzar(); else entregar(); }
  }

  // ---------- premios del final ----------
  function losPremios(): Premio[] {
    if (!g) return [];
    return calcularPremios({
      cards, drawn, lineWinners: g.lineWinners, bingoWinners: g.bingoWinners, lineAt: g.lineAt, asignados: cardRows, toques: g.toques ?? {},
      contenidos: [...loaded.values()].filter((l) => l.item.ball_number != null)
        .map((l) => ({ autor: l.item.uploader_name, foto: drawnSet.has(l.item.ball_number!) ? l.thumbUrl : null })),
    });
  }
  const hayPremios = $derived(phase === 'finished' && !premios && losPremios().length > 0);
  function entregar() {
    if (phase !== 'finished' || premios || verifyOpen) return;
    const p = losPremios();
    if (!p.length) return;
    clearTimer();
    celebration = null;
    cantos = []; // el aviso del bingo taparía el título
    persist();
    premios = p;
  }
  const FRASE_PREMIO: Record<Premio['id'], Disparador> = { aUna: 'premioAUna', gafe: 'premioGafe', pesado: 'premioPesado', contenido: 'premioContenido' };
  let frasePremio: ReturnType<typeof setTimeout> | undefined;
  function onPremio(paso: PasoPremios, p: Premio | null) {
    clearTimeout(frasePremio); // si se avanza deprisa, que no llegue tarde la del anterior
    if (paso === 'sobre') { callar(); sfx.sobre(); return; }
    if (paso === 'inicio') { actor.volver(); actor.irA(0); presentar('premios', {}, 3); return; }
    if (paso === 'fin') { sfx.bingo(); stopFireworks?.(); stopFireworks = fireworks(5000); presentar('premiosFin', {}, 3); return; }
    if (!p) return;
    sfx.premio();
    burst(0.6);
    for (const w of p.ganadores) if (w.card != null) reaccionar(w.card, { n: 3 });
    const nombre = juntar(p.ganadores.map((w) => (w.card != null ? nombreDe(w.card) : w.nombre.split(/\s+/)[0])));
    frasePremio = setTimeout(() => presentar(FRASE_PREMIO[p.id], { nombre, k: p.k }, 3), 900);
  }
  function togglePause() {
    if (verifyOpen || !['countdown', 'extract', 'play', 'reveal'].includes(phase)) return;
    paused = !paused;
    if (paused) { pauseTimer(); mediaEl?.pause(); }
    else {
      needsGesture = false;
      resumeTimer();
      if (phase === 'play' && isAV && mediaEl && !abriendo) {
        const el = mediaEl;
        el.play().catch((err) => {
          if (err?.name === 'AbortError' || phase !== 'play' || mediaEl !== el) return;
          needsGesture = true;
          if (!paused) { paused = true; pauseTimer(); }
        });
      }
    }
  }

  // ---------- verificación ----------
  function openVerify(n: number | null = null) {
    if (!g || premios) return;
    wasPausedBeforeVerify = paused;
    if (!paused) togglePause();
    verifyOpen = true; verifyN = n;
    refreshCards();
  }
  function closeVerify() {
    // Cerrada sin premio la comprobación que abrió un canto, y el cartón no cumple: falsa alarma.
    if (cantoAbierto != null && verifyN === cantoAbierto && vCheck && !(playingFor === 'LÍNEA' ? vCheck.line : vCheck.bingo)) {
      sfx.falsa();
      actor.falsa();
      presentar('falsa', {}, 2);
    }
    cantoAbierto = null;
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
    if (kind === 'line') g.lineAt ??= drawn.length;
    persist();
    celebration = `${kind === 'line' ? '¡LÍNEA!' : '¡BINGO!'} Cartón nº ${verifyN}${vRow?.player_name ? ` · ${vRow.player_name}` : ''}`;
    celebrationTotem = vRow?.totem && totemDef(vRow.totem) ? vRow.totem : null;
    if (kind === 'bingo') sfx.bingo(); else sfx.linea();
    stopFireworks?.();
    stopFireworks = fireworks(kind === 'bingo' ? 7000 : 3500);
    const quien = puntoCarton(verifyN);
    clearTimeout(lineActorTimer);
    clearTimeout(lineCelebrationTimer);
    if (conPresentador) {
      if (kind === 'line') { actor.linea(quien); lineActorTimer = setTimeout(() => actor.irA(0), 4500); } else actor.bingo(quien);
    }
    presentar(kind === 'line' ? 'linea' : 'bingo', { nombre: nombreDe(verifyN) }, 3, { nombre: quien });
    cantoAbierto = null;
    verifyOpen = false;
    if (kind === 'bingo') { celebration = null; celebrationTotem = null; clearTimer(); clearInterval(vigia); mediaEl?.pause(); paused = false; phase = 'finished'; }
    else {
      lineCelebrationTimer = setTimeout(() => {
        celebration = null;
        celebrationTotem = null;
        if (!verifyOpen && !wasPausedBeforeVerify && paused) togglePause();
      }, 4000);
    }
  }

  // ---------- teclado y controles ----------
  function onKey(e: KeyboardEvent) {
    if (e.target instanceof HTMLInputElement) { if (e.key === 'Escape') closeVerify(); return; }
    if (verifyOpen) {
      if (e.key === 'Escape' || e.key.toLowerCase() === 'v') closeVerify();
      return;
    }
    if (e.key === ' ') { e.preventDefault(); togglePause(); }
    else if (e.key === 'ArrowRight') skip();
    else if (e.key.toLowerCase() === 'r') replay();
    else if (e.key.toLowerCase() === 'v') openVerify();
    else if (e.key.toLowerCase() === 'f') fullscreen();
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

  // Nuevos jugadores y tótems cambiados aparecen en la fila sin recargar.
  const filaTimer = setInterval(() => { if (phase !== 'loading' && phase !== 'error') refreshCards(); }, GRADA_REFRESH_MS);
  const warmVoices = () => { vocesEs(); };

  onMount(() => {
    init();
    poke();
    document.addEventListener('visibilitychange', onVisibility);
    if (typeof speechSynthesis !== 'undefined') {
      warmVoices();
      speechSynthesis.addEventListener?.('voiceschanged', warmVoices);
    }
  });
  onDestroy(() => {
    alive = false;
    limpiarEsperaVoz();
    clearTimer();
    clearTimeout(hideControlsTimer);
    clearInterval(filaTimer);
    clearInterval(vigia);
    clearTimeout(frasePremio);
    clearTimeout(inicioTimer);
    clearTimeout(aUnaTimer);
    clearTimeout(sequiaTimer);
    clearTimeout(lineCelebrationTimer);
    clearTimeout(lineActorTimer);
    stopFireworks?.();
    wakeLockWanted = false;
    wakeLock?.release?.().catch(() => {});
    document.removeEventListener('visibilitychange', onVisibility);
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.removeEventListener?.('voiceschanged', warmVoices);
    precarga?.pause();
    precarga = null;
    preloadImg = null;
    releaseLoadedItems(loaded);
    live?.close();
    escena.destruir();
  });
</script>

<svelte:window onkeydown={onKey} onmousemove={poke} />

<div class="bombo" class:paused data-phase={phase} data-tension={aUna > 0 && phase !== 'ready' && phase !== 'finished' ? 'high' : 'normal'}>
  <section class="stage" bind:this={stageEl} bind:clientWidth={stageW} bind:clientHeight={stageH} style="--fila-h:{filaH}px; --pres-w:{presW}px">
    <FondoBar tension={aUna > 0 && phase !== 'ready' && phase !== 'finished'} oculto={phase === 'play'} />
    {#if g && !premios && phase !== 'loading' && phase !== 'ready' && phase !== 'error'}
      <div class="topbar">
        <span class="playing">Jugamos a <strong>{playingFor}</strong></span>
        {#if g.lineWinners.length}<span class="chip">Línea: {g.lineWinners.join(', ')}</span>{/if}
        {#if aUna}<span class="auna">A una: {aUna}</span>{/if}
        <span class="grow"></span>
        <span class="live" class:on={liveStatus === 'online'} title={liveStatus === 'online' ? 'Los móviles reciben las bolas en directo' : 'Sin conexión en directo: la partida sigue igual'}>📡</span>
        <span class="counter">Bola {drawn.length} / {g.order.length}</span>
      </div>
    {/if}

    {#if premios}
      <div class="center" style:padding-left={conPresentador ? `${presW}px` : null}>
        <Premios bind:this={entrega} {premios} auto={settings.autoAdvance} alto={stageH - filaH} onPaso={onPremio} />
      </div>
    {:else if phase === 'loading'}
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
    {:else if phase === 'ready' || phase === 'countdown' || (phase === 'extract' && currentBall != null) || (phase === 'reveal' && !current && currentBall != null)}
      <div class="center">
        {#if phase === 'ready'}<h1 class="big">{event?.name}</h1>{/if}
        <div class="zona-bombo punto-bola" class:atras={fuera} style="width:{bomboW}px; height:{Math.round(bomboW * 420 / 680)}px; --cy:50%">
          <div class="cuerpo-bombo">
            <BomboFisico numeros={enBombo} modo={phase === 'ready' ? 'reposo' : 'mezcla'} size={bomboW}
              extraer={phase === 'extract' && saliendo ? currentBall : null} pausado={paused} quieto={fuera} onSale={emerger} />
          </div>
          {#if fuera && currentBall != null}
            <div class="sale" style="width:{ballSize}px; height:{ballSize}px">
              <Salida number={currentBall} {entrada} especial={ESPECIALES[currentBall] ?? null} desde={boca} size={ballSize} {dentro} {asoma} />
            </div>
            <div class="rotulo" style="top:calc(var(--cy) + {ballSize / 2 + 8}px)">
              <h2 class="ballno">¡El {currentBall}!</h2>
              {#if APODOS[currentBall]}<p class="apodo">{APODOS[currentBall]}</p>{/if}
              <p class="hint big-hint">{current ? 'Marcadlo… y atentos a la pantalla' : '¡A marcar!'}</p>
              {#if phase === 'reveal' && !settings.autoAdvance}<button onclick={nextBall}>Siguiente bola →</button>{/if}
            </div>
          {/if}
        </div>
        {#if phase === 'ready'}
        <p>{TOTAL_BALLS} bolas · {byBall.size} con contenido · {event?.num_cards} cartones</p>
        {#if offlineNote}<p class="warn">{offlineNote}</p>{/if}
        <p class="hint live-ready" class:on={liveStatus === 'online'}>
          {liveStatus === 'online' ? '📡 En directo: los móviles reciben las bolas' : liveStatus === 'connecting' ? '📡 Conectando el directo…' : '📡 Sin directo: los móviles no reciben las bolas (la partida funciona igual)'}
        </p>
        {#if unplayable.length}
          <p class="warn">{unplayable.length} elementos no se pueden reproducir en este navegador; se mostrará su miniatura y su título.</p>
        {/if}
        {#if canciones.some((l) => !l.cancion)}
          <p class="warn">Sin conexión con Deezer: las canciones ({canciones.length}) no sonarán hasta que vuelva internet. Saldrán su número y su título.</p>
        {:else if canciones.length}
          <p class="hint">{canciones.length === 1 ? 'Hay 1 canción' : `Hay ${canciones.length} canciones`} de Deezer: necesita{canciones.length === 1 ? '' : 'n'} internet durante la partida.</p>
        {/if}
        {#if g && g.index > 0}
          <p class="hint">Partida en curso: han salido {g.index} de {g.order.length} bolas.</p>
          <button class="start" onclick={begin}>Continuar partida</button>
        {:else}
          <button class="start" onclick={begin}>¡Comenzar!</button>
        {/if}
        {/if}
      </div>
    {:else if phase === 'play' && current && currentBall != null}
      {#key playSeq}
      <div class="media" class:nace data-kind={playKind} style="--ox:{portalOrigin.ox}%; --oy:{portalOrigin.oy}%; --r0:{portalOrigin.r0}px{desdeDentro ? '; --o0:1' : ''}{nace ? `; --nx:${nace.dx}px; --ny:${nace.dy}px; --ns:${nace.scale}; --r1:${nace.r1}px` : ''}">
        <div class="iris-ring" aria-hidden="true"></div>
        {#if isAV && current.item.kind === 'video'}
          {#if current.thumbUrl}<img class="ambient" src={current.thumbUrl} alt="" aria-hidden="true" />{/if}
          {#if tapaVisible && current.thumbUrl}<img class="tapa" src={current.thumbUrl} alt="" />{/if}
          <!-- svelte-ignore a11y_media_has_caption -->
          <video bind:this={mediaEl} class:espera={abriendo} src={current.mediaUrl} playsinline preload="auto"
            onplaying={() => (tapaVisible = false)} ontimeupdate={onMediaTime} onended={reveal} onerror={cortar}></video>
        {:else if isAV}
          {#if current.mediaUrl || cancionUrl}
            <audio bind:this={mediaEl} src={current.mediaUrl ?? cancionUrl} preload="auto" ontimeupdate={onMediaTime} onended={reveal} onerror={cortar}></audio>
          {/if}
          {#if current.item.deezer_id != null}<div class="sello"><LogoDeezer alto={30} /></div>{/if}
          <div class="audio-stage">
            <div class="vinyl-wrap" class:vuela={viniloOrigen} use:flipFrom={viniloOrigen}>
              <svg class="ring" viewBox="0 0 120 120" aria-hidden="true">
                <circle class="track" cx="60" cy="60" r="56" />
                <circle class="fill" cx="60" cy="60" r="56" style="stroke-dashoffset:{351.86 * (1 - tProgress)}" />
              </svg>
              <div class="vinyl" aria-hidden="true">
                <span class="grooves"></span>
                <span class="label"><span>?</span></span>
              </div>
            </div>
            <div class="eq" aria-hidden="true">{#each Array(9) as _, i (i)}<span style="--i:{i}"></span>{/each}</div>
            <p class="question">🎵 ¿Qué suena?</p>
          </div>
        {:else if current.item.kind === 'text'}
          <div class="quote-stage">
            <span class="qmark" aria-hidden="true">“</span>
            <blockquote class="quote">“{current.item.text_content}”</blockquote>
          </div>
        {:else if previewImg}
          <img class="ambient" src={current.thumbUrl ?? previewImg} alt="" aria-hidden="true" />
          <img class="kenburns" src={previewImg} alt="" />
          {#if !current.playable}<p class="warn floating">No se puede reproducir este {current.item.kind === 'video' ? 'vídeo' : 'audio'} aquí.</p>{/if}
        {:else}
          <p class="question">🎬 (sin vista previa)</p>
          {#if !current.playable}<p class="warn floating">No se puede reproducir este {current.item.kind === 'video' ? 'vídeo' : 'audio'} aquí.</p>{/if}
        {/if}
      </div>
      <!-- Fuera del clip-path animado: evita readback de backdrop-filter y no recorta la bola al volar -->
      <div class="progress"><div style="width:{abriendo ? 0 : tProgress * 100}%"></div></div>
      <span class="ask">¿Sabes qué es?</span>
      <div class="corner" style:--flip-o={desdeDentro ? 0 : null} use:flipFrom={playBallOrigin}><Ball number={currentBall} size={110} /></div>
      {/key}
    {:else if (phase === 'reveal' || phase === 'finished') && currentBall != null && !(phase === 'finished' && g?.bingoWinners.length)}
      <div class="center reveal" style:padding-left={conPresentador ? `${presW}px` : null}>
        {#if current}
          {#if current.item.deezer_id != null && current.thumbUrl && !portadaRota}
            <div class="disco">
              <img class="frame-in" src={current.thumbUrl} alt="" onerror={() => (portadaRota = true)} />
              <span class="bola" use:flipFrom={revealBallOrigin}><Ball number={currentBall} size={120} /></span>
            </div>
          {:else if current.item.deezer_id == null && current.thumbUrl}
            <div class="reveal-frame">
              <img class="frame-in" src={current.thumbUrl} alt="" />
              <span class="bola" use:flipFrom={revealBallOrigin}><Ball number={currentBall} size={122} /></span>
            </div>
          {:else}
            <div class="reveal-ball" use:flipFrom={revealBallOrigin}><Ball number={currentBall} size={230} /></div>
          {/if}
          <h2 class="title">{current.item.title.replace(' – ', '\u00a0– ')}</h2>
          {#if current.cancion && !tituloCompleto(current.item.title, current.cancion)}
            <p class="pista">{current.cancion.titulo} – {current.cancion.artista}</p>
          {/if}
          <div class="reveal-meta">
            {#if current.item.uploader_name}<span class="chip">Subido por {current.item.uploader_name}</span>{/if}
            {#if rxCount > 0}<span class="chip rx-chip">✨ {rxCount} {rxCount === 1 ? 'reacción' : 'reacciones'}</span>{/if}
          </div>
          {#if sinSonido}<p class="hint">No se ha podido reproducir la canción.</p>{/if}
          {#if mediaErrNote}<p class="hint">{mediaErrNote}</p>{/if}
          {#if current.item.deezer_id != null}<LogoDeezer alto={26} />{/if}
        {:else}
          <div class="pop"><Ball number={currentBall} size={300} /></div>
          <h2 class="ballno">¡El {currentBall}!</h2>
        {/if}
        {#if phase === 'reveal' && !settings.autoAdvance}<button onclick={nextBall}>Siguiente bola →</button>{/if}
        {#if phase === 'finished'}
          <p class="warn">Se han acabado las bolas.</p>
          {#if hayPremios}<button onclick={entregar}>Entregar los premios</button>{/if}
        {/if}
      </div>
    {:else if phase === 'finished'}
      <div class="center bingo-gala" style:padding-left={conPresentador ? `${presW}px` : null}>
        {#if bingoWinnerRows.some((w) => w.row?.totem && totemDef(w.row.totem))}
          <div class="bingo-cast">
            {#each bingoWinnerRows as w (w.number)}
              {#if w.row?.totem && totemDef(w.row.totem)}
                <Personaje id={w.row.totem} mood="racha" crown="bingo" level={4} size={140} react={{ seq: 1, n: 4, say: '¡BINGO!' }} />
              {/if}
            {/each}
          </div>
        {/if}
        <h1 class="big">¡BINGO!</h1>
        <p class="winners">Cartón{g!.bingoWinners.length > 1 ? 'es' : ''} nº {g!.bingoWinners.join(', ')}</p>
        {#if winnerNames}<p class="names">{winnerNames}</p>{/if}
        <p class="hint">¡Feliz Año Nuevo!</p>
        {#if hayPremios}<button class="start" onclick={entregar}>Entregar los premios</button>{/if}
      </div>
    {/if}

    {#if paused && !verifyOpen}
      <button class="pause-overlay" onclick={togglePause}>{needsGesture ? '▶ Pulsa para reproducir' : '⏸ Pausa'}</button>
    {/if}
    {#if celebration}
      <div class="celebration">
        {#if celebrationTotem}
          <span class="cel-pj"><Personaje id={celebrationTotem} mood="racha" crown="linea" size={120} react={{ seq: 1, n: 3, say: '¡LÍNEA!' }} /></span>
        {/if}
        <span class="cel-txt">{celebration}</span>
      </div>
    {/if}
    {#if cantos.length}
      <div class="cantos" aria-live="polite">{#each cantos as c (c.id)}<div class="canto">{c.text}</div>{/each}</div>
    {/if}

    <Reacciones bind:this={reacciones} --reac-bottom="{filaH}px" />

    {#if fila.length && pjW}
      <div class="fila" class:agachados={phase === 'play'} class:dos={dosFilas} class:con-pres={conPresentador} style="--pw:{pjW}px">
        {#each fila as t, i (t.number)}
          {@const atras = dosFilas && i % 2 === 1}
          <div class="sitio m-{t.status.mood}" class:atras class:activo={activos[t.number]} data-card={t.number}
            style="left:calc(var(--pw) * .7 + (100% - var(--pw) * 1.4) * {(i + 0.5) / fila.length})">
            {#if t.status.mood === 'cerca'}<span class="foco" aria-hidden="true"></span>{/if}
            <Personaje id={t.totem} mood={t.status.mood} crown={t.status.crown} level={t.status.level} size={atras ? Math.round(pjW * 0.86) : pjW}
              react={reacs[t.number] ?? null} title={`${t.name}, cartón nº ${t.number}`} />
            <span class="nombre">{t.name}</span>
          </div>
        {/each}
        <div class="mostrador" aria-hidden="true"></div>
      </div>
    {/if}

    {#if conPresentador && phase !== 'loading' && phase !== 'error'}
      <div class="presentador" bind:this={presEl} style:--globo={phase === 'reveal' && globoMax ? `${globoMax}px` : null}>
        <Presentador {actor} variante={presCfg.variante} traje={presCfg.traje} foto={presCfg.foto} ajuste={presCfg.ajuste}
          dice={presDice} size={presW} />
      </div>
    {/if}

    {#if ['countdown', 'extract', 'play', 'reveal'].includes(phase)}
      <div class="controls" class:visible={showControls || paused} class:abajo={phase === 'play'}>
        <button class="secondary small" onclick={togglePause} title="Espacio">{paused ? '▶ Continuar' : '⏸ Pausa'}</button>
        <button class="secondary small" onclick={skip} title="→">⏭ Siguiente</button>
        <button class="secondary small" onclick={replay} title="R" disabled={!current}>🔁 Repetir</button>
        <button class="pink small" onclick={() => openVerify()} title="V">✅ Comprobar cartón</button>
        <button class="secondary small" onclick={() => (sfxMuted = sfx.toggle())} title="Sonidos de plató" aria-label={sfxMuted ? 'Activar sonidos de plató' : 'Silenciar sonidos de plató'}>{sfxMuted ? '🔇' : '🔊'}</button>
        <button class="secondary small" onclick={() => { conPresentador = !conPresentador; if (!conPresentador) callar(); }} title="Mostrar u ocultar presentador" aria-label={conPresentador ? 'Ocultar presentador' : 'Mostrar presentador'}>{conPresentador ? '🎭' : '🎭✕'}</button>
        <button class="secondary small" onclick={fullscreen} title="F">⛶</button>
      </div>
    {/if}
  </section>

  <aside class="side" class:dim={phase === 'play'}>
    <h3>Tablero <span class="chip">{drawn.length} / {TOTAL_BALLS}</span></h3>
    <div class="side-bar" aria-hidden="true"><div style="width:{(drawn.length / TOTAL_BALLS) * 100}%"></div></div>
    <div class="board">
      {#each ALL_BALLS as n (n)}
        {@const th = tvThumbs.get(n)}
        {@const li = revealedSet.has(n) ? byBall.get(n) : null}
        <div
          class="cell"
          class:on={drawnSet.has(n)}
          class:has-thumb={!!th}
          class:just={n === currentBall && phase !== 'finished'}
          title={li ? `${n} · ${li.item.title}` : undefined}
        >
          {#if th}<img class="cthumb" src={th} alt="" decoding="async" />{/if}
          <span class="cnum">{n}</span>
        </div>
      {/each}
    </div>
    {#if aUnaList.length && phase !== 'finished'}
      <div class="radar">
        <span class="radar-tit">🔥 A una de {playingFor.toLowerCase()}</span>
        <div class="radar-chips">
          {#each aUnaList.slice(0, 6) as t (t.number)}<span class="chip hot">{t.name}</span>{/each}
        </div>
      </div>
    {/if}
    {#if history.length}
      <h3>Últimas bolas</h3>
      <div class="history">
        {#each history as n, i (n)}
          {@const li = byBall.get(n)}
          {@const hide = i === 0 && hidingCurrent}
          <div class="hist">
            <Ball number={n} thumbUrl={hide ? null : (li?.thumbUrl ?? null)} size={i === 0 ? 64 : 48} />
            <span>{hide ? (li ? '…' : '') : (li?.item.title ?? '')}</span>
          </div>
        {/each}
      </div>
    {/if}
  </aside>
</div>

{#if verifyOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_noninteractive_element_interactions -->
  <div class="modal" role="dialog" aria-modal="true" tabindex="-1" aria-label="Comprobar cartón" onclick={(e) => { if (e.target === e.currentTarget) closeVerify(); }}>
    <div class="card-panel box">
      <div class="row"><h2 class="grow">Comprobar cartón · {playingFor}</h2><button class="secondary small" onclick={closeVerify}>✕</button></div>
      <div class="row">
        <label for="vn">Número de cartón</label>
        <!-- svelte-ignore a11y_autofocus -->
        <input id="vn" type="number" min="1" max={cards.length} bind:value={verifyN} autofocus style="max-width:160px;font-size:1.4rem" />
        {#if vRow}<span class="chip">{vRow.channel === 'impreso' ? '🖨️ Impreso' : vRow.channel === 'digital' ? `📱 ${vRow.player_name ?? 'Digital'}` : 'Sin asignar'}</span>{/if}
      </div>
      {#if vCard && vCheck}
        <div class="vcard"><BingoCard number={vCard.number} grid={vCard.grid} series={vCard.series} marked={vCheck.marked} winningRows={vCheck.completeRows} eventName={event?.name} highlight={currentBall} totem={vRow?.totem} thumbs={tvThumbs} /></div>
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
  .bombo { display: grid; grid-template-columns: 1fr clamp(210px, 15.5vw, 296px); height: 100vh; height: 100dvh; overflow: hidden; }
  .stage { position: relative; display: grid; place-items: center; overflow: hidden; }
  /* Iluminación reactiva de plató según fase y tensión */
  .stage::before {
    content: ''; position: absolute; inset: 0; pointer-events: none; z-index: 0;
    background: radial-gradient(ellipse 68% 58% at 50% 44%, rgba(247, 201, 72, .12), transparent 72%);
    transition: opacity .6s var(--ease-out), background .6s var(--ease-out);
  }
  .bombo[data-tension='high'] .stage::before {
    background:
      radial-gradient(ellipse 75% 60% at 50% 46%, rgba(255, 79, 163, .22), transparent 70%),
      radial-gradient(ellipse 46% 42% at 50% 46%, rgba(247, 201, 72, .16), transparent 68%);
    animation: tension-glow 2.2s ease-in-out infinite alternate;
  }
  .bombo[data-phase='play'] .stage::before { opacity: 0; }
  .bombo[data-phase='reveal'] .stage::before,
  .bombo[data-phase='finished'] .stage::before {
    background: radial-gradient(ellipse 65% 55% at 50% 42%, rgba(247, 201, 72, .22), rgba(255, 79, 163, .08) 45%, transparent 72%);
  }
  @keyframes tension-glow { from { opacity: .65; } to { opacity: 1; } }

  /* Por encima de las reacciones, que suben por detrás del texto */
  .center { position: relative; z-index: 1; display: grid; justify-items: center; gap: 1rem; text-align: center; padding: 2rem 2rem calc(var(--fila-h) + 1rem); }
  .big { font-size: clamp(2.5rem, 6vw, 5rem); margin: 0; }
  .start { font-size: 1.8rem; padding: .6em 1.6em; animation: pulse 1.6s ease-in-out infinite; }
  @keyframes pulse { 50% { transform: scale(1.06); box-shadow: 0 4px 0 var(--gold-3), 0 0 40px rgba(247,201,72,.7); } }
  .bar { width: min(500px, 70vw); height: 14px; border-radius: 999px; background: var(--surface-strong); overflow: hidden; }
  .bar div, .progress div { height: 100%; background: linear-gradient(90deg, var(--gold), var(--pink)); transition: width .2s; }

  .topbar { position: absolute; top: 0; left: 0; right: 0; display: flex; gap: 1rem; align-items: center; padding: 1rem 1.5rem; z-index: 3; }
  .playing { font-family: var(--font-display); font-size: 1.3rem; }
  .playing strong { color: var(--gold); }
  .counter { font-family: var(--font-display); font-size: 1.3rem; color: var(--gold-2); }

  .pop { animation: pop .9s cubic-bezier(.2, 1.6, .4, 1) both; }
  @keyframes pop { from { transform: translateY(-120px) scale(.2) rotate(-200deg); opacity: 0; } to { transform: none; opacity: 1; } }
  .zona-bombo { position: relative; flex: none; }
  .cuerpo-bombo { transition: transform .6s cubic-bezier(.3, .7, .3, 1), opacity .6s; transform-origin: 50% var(--cy); }
  .atras .cuerpo-bombo { transform: scale(.62); opacity: .3; }
  .sale { position: absolute; left: 50%; top: var(--cy); transform: translate(-50%, -50%); z-index: 2; }
  .rotulo { position: absolute; left: 50%; transform: translateX(-50%); width: max-content; max-width: 90vw; display: grid; justify-items: center; z-index: 2; }
  .rotulo .big-hint { margin: .2rem 0 0; }
  .apodo { margin: 0; font-family: var(--font-display); font-size: clamp(1.4rem, 3vw, 2.4rem); color: var(--pink); animation: fadeup .6s .7s both; }
  .ballno { font-size: clamp(2.6rem, 6vw, 5rem); margin: 0; color: var(--gold-2); animation: fadeup .6s .5s both; }
  .big-hint { font-size: 1.4rem; animation: fadeup .6s .8s both; }
  .bignum { font-family: var(--font-display); font-size: clamp(3rem, 8vw, 6rem); line-height: 1; color: var(--gold); text-shadow: 0 0 30px rgba(247,201,72,.6); animation: fadeup .6s .2s both; }
  .corner { position: absolute; top: 4.5rem; left: 1.5rem; z-index: 2; }
  @keyframes fadeup { from { transform: translateY(20px); opacity: 0; } }

  .media {
    position: absolute; inset: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items: center;
    background: #05020d; overflow: hidden;
    contain: layout paint; will-change: clip-path;
    animation: portal-iris .54s var(--ease-out) both;
  }
  @keyframes portal-iris {
    0% { clip-path: circle(var(--r0, 84px) at var(--ox, 50%) var(--oy, 44%)); opacity: var(--o0, .35); }
    24% { opacity: 1; }
    100% { clip-path: circle(150% at var(--ox, 50%) var(--oy, 44%)); opacity: 1; }
  }
  /* La foto o el vídeo crecen desde la miniatura de la bola: el círculo y la imagen van a la par hasta
     que esta llega a su tamaño; después el círculo se abre hasta los bordes. */
  .media.nace { animation: portal-nace .9s both; }
  @keyframes portal-nace {
    0% { clip-path: circle(var(--r0) at var(--ox) var(--oy)); animation-timing-function: cubic-bezier(.5, 0, .3, 1); }
    62% { clip-path: circle(var(--r1) at 50% 50%); animation-timing-function: ease-in; }
    100% { clip-path: circle(150% at 50% 50%); }
  }
  /* Crece desde la miniatura de la bola hasta encajar entera (`scale: 1`), sin zoom ni recorte posterior. */
  .media.nace .kenburns { will-change: transform; animation: crece .9s both; }
  .media.nace .tapa { will-change: transform; animation: crece .9s both; }
  .media.nace .ambient { animation: ambient-in .9s both; }
  @keyframes ambient-in { 0%, 52% { opacity: 0; } 100% { opacity: 1; } }
  @keyframes crece {
    0% { translate: var(--nx) var(--ny); scale: var(--ns); animation-timing-function: cubic-bezier(.5, 0, .3, 1); }
    62%, 100% { translate: 0 0; scale: 1; }
  }
  .media.nace .iris-ring { animation: aro-nace .9s both; }
  @keyframes aro-nace {
    0% { transform: scale(.9); opacity: 1; animation-timing-function: cubic-bezier(.5, 0, .3, 1); }
    62% { transform: translate(calc(var(--nx) * -1), calc(var(--ny) * -1)) scale(calc(.9 / var(--ns))); opacity: .8; animation-timing-function: ease-in; }
    100% { transform: translate(calc(var(--nx) * -1), calc(var(--ny) * -1)) scale(calc(1.35 / var(--ns))); opacity: 0; }
  }
  .iris-ring {
    position: absolute; left: var(--ox, 50%); top: var(--oy, 44%);
    width: calc(var(--r0, 84px) * 2.2); height: calc(var(--r0, 84px) * 2.2);
    margin: calc(var(--r0, 84px) * -1.1) 0 0 calc(var(--r0, 84px) * -1.1);
    border-radius: 50%; pointer-events: none; z-index: 4; will-change: transform, opacity;
    border: 2.5px solid rgba(255, 229, 153, .88);
    background: radial-gradient(circle, transparent 62%, rgba(247, 201, 72, .24) 88%, transparent 100%);
    animation: iris-burst .56s var(--ease-out) both;
  }
  @keyframes iris-burst {
    0% { transform: scale(.85); opacity: 1; }
    55% { opacity: .75; }
    100% { transform: scale(6.5); opacity: 0; }
  }
  .ambient {
    position: absolute; inset: -10%; width: 120%; height: 120%; object-fit: cover;
    filter: blur(28px) saturate(1.4) brightness(.38); transform: translateZ(0);
    pointer-events: none; z-index: 0;
  }
  .media video, .media img:not(.ambient) {
    position: relative; z-index: 1; width: 100%; height: 100%; min-width: 0; min-height: 0; max-width: 100%; max-height: 100%;
    object-fit: contain;
  }
  /* El vídeo aparece ya quieto en su sitio, encima de su miniatura */
  .media video.espera { visibility: hidden; }
  .media img.tapa { position: absolute; inset: 0; }
  .media .tapa { animation: cinema-push .58s var(--ease-out) both; }
  @keyframes cinema-push { from { transform: scale(1.06); } to { transform: none; } }
  .kenburns { animation: none; }
  .progress { position: absolute; left: 0; right: 0; bottom: 0; height: 8px; background: rgba(255,255,255,.12); z-index: 3; }
  .ask {
    position: absolute; top: 4.2rem; left: 50%; transform: translateX(-50%); z-index: 3; font-family: var(--font-display);
    background: rgba(10, 4, 24, .68); border: 1px solid var(--border-gold); backdrop-filter: blur(10px);
    padding: .32em 1.15em; border-radius: 999px; color: var(--gold-2); font-size: 1.25rem;
    box-shadow: 0 8px 24px rgba(0, 0, 0, .4);
    animation: fadeup .4s .2s both;
  }
  .sello { position: absolute; top: 4.5rem; right: 1.5rem; z-index: 3; }
  .question { font-family: var(--font-display); font-size: 2rem; color: var(--gold-2); margin: 0; text-shadow: 0 4px 18px rgba(0, 0, 0, .5); animation: fadeup .45s .18s both; }

  /* Vuelo FLIP Shared-Element de la bola (centro → esquina y esquina → revelado) */
  :global(.flipping) {
    will-change: transform;
    animation: ball-flip .56s cubic-bezier(.22, 1.12, .36, 1) both;
  }
  @keyframes ball-flip {
    from { transform: translate(var(--flip-dx, 0px), var(--flip-dy, 0px)) scale(var(--flip-scale, 1)); opacity: var(--flip-o, 1); }
    45% { opacity: 1; }
    to { transform: none; }
  }

  /* Escenario musical: el vinilo nace expandiéndose desde el mismo círculo central de la bola */
  .audio-stage {
    position: relative; z-index: 1; display: grid; justify-items: center; gap: 1.3rem;
    padding-bottom: calc(var(--fila-h) * .35);
  }
  .vinyl-wrap {
    position: relative; width: min(300px, 34vh); height: min(300px, 34vh); display: grid; place-items: center;
    animation: vinyl-birth .58s var(--ease-spring) both;
  }
  .vinyl-wrap.vuela:not(:global(.flipping)) { animation: none; }
  .vinyl-wrap:global(.flipping) { animation: ball-flip .62s var(--ease-out) both; }
  @keyframes vinyl-birth {
    0% { transform: scale(.52) rotate(-32deg); opacity: .2; }
    100% { transform: none; opacity: 1; }
  }
  .ring { position: absolute; inset: -12px; width: calc(100% + 24px); height: calc(100% + 24px); transform: rotate(-90deg); }
  .ring circle { fill: none; stroke-width: 3.5; }
  .ring .track { stroke: rgba(255, 255, 255, .12); }
  .ring .fill { stroke: var(--gold); stroke-dasharray: 351.86; stroke-linecap: round; transition: stroke-dashoffset .25s linear; filter: drop-shadow(0 0 8px rgba(247, 201, 72, .55)); }
  .vinyl {
    position: relative; width: 100%; height: 100%; border-radius: 50%;
    background:
      conic-gradient(from 40deg, rgba(255, 255, 255, .14) 0 18deg, transparent 36deg 180deg, rgba(255, 255, 255, .12) 198deg 216deg, transparent 234deg),
      radial-gradient(circle, #181024 0 28%, #0a0612 30% 100%);
    box-shadow: 0 18px 50px rgba(0, 0, 0, .75), inset 0 0 0 2px rgba(247, 201, 72, .25);
    display: grid; place-items: center;
    animation: vinyl-spin 5.5s linear infinite;
  }
  .vinyl .grooves {
    position: absolute; inset: 7%; border-radius: 50%;
    background: repeating-radial-gradient(circle, transparent 0 4px, rgba(255, 248, 234, .06) 4.5px 5.5px);
  }
  .vinyl .label {
    position: relative; width: 36%; height: 36%; border-radius: 50%;
    background: radial-gradient(circle at 35% 30%, #ffe9a8, var(--gold) 65%, var(--gold-3));
    box-shadow: 0 0 0 4px rgba(10, 5, 24, .7), inset 0 2px 6px rgba(255, 255, 255, .5);
    display: grid; place-items: center;
  }
  .vinyl .label span { font-family: var(--font-display); font-size: clamp(2rem, 5vh, 3.4rem); color: #241040; line-height: 1; }
  @keyframes vinyl-spin { to { transform: rotate(360deg); } }

  /* Tarjeta editorial para citas / textos con barrido dorado de apertura */
  .quote-stage {
    position: relative; z-index: 1; width: min(920px, 84%); padding: clamp(2rem, 5vh, 3.8rem) clamp(2rem, 5vw, 4rem);
    border-radius: 28px; overflow: hidden;
    background: linear-gradient(155deg, rgba(16, 46, 33, .92), rgba(9, 13, 17, .96));
    border: 1px solid var(--border-gold);
    box-shadow: 0 24px 70px rgba(0, 0, 0, .65), inset 0 1px 0 rgba(255, 235, 170, .25);
    animation: quote-unfold .54s var(--ease-out) both;
  }
  .quote-stage::after {
    content: ''; position: absolute; inset: -30%; pointer-events: none;
    background: linear-gradient(115deg, transparent 38%, rgba(255, 229, 153, .22) 50%, transparent 62%);
    animation: sheen .85s .15s var(--ease-out) both;
  }
  @keyframes quote-unfold { from { opacity: 0; transform: scale(.86) translateY(14px); } to { opacity: 1; transform: none; } }
  @keyframes sheen { from { transform: translateX(-85%); } to { transform: translateX(85%); } }
  .qmark {
    position: absolute; left: 1.4rem; top: -.35rem; font-family: Georgia, serif; font-size: 6rem; line-height: 1;
    color: rgba(247, 201, 72, .22); pointer-events: none;
  }
  .quote {
    margin: 0; font-size: clamp(1.7rem, 4vw, 3.4rem); line-height: 1.28; text-align: center; color: var(--gold-2);
    font-weight: 600; text-wrap: balance;
  }
  .eq { display: flex; gap: 10px; align-items: flex-end; height: min(86px, 11vh); animation: fadeup .45s .14s both; }
  .eq span {
    width: 14px; border-radius: 999px; background: linear-gradient(0deg, var(--pink), var(--gold));
    animation: eq .82s ease-in-out infinite alternate; animation-delay: calc(var(--i) * -.13s); height: 20%;
  }
  .paused .eq span,
  .paused .vinyl,
  .paused .vinyl-wrap,
  .paused .media,
  .paused .iris-ring,
  .paused .quote-stage,
  .paused .quote-stage::after,
  .paused :global(.flipping),
  .paused .kenburns,
  .paused .tapa,
  .paused .ambient,
  .paused :global(.salida),
  .paused :global(.salida *) { animation-play-state: paused; }
  @keyframes eq { to { height: 100%; } }
  .floating { position: absolute; bottom: 2rem; z-index: 3; }

  .reveal { animation: reveal-in .46s var(--ease-out) both; }
  @keyframes reveal-in { from { opacity: 0; } to { opacity: 1; } }
  .frame-in { animation: frame-in .55s var(--ease-spring) both; }
  @keyframes frame-in { from { opacity: 0; transform: scale(.82) translateY(20px); } to { opacity: 1; transform: none; } }
  .reveal .title { max-width: min(62vw, 780px); text-wrap: balance; font-size: clamp(2rem, 4.4vw, 3.5rem); margin: .4rem 0 0; color: var(--text); animation: fadeup .55s .22s both; }
  .disco, .reveal-frame { position: relative; margin: 0 42px 24px 0; }
  .disco img {
    display: block; width: min(270px, 28vh); aspect-ratio: 1; object-fit: cover; border-radius: 20px;
    border: 2px solid var(--border-gold);
    box-shadow: 0 18px 56px rgba(0, 0, 0, .6), 0 0 36px rgba(247, 201, 72, .2);
  }
  .reveal-frame img {
    display: block; max-width: min(460px, 46vw); max-height: min(310px, 32vh); width: auto; height: auto; object-fit: contain;
    border-radius: 20px; border: 2px solid var(--border-gold); background: rgba(0, 0, 0, .4);
    box-shadow: 0 18px 56px rgba(0, 0, 0, .6), 0 0 34px rgba(247, 201, 72, .18);
  }
  .disco .bola, .reveal-frame .bola { position: absolute; right: -48px; bottom: -28px; }
  .pista { margin: 0; font-size: clamp(1.25rem, 2.3vw, 1.95rem); font-weight: 600; color: var(--gold-2); animation: fadeup .55s .35s both; }
  .reveal-meta { display: flex; gap: .5rem; flex-wrap: wrap; justify-content: center; animation: fadeup .5s .45s both; }
  .rx-chip { background: rgba(255, 79, 163, .22); border-color: rgba(255, 79, 163, .5); color: #ffd4eb; }
  .bingo-gala { gap: .8rem; }
  .bingo-cast { display: flex; gap: 1.4rem; justify-content: center; align-items: flex-end; margin-bottom: .3rem; }
  .winners { font-family: var(--font-display); font-size: 2.5rem; color: var(--gold-2); margin: 0; }
  .names { font-size: 2rem; font-weight: 700; margin: 0; }

  .pause-overlay {
    position: absolute; inset: 0; z-index: 5; border-radius: 0; background: rgba(7, 10, 14, .72); backdrop-filter: blur(8px); color: var(--gold);
    font-family: var(--font-display); font-size: 3rem; box-shadow: none; justify-content: center;
  }
  .celebration {
    position: absolute; z-index: 6; top: 42%; left: 50%; transform: translate(-50%, -50%);
    display: grid; justify-items: center; gap: .6rem; text-align: center;
    padding: 1.6rem 2.6rem; border-radius: 28px;
    background: linear-gradient(160deg, rgba(16, 52, 36, .94), rgba(10, 13, 18, .96));
    border: 2px solid var(--gold);
    box-shadow: 0 24px 70px rgba(0, 0, 0, .7), 0 0 60px rgba(240, 193, 75, .35);
    backdrop-filter: blur(12px);
    animation: cel-pop 4s var(--ease-out) both; width: min(860px, 88%);
  }
  .cel-txt {
    font-family: var(--font-display); font-size: clamp(2rem, 5vw, 4rem); color: var(--gold);
    text-shadow: 0 0 36px rgba(247, 201, 72, .85), 0 5px 0 var(--gold-3); line-height: 1.15;
  }
  @keyframes cel-pop {
    0% { transform: translate(-50%, -44%) scale(.75); opacity: 0; }
    12% { transform: translate(-50%, -50%) scale(1.03); opacity: 1; }
    20%, 84% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
    100% { transform: translate(-50%, -54%) scale(.96); opacity: 0; }
  }
  .controls {
    position: absolute; bottom: calc(var(--fila-h) + .6rem); left: 50%; transform: translateX(-50%); display: flex; gap: .45rem; z-index: 7;
    background: rgba(10, 14, 18, .82); border: 1px solid var(--border); backdrop-filter: blur(12px);
    padding: .45rem .55rem; border-radius: 999px; opacity: 0; transition: opacity .3s;
    box-shadow: 0 12px 32px rgba(0, 0, 0, .5);
  }
  .controls.visible { opacity: 1; }
  .controls.abajo { bottom: 1.2rem; }

  .live { font-size: 1.1rem; filter: grayscale(1); opacity: .45; }
  .live.on { filter: none; opacity: 1; }
  .live-ready { margin: 0; }
  .live-ready.on { color: var(--green); }
  .cantos { position: absolute; top: 4.5rem; right: 1.5rem; z-index: 8; display: grid; gap: .5rem; justify-items: end; }
  .canto {
    background: linear-gradient(135deg, #ff63b1, var(--pink)); color: #fff; font-family: var(--font-display); font-size: 1.35rem; padding: .5em 1.05em;
    border-radius: 999px; box-shadow: 0 10px 30px rgba(255, 79, 163, .45); animation: fadeup .4s both;
  }

  .side {
    background: rgba(8, 12, 15, .64); backdrop-filter: blur(10px); border-left: 1px solid var(--border);
    padding: 1rem; overflow: auto; transition: opacity .45s var(--ease-out);
  }
  .side.dim { opacity: .42; }
  .side h3 { font-size: .95rem; display: flex; gap: .5rem; align-items: center; margin-bottom: .5rem; }
  .side-bar { height: 5px; border-radius: 999px; background: var(--surface-strong); overflow: hidden; margin-bottom: .75rem; }
  .side-bar div { height: 100%; background: linear-gradient(90deg, var(--gold), var(--pink)); transition: width .35s var(--ease-out); }
  .radar {
    margin: -.3rem 0 1rem; padding: .55rem .65rem; border-radius: 12px;
    background: rgba(255, 79, 163, .12); border: 1px solid rgba(255, 79, 163, .36);
    display: grid; gap: .4rem;
  }
  .radar-tit { font-size: .78rem; font-weight: 700; color: var(--gold-2); letter-spacing: .02em; }
  .radar-chips { display: flex; flex-wrap: wrap; gap: .3rem; }
  .chip.hot { background: rgba(247, 201, 72, .22); border-color: rgba(247, 201, 72, .45); color: #fff6d1; font-size: .76rem; }
  .board { display: grid; grid-template-columns: repeat(10, minmax(0, 1fr)); gap: 3px; margin-bottom: 1.2rem; }
  .board .cell {
    position: relative; overflow: hidden; aspect-ratio: 1; display: grid; place-items: center; border-radius: 50%; background: var(--surface);
    font-family: var(--font-display); font-size: clamp(.62rem, .8vw, .95rem); color: var(--text-dim); border: 1px solid transparent; min-width: 0;
  }
  .board .cell.on { background: linear-gradient(180deg, var(--gold-2), var(--gold)); color: #2a1600; }
  .board .cell.has-thumb { color: #fff; border-color: var(--gold); }
  .board .cell .cthumb { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: .76; pointer-events: none; }
  .board .cell .cnum { position: relative; z-index: 1; line-height: 1; }
  .board .cell.has-thumb .cnum { text-shadow: 0 1px 4px #000, 0 0 6px #000; }
  .board .cell.just { animation: just 1s ease-in-out 3; border-color: var(--pink); }
  @keyframes just { 50% { transform: scale(1.08); box-shadow: 0 0 24px var(--pink); } }
  .history { display: grid; gap: .45rem; }
  .hist { display: flex; align-items: center; gap: .6rem; font-size: .85rem; line-height: 1.2; }
  .hist:not(:first-child) { opacity: .7; }

  /* ---- fila de personajes: teatrillo de feria al pie del escenario ---- */
  .presentador { position: absolute; left: 10px; bottom: 26px; z-index: 5; pointer-events: none; }
  .fila.con-pres { left: var(--pres-w); }
  .fila.con-pres .mostrador { left: calc(-1 * var(--pres-w)); }
  .fila {
    position: absolute; left: 0; right: 0; bottom: 0; height: var(--fila-h); z-index: 4; pointer-events: none;
    transition: transform .6s cubic-bezier(.3, 1.2, .4, 1);
  }
  /* Agachados: asoman hasta los ojos (≈ 0,8 × ancho) para tapar lo mínimo del contenido */
  .fila.agachados { transform: translateY(calc(var(--fila-h) - 14px - var(--pw) * .82)); }
  .sitio {
    position: absolute; bottom: 30px; transform: translateX(-50%); display: grid; justify-items: center; z-index: 3;
    transition: transform .4s cubic-bezier(.3, 1.4, .4, 1);
  }
  .sitio.atras { bottom: calc(30px + var(--pw) * 1.38 * .45); z-index: 2; }
  .sitio.activo { z-index: 4; }
  .fila.agachados .sitio.activo { transform: translate(-50%, calc(var(--pw) * -.7)); }
  .nombre {
    position: absolute; top: 100%; margin-top: 7px; max-width: calc(var(--pw) * 1.5); overflow: hidden; text-overflow: ellipsis;
    white-space: nowrap; font-weight: 700; font-size: clamp(11px, calc(var(--pw) * .16), 16px); color: #ffe9b0; line-height: 1;
    text-shadow: 0 1px 0 #5a0d2c;
  }
  .sitio.atras .nombre {
    top: auto; bottom: calc(100% - var(--pw) * .2); margin: 0; color: var(--text-dim); font-weight: 600;
    font-size: clamp(10px, calc(var(--pw) * .14), 14px); text-shadow: 0 1px 3px #000;
  }
  .sitio.m-cerca .nombre { color: #fff6b0; }
  .fila.dos .nombre { max-width: calc(var(--pw) * 1.08); }
  .foco {
    position: absolute; left: 50%; bottom: -6px; width: calc(var(--pw) * 1.5); height: calc(var(--pw) * 3.2); transform: translateX(-50%);
    background: linear-gradient(to top, rgba(255, 230, 102, .45), rgba(255, 230, 102, 0));
    clip-path: polygon(0 100%, 100% 100%, 72% 0, 28% 0); z-index: -1; animation: foco 1.2s ease-in-out infinite alternate;
  }
  .mostrador {
    position: absolute; left: 0; right: 0; bottom: 0; height: 30px; z-index: 1;
    background:
      radial-gradient(circle at 50% 4px, #fff6b0 0 2.5px, rgba(255, 214, 90, .5) 3.5px, transparent 7px) 0 0 / 28px 30px repeat-x,
      linear-gradient(#6b2f14, #3d1808);
    border-top: 2px solid #f7c948; box-shadow: 0 -6px 24px rgba(0, 0, 0, .55);
  }
  .auna {
    font-family: var(--font-display); font-size: 1.1rem; color: #2a1600; background: var(--gold); padding: .2em .7em; border-radius: 999px;
    animation: latido 1s ease-in-out infinite;
  }
  @keyframes foco { from { opacity: .55; } to { opacity: 1; } }
  @keyframes latido { 50% { transform: scale(1.07); } }
  @media (prefers-reduced-motion: reduce) {
    .foco, .auna, .vinyl, .vinyl-wrap, .stage::before, .reveal, .frame-in, .quote-stage, .quote-stage::after, .media .tapa, .media .ambient, :global(.flipping) { animation: none; }
    .iris-ring { display: none; }
    .media { animation: reveal-in .18s ease-out both; }
    .fila, .sitio { transition: none; }
  }

  .modal { position: fixed; inset: 0; z-index: 20; background: rgba(5, 8, 12, .8); display: grid; place-items: center; padding: 1rem; }
  .box { width: min(760px, 96vw); max-height: 94vh; overflow: auto; background: #10171a; }
  .vcard { margin: 1rem 0; }
  .big-msg { font-size: 1.3rem; font-weight: 700; }
  .row label { margin: 0; }
</style>
