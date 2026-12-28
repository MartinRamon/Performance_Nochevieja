<script lang="ts">
  import { backend } from '../lib/backend';
  import { TOTAL_BALLS } from '../lib/cards';
  import { href, navigate } from '../lib/router.svelte';
  import type { BingoEvent, Item } from '../lib/types';
  import Config from './admin/Config.svelte';
  import Moderation from './admin/Moderation.svelte';
  import Cards from './admin/Cards.svelte';
  import Game from './admin/Game.svelte';

  let { slug, tab }: { slug: string | null; tab: string } = $props();

  let session = $state<{ email: string } | null | undefined>(undefined);
  let email = $state('');
  let password = $state('');
  let error = $state('');
  let events = $state<BingoEvent[]>([]);
  let newName = $state('');
  let newSlug = $state('');
  let event = $state<BingoEvent | null>(null);
  let items = $state<Item[]>([]);

  let reloadSeq = 0;

  const tabs = [
    ['config', 'Configuración'], ['moderacion', 'Moderación'],
    ['cartones', 'Cartones'], ['partida', 'Partida'],
  ] as const;

  backend.adminSession()
    .then((s) => (session = s))
    .catch((err) => { session = null; error = (err as Error).message; });

  async function signIn(e: Event) {
    e.preventDefault();
    error = '';
    try {
      await backend.adminSignIn(email, password);
      session = await backend.adminSession();
    } catch (err) {
      error = (err as Error).message;
    }
  }

  async function loadEvents() {
    try { events = await backend.listEvents(); } catch (err) { error = (err as Error).message; }
  }

  async function reload() {
    const s = slug;
    if (!s) return;
    const seq = ++reloadSeq;
    error = '';
    try {
      const ev = await backend.getEvent(s);
      const its = await backend.listItems(ev.id);
      if (seq !== reloadSeq) return;
      event = ev;
      items = its;
    } catch (err) {
      if (seq !== reloadSeq) return;
      error = (err as Error).message;
    }
  }

  $effect(() => {
    if (!session) return;
    void tab; // recargar también al cambiar de pestaña (datos frescos de los invitados)
    if (slug) reload();
    else { reloadSeq++; event = null; loadEvents(); }
  });

  function slugify(s: string) {
    return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  }

  async function create(e: Event) {
    e.preventDefault();
    error = '';
    try {
      const ev = await backend.createEvent(newName.trim(), newSlug || slugify(newName));
      navigate(href(['admin', ev.slug, 'config']));
    } catch (err) {
      error = (err as Error).message;
    }
  }

  const pending = $derived(items.filter((i) => i.status === 'pending').length);
  const approvedCount = $derived(items.filter((i) => i.status === 'approved').length);
</script>

