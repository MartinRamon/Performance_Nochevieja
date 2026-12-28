<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { backend } from '../lib/backend';
  import { COLS, ROWS, generateCards, type Card } from '../lib/cards';
  import { burst } from '../lib/fx';
  import { LivePlayer, REACCIONES, type CantoKind, type LiveState, type LiveStatus } from '../lib/live';
  import type { PublicEvent } from '../lib/types';
  import BingoCard from '../components/BingoCard.svelte';
  import Personaje, { type Reaccion } from '../components/Personaje.svelte';
  import TotemPicker from '../components/TotemPicker.svelte';
  import { moodText, totemDef, totemStatus } from '../lib/totems';

  let { slug, fixedNumber }: { slug: string; fixedNumber: number | null } = $props();

  function readStorage(key: string): string | null {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function writeStorage(key: string, val: string) {
    try { localStorage.setItem(key, val); } catch { /* cuota llena o modo privado */ }
  }
  function readJson<T>(key: string): T | null {
    const raw = readStorage(key);
    if (!raw) return null;
    try { return JSON.parse(raw) as T; } catch { return null; }
  }

  let ev = $state<PublicEvent | null>(null);
  let error = $state('');
  let number = $state<number | null>(null);
  let name = $state(readStorage('bingo:player') ?? '');
  let busy = $state(false);
  const emptyMarks = () => Array.from({ length: ROWS }, () => Array(COLS).fill(false) as boolean[]);
  let marks = $state<boolean[][]>(emptyMarks());
  let shout = $state<string | null>(null);
  let shoutSent = $state<'sending' | 'sent' | 'failed' | null>(null);
  let shoutAt = 0;
  // Tiempo real (opcional: sin él se sigue marcando a mano)
  let live = $state.raw<LivePlayer | null>(null);
  let liveStatus = $state<LiveStatus>('connecting');
  let liveState = $state.raw<LiveState | null>(null);
  const lastBall = $derived(liveState?.drawn.at(-1) ?? null);
  // Tótem: se elige al pedir el cartón; el token (privado, en este móvil) permite cambiarlo.
  let totem = $state<string | null>(null);
  let token = $state<string | null>(null);
  let pickTotem = $state<string | null>(null);
  let changing = $state(false);
  let reac = $state<Reaccion | null>(null);
  let tapTimes: number[] = [];
  let tapHint = $state('');
  // Reacciones: solo mientras la TV muestra un contenido recién revelado
  const NOMBRE_REACCION = ['Risa', 'Susto', 'Fuego', 'Uvas', 'Brindis'];
  const reaccionar = $derived(liveStatus === 'online' && liveState?.phase === 'playing' && liveState.rx != null);
  let ecos = $state<{ id: number; i: number; dx: number }[]>([]);
  let ecoSeq = 0;
  const ecoTimers = new Set<ReturnType<typeof setTimeout>>();
  let wakeLock: { release?: () => Promise<void> } | null = null;

  const mineKey = $derived(`bingo:mycard:${slug}`);
  const marksKey = $derived(ev?.card_seed && number ? `bingo:marks:${slug}:${ev.card_seed}:${number}` : '');
  const card = $derived.by((): Card | null => {
    if (!ev?.card_seed || !number || !Number.isInteger(number) || number < 1 || number > ev.num_cards) return null;
    return generateCards(number, ev.card_seed)[number - 1] ?? null;
  });
  // Filas completas según lo que ha marcado el propio jugador (orientativo).
  const myRows = $derived(card
    ? card.grid.flatMap((row, r) => (row.every((n, c) => n == null || marks[r]?.[c]) ? [r] : []))
    : []);

  async function load() {
    error = '';
    try {
      ev = await backend.getPublicEvent(slug);
      if (!ev.frozen) return;
      if (fixedNumber != null) {
        if (!Number.isInteger(fixedNumber) || fixedNumber < 1 || fixedNumber > ev.num_cards) {
          error = Number.isFinite(fixedNumber) ? `El cartón nº ${fixedNumber} no existe.` : 'El número de cartón no es válido.';
          return;
        }
        number = fixedNumber;
      }
      const mine = readJson<{ number?: number; seed?: string; token?: string; totem?: string }>(mineKey);
      if (mine && mine.seed === ev.card_seed && Number.isInteger(mine.number) && (!fixedNumber || fixedNumber === mine.number)) {
        number = mine.number!;
        totem = totemDef(mine.totem) ? mine.totem! : null;
        token = typeof mine.token === 'string' ? mine.token : null;
      }
    } catch (e) {
      error = (e as Error).message;
    }
  }

  $effect(() => {
    if (!marksKey) return;
    const saved = readJson<boolean[][]>(marksKey);
    marks = Array.isArray(saved) && saved.length === ROWS && saved.every((r) => Array.isArray(r) && r.length === COLS) ? saved : emptyMarks();
  });

  $effect(() => {
    if (liveStatus === 'online') tapHint = '';
  });

  async function claim(e: Event) {
    e.preventDefault();
    busy = true; error = '';
    try {
      writeStorage('bingo:player', name.trim());
      const c = await backend.claimCard(slug, name.trim(), pickTotem);
      // El token permite cambiar el tótem de este cartón más adelante.
      writeStorage(mineKey, JSON.stringify({ number: c.number, seed: ev!.card_seed, token: c.token, totem: pickTotem }));
      number = c.number; token = c.token; totem = pickTotem;
      burst(0.7);
    } catch (err) {
      error = (err as Error).message;
    } finally {
      busy = false;
    }
  }

  function toggle(r: number, c: number) {
    marks[r][c] = !marks[r][c];
    writeStorage(marksKey, JSON.stringify(marks));
    navigator.vibrate?.(15);
  }
  function clearMarks() {
    if (!confirm('¿Borrar todas las marcas?')) return;
    marks = emptyMarks();
    writeStorage(marksKey, JSON.stringify(marks));
  }
  const status = $derived(card && liveState ? totemStatus(card.grid, liveState.drawn, liveState.line.length > 0, {
    line: !!number && liveState.line.includes(number), bingo: !!number && liveState.bingo.includes(number),
  }) : null);

  // Cada toque se ve al momento en el móvil; a la pantalla llegan agrupados (como mucho uno por segundo).
  function tapTotem() {
    if (!number) return;
    const t = performance.now();
    tapTimes = [...tapTimes.filter((x) => t - x < 1200), t];
    reac = { seq: (reac?.seq ?? 0) + 1, n: tapTimes.length };
    tapHint = live?.toque(number) ? '' : 'Sin conexión con el bombo: solo lo ves tú.';
  }
  function reaccion(i: number) {
    if (!number || !live?.reaccion(number, i)) return;
    navigator.vibrate?.(10);
    // Se ve al momento en el móvil; a la pantalla llega agrupada con los toques.
    const id = ++ecoSeq;
    ecos = [...ecos.slice(-11), { id, i, dx: (id * 37) % 40 - 20 }];
    const tm = setTimeout(() => { ecoTimers.delete(tm); ecos = ecos.filter((x) => x.id !== id); }, 900);
    ecoTimers.add(tm);
  }
  async function saveTotem(e: Event) {
    e.preventDefault();
    if (!number || !pickTotem) return;
    busy = true; error = '';
    try {
      await backend.setCardTotem(slug, number, token, pickTotem);
      totem = pickTotem; changing = false;
      const mine = readJson<Record<string, unknown>>(mineKey);
      if (mine) writeStorage(mineKey, JSON.stringify({ ...mine, totem }));
    } catch (err) {
      error = (err as Error).message;
    } finally {
      busy = false;
    }
  }

  async function doShout(kind: CantoKind) {
    shout = kind === 'linea' ? '¡LÍNEA!' : '¡BINGO!';
    shoutAt = performance.now();
    burst(1);
    navigator.vibrate?.([80, 60, 80]);
    if (!live || !number) { shoutSent = 'failed'; return; }
    if (live.enEnfriamiento(kind)) { shoutSent = 'sent'; return; }
    shoutSent = 'sending';
    shoutSent = (await live.canto(number, kind)) ? 'sent' : 'failed';
  }
  function closeShout() {
    if (performance.now() - shoutAt < 600) return;
    shout = null;
  }
  function onKey(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    if (shout) shout = null;
    else if (changing) changing = false;
  }

  async function acquireWakeLock() {
    if (document.visibilityState !== 'visible') return;
    try { wakeLock = await (navigator as any).wakeLock?.request('screen') ?? null; } catch { /* opcional */ }
  }
  function onVisibility() {
    if (document.visibilityState === 'visible') acquireWakeLock();
  }

  $effect(() => {
    const seed = ev?.card_seed;
    if (!seed || !number) return;
    const lp = new LivePlayer(backend.openLive(slug, 'player'), seed);
    lp.onChange(() => { liveStatus = lp.status; liveState = lp.state; });
    live = lp;
    return () => { lp.close(); live = null; };
  });

  onMount(() => {
    load();
    acquireWakeLock();
    document.addEventListener('visibilitychange', onVisibility);
  });
  onDestroy(() => {
    document.removeEventListener('visibilitychange', onVisibility);
    wakeLock?.release?.().catch(() => {});
    for (const tm of ecoTimers) clearTimeout(tm);
    ecoTimers.clear();
  });
</script>

<svelte:window onkeydown={onKey} />

<main class="container narrow player">
  {#if error}<p class="error">{error}</p>{/if}
  {#if !ev}
    {#if !error}<p>Cargando…</p>{/if}
  {:else if !ev.frozen}
    <h1>{ev.name}</h1>
    <p class="warn">Los cartones todavía no están listos. Vuelve a intentarlo en un rato.</p>
    <button onclick={load}>Reintentar</button>
  {:else if !number}
    <h1>{ev.name}</h1>
    <form class="card-panel" onsubmit={claim}>
      <h3>Pide tu cartón</h3>
      <label for="pn">Tu nombre</label>
      <input id="pn" bind:value={name} maxlength="40" placeholder="Para que el organizador sepa de quién es" />
      <TotemPicker bind:value={pickTotem} />
      <p class="hint">Saldrá en la pantalla grande, cambiará según cómo te vaya y será tu marca en el cartón.</p>
      <div class="row" style="margin-top:1rem"><button type="submit" disabled={busy || !pickTotem}>{busy ? 'Asignando…' : pickTotem ? 'Dame un cartón' : 'Elige un tótem'}</button></div>
    </form>
  {:else if card}
    <h2 class="evname">{ev.name}</h2>
    {#if totem}
      <div class="me">
        <button class="tap" onclick={tapTotem} aria-label="Tocar mi personaje: reacciona en la pantalla grande">
          <Personaje id={totem} mood={status?.mood ?? 'reposo'} crown={status?.crown ?? null} size={92} react={reac} />
        </button>
        <div class="grow">
          <strong>{status ? moodText(status) : totemDef(totem)?.name}</strong>
          <span class="hint">{tapHint || (liveStatus === 'online' ? 'Tócalo: reacciona en la pantalla grande. Varios toques seguidos, reacción más grande.' : '')}</span>
          {#if token}<button class="secondary small" onclick={() => { pickTotem = totem; changing = true; }}>Cambiar tótem</button>{/if}
        </div>
      </div>
    {:else if token}
      <button class="secondary small" onclick={() => { pickTotem = null; changing = true; }}>Elegir tótem</button>
    {/if}
    <div class="reacs" class:abiertas={reaccionar}>
      <p class="hint">{reaccionar ? '¡Reacciona! Sale en la pantalla grande' : 'Podrás reaccionar cuando se revele un contenido'}</p>
      <div class="emojis">
        {#each REACCIONES as e, i (e)}
          <button type="button" disabled={!reaccionar} onclick={() => reaccion(i)} aria-label="Reaccionar: {NOMBRE_REACCION[i]}">
            <span aria-hidden="true">{e}</span>
            {#each ecos.filter((x) => x.i === i) as x (x.id)}<span class="eco" style="--dx:{x.dx}px" aria-hidden="true">{e}</span>{/each}
          </button>
        {/each}
      </div>
    </div>
    <BingoCard number={number} grid={card.grid} series={card.series} marked={marks} winningRows={myRows} eventName={ev.name} {totem} interactive onToggle={toggle} />
    <p class="live hint" class:on={liveStatus === 'online'}>
      {#if liveStatus === 'online'}
        📡 Conectado al bombo{#if liveState?.drawn.length}{` · han salido ${liveState.drawn.length} · última: `}<strong>{lastBall}</strong>{/if}
      {:else if liveStatus === 'connecting'}📡 Conectando con el bombo…
      {:else}Sin conexión con el bombo: puedes seguir marcando a mano.{/if}
    </p>
    <p class="hint">Toca un número cuando lo canten en la pantalla. Línea: una fila completa; bingo: los 15 números.</p>
    <div class="row shout-btns">
      <button class="pink grow" onclick={() => doShout('linea')}>¡LÍNEA!</button>
      <button class="grow" onclick={() => doShout('bingo')}>¡BINGO!</button>
    </div>
    <p class="row foot"><span class="hint grow">{myRows.length ? `Tienes ${myRows.length} fila(s) completa(s) marcada(s).` : ''}</span><button class="secondary small" onclick={clearMarks}>Borrar marcas</button></p>
  {/if}
</main>

{#if changing}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_noninteractive_element_interactions -->
  <div class="modal" role="dialog" aria-modal="true" tabindex="-1" aria-label="Cambiar tótem" onclick={(e) => { if (e.target === e.currentTarget) changing = false; }}>
    <form class="card-panel box" onsubmit={saveTotem}>
      <TotemPicker bind:value={pickTotem} label="Elige otro tótem" />
      <div class="row" style="margin-top:1rem">
        <button type="submit" disabled={busy || !pickTotem}>Guardar tótem</button>
        <button type="button" class="secondary" onclick={() => (changing = false)}>Cancelar</button>
      </div>
    </form>
  </div>
{/if}

{#if shout}
  <button class="shout" onclick={closeShout}>
    <span class="what">{shout}</span>
    <span class="num">Cartón nº {number}</span>
    <span class="hint">{shoutSent === 'sent' ? '✓ Aviso enviado a la pantalla' : shoutSent === 'sending' ? 'Avisando a la pantalla…' : 'Enséñaselo al organizador'} · toca para cerrar</span>
  </button>
{/if}

<style>
  .player { padding-top: 1rem; }
  .evname { text-align: center; color: var(--gold); font-size: 1.2rem; }
  .shout-btns { margin-top: 1rem; }
  .me { display: flex; align-items: center; gap: .9rem; margin: 0 0 .8rem; }
  .me .grow { display: grid; gap: .2rem; justify-items: start; }
  .me strong { font-size: 1.05rem; }
  .tap { padding: 1.4rem 0 0; background: none; box-shadow: none; border-radius: 16px; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
  .tap:active { transform: none; }
  /* Ocupa siempre su sitio: así el cartón no se mueve justo cuando se va a marcar */
  .reacs { margin: 0 0 .8rem; }
  .reacs p { margin: 0 0 .3rem; text-align: center; }
  .reacs.abiertas p { color: var(--gold-2); }
  .emojis { display: grid; grid-template-columns: repeat(5, 1fr); gap: .4rem; }
  .emojis button {
    position: relative; justify-content: center; padding: .25em 0; font-size: 1.7rem; line-height: 1.3; border-radius: 14px; background: var(--surface-strong);
    box-shadow: none; touch-action: manipulation; -webkit-tap-highlight-color: transparent; transition: background .3s, opacity .3s;
  }
  .emojis button:disabled { opacity: .35; filter: grayscale(1); }
  .abiertas .emojis button { background: rgba(255, 79, 163, .32); }
  .emojis button:active:not(:disabled) { transform: scale(.92); }
  .eco { position: absolute; left: 0; right: 0; top: 0; pointer-events: none; animation: eco .9s ease-out both; }
  @keyframes eco { to { transform: translate(var(--dx), -90px) scale(1.4); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .eco { display: none; } }
  .modal { position: fixed; inset: 0; z-index: 25; background: rgba(5,2,18,.8); display: grid; place-items: center; padding: 1rem; }
  .box { width: min(440px, 96vw); background: #1b0b33; }
  .live { text-align: center; margin: .6rem 0 0; }
  .live.on { color: var(--green); }
  .shout-btns button { justify-content: center; font-family: var(--font-display); font-size: 1.4rem; padding: .7em; }
  .foot { margin-top: 1rem; }
  .shout {
    position: fixed; inset: 0; z-index: 30; border-radius: 0; display: grid; place-content: center; gap: 1rem; text-align: center;
    background: radial-gradient(circle, #5a1470, #0a0520); color: var(--gold); box-shadow: none;
  }
  .shout .what { font-family: var(--font-display); font-size: 18vw; text-shadow: 0 0 40px rgba(247,201,72,.8); animation: throb .8s ease-in-out infinite alternate; }
  .shout .num { font-family: var(--font-display); font-size: 9vw; color: #fff; }
  @keyframes throb { to { transform: scale(1.08); } }
</style>
