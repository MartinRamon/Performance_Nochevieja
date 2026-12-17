<script lang="ts">
  import { onMount } from 'svelte';
  import { backend } from '../lib/backend';
  import { COLS, ROWS, generateCards, type Card } from '../lib/cards';
  import { burst } from '../lib/fx';
  import { LivePlayer, type CantoKind, type LiveState, type LiveStatus } from '../lib/live';
  import type { PublicEvent } from '../lib/types';
  import BingoCard from '../components/BingoCard.svelte';

  let { slug, fixedNumber }: { slug: string; fixedNumber: number | null } = $props();

  let ev = $state<PublicEvent | null>(null);
  let error = $state('');
  let number = $state<number | null>(null);
  let name = $state(localStorage.getItem('bingo:player') ?? '');
  let busy = $state(false);
  const emptyMarks = () => Array.from({ length: ROWS }, () => Array(COLS).fill(false) as boolean[]);
  let marks = $state<boolean[][]>(emptyMarks());
  let shout = $state<string | null>(null);
  let shoutSent = $state<'sending' | 'sent' | 'failed' | null>(null);
  // Tiempo real (opcional: sin él se sigue marcando a mano)
  let live = $state.raw<LivePlayer | null>(null);
  let liveStatus = $state<LiveStatus>('connecting');
  let liveState = $state.raw<LiveState | null>(null);
  const lastBall = $derived(liveState?.drawn.at(-1) ?? null);

  const mineKey = $derived(`bingo:mycard:${slug}`);
  const marksKey = $derived(ev?.card_seed && number ? `bingo:marks:${slug}:${ev.card_seed}:${number}` : '');
  const card = $derived.by((): Card | null => {
    if (!ev?.card_seed || !number || number > ev.num_cards) return null;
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
      if (fixedNumber) {
        if (fixedNumber < 1 || fixedNumber > ev.num_cards) { error = `El cartón nº ${fixedNumber} no existe.`; return; }
        number = fixedNumber;
      } else {
        const mine = JSON.parse(localStorage.getItem(mineKey) ?? 'null');
        if (mine && mine.seed === ev.card_seed) number = mine.number;
      }
    } catch (e) {
      error = (e as Error).message;
    }
  }

  $effect(() => {
    if (!marksKey) return;
    const saved = JSON.parse(localStorage.getItem(marksKey) ?? 'null');
    marks = Array.isArray(saved) && saved.length === ROWS && saved.every((r) => Array.isArray(r) && r.length === COLS) ? saved : emptyMarks();
  });

  async function claim(e: Event) {
    e.preventDefault();
    busy = true; error = '';
    try {
      localStorage.setItem('bingo:player', name.trim());
      const c = await backend.claimCard(slug, name.trim());
      // El token permite cambiar el tótem de este cartón más adelante.
      localStorage.setItem(mineKey, JSON.stringify({ number: c.number, seed: ev!.card_seed, token: c.token }));
      number = c.number;
      burst(0.7);
    } catch (err) {
      error = (err as Error).message;
    } finally {
      busy = false;
    }
  }

  function toggle(r: number, c: number) {
    marks[r][c] = !marks[r][c];
    localStorage.setItem(marksKey, JSON.stringify(marks));
    navigator.vibrate?.(15);
  }
  function clearMarks() {
    if (!confirm('¿Borrar todas las marcas?')) return;
    marks = emptyMarks();
    localStorage.setItem(marksKey, JSON.stringify(marks));
  }
  async function doShout(kind: CantoKind) {
    shout = kind === 'linea' ? '¡LÍNEA!' : '¡BINGO!';
    burst(1);
    navigator.vibrate?.([80, 60, 80]);
    if (!live || !number) { shoutSent = 'failed'; return; }
    shoutSent = 'sending';
    shoutSent = (await live.canto(number, kind)) ? 'sent' : 'failed';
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
    (navigator as any).wakeLock?.request('screen').catch(() => {});
  });
</script>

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
      <div class="row" style="margin-top:1rem"><button type="submit" disabled={busy}>{busy ? 'Asignando…' : 'Dame un cartón'}</button></div>
    </form>
  {:else if card}
    <h2 class="evname">{ev.name}</h2>
    <BingoCard number={number} grid={card.grid} series={card.series} marked={marks} winningRows={myRows} eventName={ev.name} interactive onToggle={toggle} />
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

{#if shout}
  <button class="shout" onclick={() => (shout = null)}>
    <span class="what">{shout}</span>
    <span class="num">Cartón nº {number}</span>
    <span class="hint">{shoutSent === 'sent' ? '✓ Aviso enviado a la pantalla' : shoutSent === 'sending' ? 'Avisando a la pantalla…' : 'Enséñaselo al organizador'} · toca para cerrar</span>
  </button>
{/if}

<style>
  .player { padding-top: 1rem; }
  .evname { text-align: center; color: var(--gold); font-size: 1.2rem; }
  .shout-btns { margin-top: 1rem; }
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
