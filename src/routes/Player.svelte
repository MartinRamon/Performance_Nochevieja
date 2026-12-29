<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { backend } from '../lib/backend';
  import { COLS, NUMBERS_PER_CARD, NUMBERS_PER_ROW, ROWS, TOTAL_BALLS, generateCards, type Card } from '../lib/cards';
  import { burst } from '../lib/fx';
  import { LivePlayer, REACCIONES, type CantoKind, type LiveState, type LiveStatus } from '../lib/live';
  import { diagnoseShout, type ShoutCheck } from '../lib/playerCheck';
  import { showToast } from '../lib/toast.svelte';
  import type { PublicEvent } from '../lib/types';
  import BingoCard from '../components/BingoCard.svelte';
  import Personaje, { type Reaccion } from '../components/Personaje.svelte';
  import TotemPicker from '../components/TotemPicker.svelte';
  import { evoStage, moodText, totemDef, totemStatus } from '../lib/totems';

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

  const ALL_BALLS = Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1);
  let ev = $state<PublicEvent | null>(null);
  let error = $state('');
  let number = $state<number | null>(null);
  let name = $state(readStorage('bingo:player') ?? '');
  let busy = $state(false);
  const emptyMarks = () => Array.from({ length: ROWS }, () => Array(COLS).fill(false) as boolean[]);
  let marks = $state<boolean[][]>(emptyMarks());
  let shout = $state<string | null>(null);
  let shoutSent = $state<'sending' | 'sent' | 'failed' | null>(null);
  let shoutCheck = $state<ShoutCheck | null>(null);
  let shoutAt = 0;
  let historyOpen = $state(false);
  // Tiempo real (opcional: sin él se sigue marcando a mano)
  let live = $state.raw<LivePlayer | null>(null);
  let liveStatus = $state<LiveStatus>('connecting');
  let liveState = $state.raw<LiveState | null>(null);
  const lastBall = $derived(liveState?.drawn.at(-1) ?? null);
  const drawnSet = $derived(new Set(liveState?.drawn ?? []));
  const recentBalls = $derived(liveState ? liveState.drawn.slice().reverse().slice(0, 6) : []);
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
  const cardNums = $derived(new Set(card ? card.grid.flat().filter((n): n is number => n != null) : []));
  const lastBallOnCard = $derived(lastBall != null && cardNums.has(lastBall));
  // Filas completas y a un número según las marcas manuales (orientativo).
  const rowCounts = $derived(card
    ? card.grid.map((row, r) => row.reduce<number>((acc, n, c) => acc + (n != null && marks[r]?.[c] ? 1 : 0), 0))
    : []);
  const myRows = $derived(rowCounts.flatMap((n, r) => (n === NUMBERS_PER_ROW ? [r] : [])));
  const almostRows = $derived(rowCounts.flatMap((n, r) => (n === NUMBERS_PER_ROW - 1 ? [r] : [])));
  const markedTotal = $derived(rowCounts.reduce((a, b) => a + b, 0));
  const pickedDef = $derived(totemDef(pickTotem));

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
      showToast(`Cartón nº ${c.number} listo. ¡Mucha suerte!`, { tone: 'ok' });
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
    if (!markedTotal) return;
    const prev = marks.map((r) => [...r]);
    marks = emptyMarks();
    writeStorage(marksKey, JSON.stringify(marks));
    showToast('Marcas borradas.', {
      tone: 'info',
      actionLabel: 'Deshacer',
      onAction: () => {
        marks = prev;
        writeStorage(marksKey, JSON.stringify(marks));
      },
    });
  }
  const status = $derived(card && liveState ? totemStatus(card.grid, liveState.drawn, liveState.line.length > 0, {
    line: !!number && liveState.line.includes(number), bingo: !!number && liveState.bingo.includes(number),
  }) : null);

  let prevLevel: number | null = null;
  $effect(() => {
    if (!status) { prevLevel = null; return; }
    if (prevLevel !== null && status.level > prevLevel) {
      const st = evoStage(status.level);
      reac = { seq: (reac?.seq ?? 0) + 1, n: 3, say: `¡${st.label}!` };
      showToast(`✨ Tu tótem sube a Nv. ${st.level} · ${st.label} (${st.detail})`, { tone: 'ok' });
    }
    prevLevel = status.level;
  });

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
      showToast('Tótem actualizado.', { tone: 'ok' });
    } catch (err) {
      error = (err as Error).message;
    } finally {
      busy = false;
    }
  }

  async function doShout(kind: CantoKind) {
    shout = kind === 'linea' ? '¡LÍNEA!' : '¡BINGO!';
    shoutCheck = card && liveState ? diagnoseShout(card, marks, liveState.drawn, kind) : null;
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
    else if (historyOpen) historyOpen = false;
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
    {#if !error}<p class="hint">Cargando…</p>{/if}
  {:else if !ev.frozen}
    <h1>{ev.name}</h1>
    <p class="warn">Los cartones todavía no están listos. Vuelve a intentarlo en un rato.</p>
    <button onclick={load}>Reintentar</button>
  {:else if !number}
    <div class="onboard">
      <span class="eyebrow">Ficha de jugador</span>
      <h1>{ev.name}</h1>
      <form class="card-panel" onsubmit={claim}>
        <label for="pn">Tu nombre</label>
        <input id="pn" bind:value={name} maxlength="40" placeholder="Ej.: Marta" autocomplete="given-name" />
        <TotemPicker bind:value={pickTotem} />

        {#if pickedDef}
          <div class="seal-preview" transition:fly={{ y: 8, duration: 200 }}>
            <div class="sp-cell" style:--bg={pickedDef.bg}>
              <span class="sp-n">31</span>
              <span class="sp-t"><Personaje id={pickedDef.id} mini /></span>
            </div>
            <div class="grow">
              <strong>{pickedDef.name}</strong>
              <span class="hint">Saldrá en la grada de la TV y será tu sello en el cartón.</span>
            </div>
          </div>
        {:else}
          <p class="hint">Elige tu tótem: saldrá en la pantalla grande, cambiará según cómo te vaya y será tu marca en el cartón.</p>
        {/if}

        <div class="row" style="margin-top:1rem">
          <button type="submit" class="grow claim-btn" disabled={busy || !pickTotem}>
            {busy ? 'Asignando…' : pickTotem ? 'Dame un cartón' : 'Elige un tótem'}
          </button>
        </div>
      </form>
    </div>
  {:else if card}
    <div class="play-shell">
      <header class="phead">
        <h2 class="evname">{ev.name}</h2>
        <div class="live-bar">
          <p class="live hint" class:on={liveStatus === 'online'} class:hit={lastBallOnCard}>
            {#if liveStatus === 'online'}
              📡 En directo{#if liveState?.drawn.length}{` · han salido ${liveState.drawn.length} · última: `}<strong>{lastBall}</strong>{#if lastBallOnCard}<span class="hit-tag">¡La tienes!</span>{/if}{/if}
            {:else if liveStatus === 'connecting'}📡 Conectando con el bombo…
            {:else}Sin conexión · marcado manual{/if}
          </p>
          {#if liveState?.drawn.length}
            <button type="button" class="secondary small hist-btn" onclick={() => (historyOpen = true)}>Historial</button>
          {/if}
        </div>
      </header>

      <div class="card-col">
        <BingoCard
          number={number}
          grid={card.grid}
          series={card.series}
          marked={marks}
          winningRows={myRows}
          {almostRows}
          eventName={ev.name}
          {totem}
          thumbs={liveState?.th ?? null}
          interactive
          onToggle={toggle}
        />
      </div>

      <div class="dock-col">
        {#if totem}
          <div class="me card-panel">
            <button class="tap" onclick={tapTotem} aria-label="Tocar mi personaje: reacciona en la pantalla grande">
              <Personaje id={totem} mood={status?.mood ?? 'reposo'} crown={status?.crown ?? null} level={status?.level ?? 0} size={78} react={reac} />
            </button>
            <div class="grow">
              <div class="me-top">
                <strong>{status ? moodText(status) : totemDef(totem)?.name}</strong>
                <div class="me-chips">
                  {#if status && status.level > 0}
                    <span class="chip evo-chip">Nv.{status.level} · {evoStage(status.level).label}</span>
                  {/if}
                  <span class="chip">{markedTotal}/{NUMBERS_PER_CARD}</span>
                </div>
              </div>
              <span class="hint">{tapHint || (liveStatus === 'online' ? 'Tócalo para animar en la pantalla grande.' : 'Toca cada número al salir.')}</span>
              {#if token}<button type="button" class="secondary small" onclick={() => { pickTotem = totem; changing = true; }}>Cambiar tótem</button>{/if}
            </div>
          </div>
        {:else if token}
          <div class="row" style="margin-bottom:.6rem">
            <button type="button" class="secondary small" onclick={() => { pickTotem = null; changing = true; }}>Elegir tótem</button>
            <span class="chip">{markedTotal}/{NUMBERS_PER_CARD} marcados</span>
          </div>
        {/if}

        <div class="reacs" class:abiertas={reaccionar}>
          <p class="hint">{reaccionar ? '✨ ¡Reacciona ahora! Sale en la TV' : 'Reacciones disponibles al revelarse un contenido'}</p>
          <div class="emojis">
            {#each REACCIONES as e, i (e)}
              <button type="button" disabled={!reaccionar} onclick={() => reaccion(i)} aria-label="Reaccionar: {NOMBRE_REACCION[i]}">
                <span aria-hidden="true">{e}</span>
                {#each ecos.filter((x) => x.i === i) as x (x.id)}<span class="eco" style="--dx:{x.dx}px" aria-hidden="true">{e}</span>{/each}
              </button>
            {/each}
          </div>
        </div>

        <div class="row shout-btns">
          <button class="pink grow" onclick={() => doShout('linea')}>¡LÍNEA!</button>
          <button class="grow" onclick={() => doShout('bingo')}>¡BINGO!</button>
        </div>

        <p class="row foot">
          <span class="hint grow">
            {#if myRows.length}✓ {myRows.length} {myRows.length === 1 ? 'fila completa' : 'filas completas'}
            {:else if almostRows.length}🔥 ¡A un número de fila!
            {:else}Línea: 1 fila · Bingo: los {NUMBERS_PER_CARD} números{/if}
          </span>
          <button type="button" class="secondary small" disabled={!markedTotal} onclick={clearMarks}>Borrar marcas</button>
        </p>
      </div>
    </div>
  {/if}
</main>

{#if changing}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_noninteractive_element_interactions -->
  <div class="modal" role="dialog" aria-modal="true" tabindex="-1" aria-label="Cambiar tótem" transition:fade={{ duration: 150 }} onclick={(e) => { if (e.target === e.currentTarget) changing = false; }}>
    <form class="card-panel box" onsubmit={saveTotem}>
      <TotemPicker bind:value={pickTotem} label="Elige otro tótem" />
      <div class="row" style="margin-top:1rem">
        <button type="submit" disabled={busy || !pickTotem}>Guardar tótem</button>
        <button type="button" class="secondary" onclick={() => (changing = false)}>Cancelar</button>
      </div>
    </form>
  </div>
{/if}

{#if historyOpen && liveState}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_noninteractive_element_interactions -->
  <div class="modal sheet-wrap" role="dialog" aria-modal="true" tabindex="-1" aria-label="Bolas que han salido" transition:fade={{ duration: 150 }} onclick={(e) => { if (e.target === e.currentTarget) historyOpen = false; }}>
    <div class="card-panel sheet" transition:fly={{ y: 40, duration: 220 }}>
      <div class="row" style="margin-bottom:.6rem">
        <h3 class="grow" style="margin:0">Bolas cantadas ({liveState.drawn.length} / {TOTAL_BALLS})</h3>
        <button type="button" class="secondary small" onclick={() => (historyOpen = false)}>✕</button>
      </div>
      {#if recentBalls.length}
        <p class="hint" style="margin:0 0 .4rem">Últimas en salir</p>
        <div class="recent-row">
          {#each recentBalls as n, i (n)}
            <span class="rball" class:newest={i === 0} class:mine={cardNums.has(n)}>{n}</span>
          {/each}
        </div>
      {/if}
      <div class="mini-board">
        {#each ALL_BALLS as n (n)}
          {@const th = liveState.th?.[n]}
          <span class="mb" class:on={drawnSet.has(n)} class:has-thumb={!!th && drawnSet.has(n)} class:mine={cardNums.has(n)} class:just={n === lastBall}>
            {#if th && drawnSet.has(n)}<img class="mbt" src={th} alt="" decoding="async" />{/if}
            <span class="mbn">{n}</span>
          </span>
        {/each}
      </div>
      <p class="hint" style="margin:.6rem 0 0;font-size:.8rem">Los números de tu cartón llevan borde fucsia.</p>
    </div>
  </div>
{/if}

{#if shout}
  <button class="shout" onclick={closeShout}>
    <span class="what">{shout}</span>
    <span class="num">Cartón nº {number}</span>
    {#if shoutCheck}
      {#if shoutCheck.official}
        <span class="check-pill ok-pill">✨ Coincide con el bombo</span>
      {:else if shoutCheck.notDrawn.length}
        <span class="check-pill warn-pill">Ojo: aún no {shoutCheck.notDrawn.length === 1 ? `ha salido el ${shoutCheck.notDrawn[0]}` : `han salido: ${shoutCheck.notDrawn.slice(0, 4).join(', ')}`}</span>
      {:else if shoutCheck.missed.length}
        <span class="check-pill warn-pill">Revisa en tu cartón: ya salió el {shoutCheck.missed.slice(0, 4).join(', ')}</span>
      {/if}
    {/if}
    <span class="hint">{shoutSent === 'sent' ? '✓ Aviso enviado a la pantalla' : shoutSent === 'sending' ? 'Avisando a la pantalla…' : 'Enséñaselo al organizador'} · toca para cerrar</span>
  </button>
{/if}

<style>
  .player { padding-top: .75rem; padding-bottom: calc(1.5rem + env(safe-area-inset-bottom)); }
  .onboard { display: grid; gap: .6rem; }
  .eyebrow {
    justify-self: start; font-size: .75rem; letter-spacing: .14em; text-transform: uppercase; font-weight: 600;
    color: var(--gold-2); padding: .22em .8em; border-radius: 999px;
    background: rgba(247, 201, 72, .12); border: 1px solid var(--border-gold);
  }
  .seal-preview {
    display: flex; align-items: center; gap: .85rem; margin-top: .9rem; padding: .7rem .85rem;
    border-radius: 14px; background: rgba(247, 201, 72, .08); border: 1px solid var(--border-gold);
  }
  .seal-preview .grow { display: grid; gap: .15rem; }
  .sp-cell {
    position: relative; width: 52px; height: 58px; flex: none; border-radius: 9px;
    background: var(--bg, #ffd9ec); border: 2px solid var(--pink); color: #2a1236;
    display: grid; justify-items: center; overflow: hidden;
  }
  .sp-n { font-family: var(--font-display); font-size: .95rem; margin-top: 2px; line-height: 1; }
  .sp-t { position: absolute; left: 8%; right: 8%; bottom: 4%; height: 54%; transform: rotate(-4deg); }
  .claim-btn { justify-content: center; }

  .play-shell { display: grid; gap: .65rem; }
  .phead { display: grid; gap: .35rem; }
  .evname { text-align: center; color: var(--gold); font-size: 1.08rem; margin: 0; }
  .live-bar { display: flex; align-items: center; justify-content: center; gap: .5rem; flex-wrap: wrap; }
  .live {
    margin: 0; padding: .28em .8em; border-radius: 999px; font-size: .84rem;
    background: rgba(255, 248, 234, .06); border: 1px solid var(--border);
    display: inline-flex; align-items: center; gap: .35em; font-variant-numeric: tabular-nums;
  }
  .live.on { color: var(--green); border-color: rgba(61, 220, 132, .35); background: rgba(61, 220, 132, .09); }
  .live.hit { border-color: var(--gold); box-shadow: 0 0 18px rgba(247, 201, 72, .25); }
  .hit-tag {
    margin-left: .25em; padding: .1em .5em; border-radius: 999px;
    background: var(--gold); color: #241040; font-weight: 700; font-size: .78em;
  }
  .hist-btn { padding: .28em .75em; font-size: .8rem; }

  .dock-col { display: grid; gap: .65rem; }
  .me { display: flex; align-items: center; gap: .8rem; padding: .65rem .9rem; }
  .me .grow { display: grid; gap: .25rem; justify-items: start; min-width: 0; }
  .me-top { display: flex; align-items: center; gap: .4rem; width: 100%; justify-content: space-between; flex-wrap: wrap; }
  .me-chips { display: flex; gap: .3rem; align-items: center; flex-wrap: wrap; }
  .evo-chip { background: rgba(247, 201, 72, .2); border-color: rgba(247, 201, 72, .5); color: var(--gold-2); font-size: .76rem; }
  .me strong { font-size: 1rem; }
  .tap { padding: 1.15rem 0 0; background: none; box-shadow: none; border-radius: 16px; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
  .tap:hover, .tap:active { transform: none; filter: none; }

  .reacs {
    padding: .45rem .55rem; border-radius: 16px;
    background: rgba(255, 248, 234, .04); border: 1px solid rgba(255, 248, 234, .08);
    transition: background .3s, border-color .3s, box-shadow .3s;
  }
  .reacs.abiertas {
    background: rgba(255, 79, 163, .14); border-color: rgba(255, 79, 163, .45);
    box-shadow: 0 8px 24px rgba(255, 79, 163, .18);
  }
  .reacs p { margin: 0 0 .35rem; text-align: center; font-size: .8rem; }
  .reacs.abiertas p { color: var(--gold-2); font-weight: 600; }
  .emojis { display: grid; grid-template-columns: repeat(5, 1fr); gap: .38rem; }
  .emojis button {
    position: relative; justify-content: center; padding: .24em 0; font-size: 1.55rem; line-height: 1.25; border-radius: 12px; background: var(--surface-strong);
    box-shadow: none; touch-action: manipulation; -webkit-tap-highlight-color: transparent; transition: background .25s, opacity .25s, transform .12s;
  }
  .emojis button:disabled { opacity: .28; filter: grayscale(1); }
  .abiertas .emojis button { background: rgba(255, 79, 163, .32); }
  .emojis button:active:not(:disabled) { transform: scale(.9); }
  .eco { position: absolute; left: 0; right: 0; top: 0; pointer-events: none; animation: eco .9s ease-out both; }
  @keyframes eco { to { transform: translate(var(--dx), -90px) scale(1.4); opacity: 0; } }

  .shout-btns { margin-top: .15rem; }
  .shout-btns button { justify-content: center; font-family: var(--font-display); font-size: 1.35rem; padding: .66em; }
  .foot { margin: 0; }

  /* Modo apaisado: el cartón 3×9 ocupa todo el protagonismo a la izquierda */
  @media (orientation: landscape) and (max-height: 560px) {
    .player { max-width: 960px; padding-top: .4rem; }
    .play-shell { grid-template-columns: 1.45fr 1fr; grid-template-rows: auto 1fr; align-items: start; gap: .6rem .9rem; }
    .phead { grid-column: 1 / -1; display: flex; align-items: center; justify-content: space-between; }
    .me { padding: .45rem .7rem; }
    .shout-btns button { font-size: 1.15rem; padding: .52em; }
  }

  .modal { position: fixed; inset: 0; z-index: 25; background: rgba(5, 8, 12, .84); backdrop-filter: blur(6px); display: grid; place-items: center; padding: 1rem; }
  .box { width: min(440px, 96vw); background: #10171a; }
  .sheet-wrap { align-items: end; padding: 0; }
  .sheet {
    width: min(560px, 100vw); max-height: 85dvh; overflow: auto;
    border-radius: 24px 24px 0 0; padding-bottom: calc(1.3rem + env(safe-area-inset-bottom));
    background: linear-gradient(180deg, rgba(18, 30, 25, .98), rgba(9, 13, 16, .99));
    border-color: var(--border-gold); border-bottom: 0;
  }
  .recent-row { display: flex; gap: .45rem; flex-wrap: wrap; margin-bottom: .9rem; }
  .rball {
    width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center;
    font-family: var(--font-display); font-size: 1rem; color: #241040;
    background: linear-gradient(180deg, var(--gold-2), var(--gold));
  }
  .rball.newest { transform: scale(1.1); box-shadow: 0 0 18px rgba(247, 201, 72, .55); }
  .rball.mine { box-shadow: 0 0 0 3px var(--pink); }
  .mini-board { display: grid; grid-template-columns: repeat(10, minmax(0, 1fr)); gap: 4px; }
  .mb {
    position: relative; overflow: hidden; aspect-ratio: 1; display: grid; place-items: center; border-radius: 50%; font-family: var(--font-display);
    font-size: .78rem; background: rgba(255, 248, 234, .06); color: var(--text-dim); border: 1.5px solid transparent;
  }
  .mb.mine { border-color: rgba(255, 79, 163, .65); }
  .mb.on { background: linear-gradient(180deg, var(--gold-2), var(--gold)); color: #241040; }
  .mb.has-thumb { color: #fff; border-color: var(--gold); }
  .mb.has-thumb.mine { border-color: var(--pink); }
  .mbt { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: .78; }
  .mbn { position: relative; z-index: 1; }
  .mb.has-thumb .mbn { text-shadow: 0 1px 4px #000, 0 0 6px #000; }
  .mb.just { box-shadow: 0 0 0 2px #fff, 0 0 12px var(--gold); }

  .shout {
    position: fixed; inset: 0; z-index: 30; border-radius: 0; display: grid; place-content: center; justify-items: center; gap: .9rem; text-align: center;
    background: radial-gradient(circle, #144d33, #070b0f); color: var(--gold); box-shadow: none; padding: 1.5rem;
  }
  .shout:hover, .shout:active { transform: none; filter: none; }
  .shout .what { font-family: var(--font-display); font-size: min(18vw, 7rem); text-shadow: 0 0 40px rgba(247, 201, 72, .8); animation: throb .8s ease-in-out infinite alternate; }
  .shout .num { font-family: var(--font-display); font-size: min(9vw, 3.2rem); color: #fff; }
  .check-pill { padding: .35em 1em; border-radius: 999px; font-size: 1rem; font-weight: 600; }
  .ok-pill { background: rgba(61, 220, 132, .22); border: 1px solid var(--green); color: #d6ffe8; }
  .warn-pill { background: rgba(247, 201, 72, .2); border: 1px solid var(--gold); color: var(--gold-2); }
  @keyframes throb { to { transform: scale(1.08); } }
  @media (prefers-reduced-motion: reduce) { .eco, .shout .what { animation: none; } }
</style>