<main class="container">
  {#if session === undefined}
    <p>Cargando…</p>
  {:else if !session}
    <form class="card-panel narrow login" onsubmit={signIn}>
      <h1>Organizador</h1>
      <label for="em">Correo</label><input id="em" type="email" bind:value={email} autocomplete="username" required />
      <label for="pw">Contraseña</label><input id="pw" type="password" bind:value={password} autocomplete="current-password" required />
      {#if error}<p class="error">{error}</p>{/if}
      <div class="row" style="margin-top:1rem"><button type="submit">Entrar</button></div>
    </form>
  {:else if !slug}
    <div class="row top"><h1 class="grow">Mis eventos</h1>
      {#if backend.mode === 'supabase'}<button class="secondary small" onclick={async () => { await backend.adminSignOut(); session = null; }}>Salir</button>{/if}
    </div>
    {#if error}<p class="error">{error}</p>{/if}
    <div class="events">
      {#each events as ev (ev.id)}
        <a class="card-panel ev" href={href(['admin', ev.slug, 'config'])}>
          <strong>{ev.name}</strong><span class="hint">/{ev.slug}</span>
          <span class="chip">{ev.frozen ? 'Cartones generados' : ev.uploads_open ? 'Recogiendo contenido' : 'Recogida cerrada'}</span>
        </a>
      {:else}
        <p class="hint">Todavía no hay eventos.</p>
      {/each}
    </div>
    <form class="card-panel narrow" onsubmit={create}>
      <h3>Nuevo evento</h3>
      <label for="nn">Nombre</label>
      <input id="nn" bind:value={newName} oninput={() => (newSlug = slugify(newName))} maxlength="80" required />
      <label for="ns">Identificador (en los enlaces)</label>
      <input id="ns" bind:value={newSlug} pattern={'[a-z0-9\\-]{3,40}'} required />
      <div class="row" style="margin-top:1rem"><button type="submit">Crear</button></div>
    </form>
  {:else if event}
    <div class="row top">
      <a href={href(['admin'])} class="back">← Eventos</a>
      <h1 class="grow">{event.name}</h1>
      {#if event.frozen}
        <a class="btn small" href={href(['bombo', event.slug])} target="_blank">Abrir bombo ↗</a>
      {/if}
    </div>
    <section class="mission card-panel" aria-label="Estado de la preparación">
      <a class="mstep" class:done={approvedCount > 0 && pending === 0} href={href(['admin', event.slug, 'moderacion'])}>
        <span class="mdot">{approvedCount > 0 && pending === 0 ? '✓' : '1'}</span>
        <span><strong>Contenido</strong><small>{approvedCount}/{TOTAL_BALLS} aprobados{pending ? ` · ${pending} pend.` : ''}</small></span>
      </a>
      <a class="mstep" class:done={event.frozen} href={href(['admin', event.slug, 'cartones'])}>
        <span class="mdot">{event.frozen ? '✓' : '2'}</span>
        <span><strong>Cartones</strong><small>{event.frozen ? `${event.num_cards} listos` : 'Por generar'}</small></span>
      </a>
      <a class="mstep" href={href(['presentador'])} target="_blank">
        <span class="mdot">3</span>
        <span><strong>Presentador</strong><small>Cabeza, traje y voz ↗</small></span>
      </a>
      <a class="mstep" class:done={event.frozen} href={href(['admin', event.slug, 'partida'])}>
        <span class="mdot">4</span>
        <span><strong>Partida</strong><small>{event.frozen ? 'Listo para abrir TV' : 'Requiere cartones'}</small></span>
      </a>
    </section>
    <nav class="tabs">
      {#each tabs as [id, label] (id)}
        <a href={href(['admin', event.slug, id])} class:active={tab === id}>
          {label}{#if id === 'moderacion' && pending}<span class="badge">{pending}</span>{/if}
        </a>
      {/each}
    </nav>
    {#if error}<p class="error">{error}</p>{/if}
    {#key event.id}
      {#if tab === 'moderacion'}
        <Moderation {event} {items} {reload} />
      {:else if tab === 'cartones'}
        <Cards {event} {items} {reload} />
      {:else if tab === 'partida'}
        <Game {event} {items} />
      {:else}
        <Config {event} {items} {reload} />
      {/if}
    {/key}
  {:else if error}
    <p class="error">{error}</p>
  {:else}
    <p>Cargando…</p>
  {/if}
</main>

<style>
  .login { margin: 3rem auto; }
  .top { margin-bottom: 1rem; }
  .top h1 { margin: 0; }
  .back { text-decoration: none; }
  .events { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 1rem; margin-bottom: 1.5rem; }
  .ev { display: grid; gap: .3rem; text-decoration: none; color: var(--text); }
  .ev:hover { border-color: var(--gold); }
  .tabs { display: flex; gap: .3rem; flex-wrap: wrap; margin-bottom: 1.2rem; border-bottom: 1px solid var(--border); }
  .tabs a { padding: .6rem 1rem; text-decoration: none; color: var(--text-dim); border-bottom: 3px solid transparent; font-weight: 600; }
  .tabs a.active { color: var(--gold); border-color: var(--gold); }
  .badge { background: var(--pink); color: #fff; border-radius: 999px; padding: 0 .5em; margin-left: .4em; font-size: .8em; }
  .mission {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: .6rem;
    padding: .75rem .9rem; margin-bottom: 1rem;
  }
  .mstep {
    display: flex; align-items: center; gap: .6rem; padding: .45rem .6rem; border-radius: 12px;
    text-decoration: none; color: var(--text); background: rgba(255, 248, 234, .03);
    border: 1px solid rgba(255, 248, 234, .08); transition: border-color .18s, background .18s;
  }
  .mstep:hover { border-color: var(--border-gold); background: rgba(247, 201, 72, .08); }
  .mstep.done { border-color: rgba(61, 220, 132, .35); }
  .mstep span:last-child { display: grid; line-height: 1.2; }
  .mstep strong { font-size: .88rem; }
  .mstep small { font-size: .76rem; color: var(--text-dim); }
  .mdot {
    width: 26px; height: 26px; border-radius: 50%; flex: none; display: grid; place-items: center;
    font-family: var(--font-display); font-size: .78rem; background: var(--surface-strong); color: var(--gold-2);
  }
  .mstep.done .mdot { background: rgba(61, 220, 132, .22); color: var(--green); }
</style>
