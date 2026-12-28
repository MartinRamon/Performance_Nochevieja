<script lang="ts">
  import { untrack } from 'svelte';
  import { backend } from '../../lib/backend';
  import { CARDS_PER_SERIES, COLS, NUMBERS_PER_CARD, ROWS, TOTAL_BALLS, generateCards } from '../../lib/cards';
  import { absoluteUrl, href } from '../../lib/router.svelte';
  import type { BingoEvent, CardRow, Item } from '../../lib/types';
  import Qr from '../../components/Qr.svelte';
  import BingoCard from '../../components/BingoCard.svelte';
  import Personaje from '../../components/Personaje.svelte';
  import ConfirmModal from '../../components/ConfirmModal.svelte';
  import { showToast } from '../../lib/toast.svelte';
  import { TOTEMS, totemDef } from '../../lib/totems';

  let { event, items, reload }: { event: BingoEvent; items: Item[]; reload: () => Promise<void> } = $props();

  let numCards = $state(untrack(() => Math.max(event.num_cards, 30)));
  const kindIcon: Record<string, string> = { image: '🖼️', video: '🎬', audio: '🎵', text: '💬' };
  let error = $state('');
  let busy = $state(false);
  let rows = $state<CardRow[]>([]);
  let printFrom = $state(1);
  let printTo = $state(10);
  let previewN = $state(1);
  let selectedBall = $state<number | null>(null);
  let confirmUnfreeze = $state(false);

  const approved = $derived(items.filter((i) => i.status === 'approved'));
  const byBall = $derived(new Map(approved.filter((i) => i.ball_number != null).map((i) => [i.ball_number!, i])));
  const withoutBall = $derived(approved.filter((i) => i.ball_number == null));
  const playerUrl = $derived(absoluteUrl(href(['carton', event.slug])));
  const cards = $derived(event.frozen && event.card_seed && event.num_cards ? generateCards(event.num_cards, event.card_seed) : []);
  const stats = $derived({
    digital: rows.filter((r) => r.channel === 'digital').length,
    printed: rows.filter((r) => r.channel === 'impreso').length,
    free: rows.filter((r) => !r.channel).length,
  });

  $effect(() => { if (event.frozen) loadRows(); });
  async function loadRows() {
    try {
      rows = await backend.listCards(event.id);
      const firstFree = rows.find((r) => !r.channel)?.number ?? 1;
      printFrom = firstFree;
      printTo = Math.min(event.num_cards, firstFree + 9);
    } catch (e) { error = (e as Error).message; }
  }

  // Tótem de un cartón (sobre todo para los impresos: así su jugador también sale en la grada).
  async function setTotem(r: CardRow, value: string) {
    const totem = value || null;
    error = '';
    try {
      await backend.setCardTotem(event.slug, r.number, null, totem);
      r.totem = totem;
    } catch (e) { error = (e as Error).message; await loadRows(); }
  }

  async function run(fn: () => Promise<void>): Promise<boolean> {
    busy = true; error = '';
    try { await fn(); await reload(); return true; }
    catch (e) { error = (e as Error).message; return false; }
    finally { busy = false; }
  }
  async function freeze() {
    if (!Number.isInteger(numCards) || numCards < 1 || numCards > 999) { error = 'Indica un número de cartones entre 1 y 999.'; return; }
    const ok = await run(() => backend.freezeEvent(event.id, numCards));
    if (ok) showToast(`${numCards} cartones generados.`, { tone: 'ok' });
  }
  async function doUnfreeze() {
    confirmUnfreeze = false;
    const ok = await run(() => backend.unfreezeEvent(event.id));
    if (ok) showToast('Cartones deshechos.', { tone: 'info' });
  }
  async function print() {
    // Fijar el rango antes de recargar: loadRows() propone el siguiente rango libre.
    const from = printFrom, to = printTo;
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > event.num_cards) {
      error = 'Rango no válido.';
      return;
    }
    const url = absoluteUrl(href(['imprimir', event.slug], { desde: from, hasta: to }));
    const win = window.open('about:blank', '_blank');
    const ok = await run(() => backend.markPrinted(event.id, from, to));
    if (!ok) { win?.close(); return; }
    await loadRows();
    if (win) win.location.replace(url);
    else error = 'El navegador ha bloqueado la ventana de impresión. Permite las ventanas emergentes para este sitio.';
  }
</script>

{#if !event.frozen}
  <section class="card-panel">
    <h3>Generar cartones</h3>
    <p>Bingo de {TOTAL_BALLS} bolas: cartones de {ROWS} filas × {COLS} columnas con {NUMBERS_PER_CARD} números, en series de {CARDS_PER_SERIES}
      cartones que entre todos cubren del 1 al {TOTAL_BALLS}.</p>
    <p>Contenido aprobado: <strong class:low={approved.length > TOTAL_BALLS}>{approved.length}</strong> de {TOTAL_BALLS} bolas.
      {#if approved.length <= TOTAL_BALLS}Las {TOTAL_BALLS - approved.length} bolas restantes se cantarán solo con el número.{/if}</p>
    {#if approved.length > TOTAL_BALLS}
      <p class="error">Sobran {approved.length - TOTAL_BALLS} elementos aprobados: rechaza alguno en Moderación.</p>
    {/if}
    <label for="nc">Número de cartones (impresos + digitales)</label>
    <input id="nc" type="number" min="1" max="999" bind:value={numCards} style="max-width:160px" />
    <p class="hint">Al generar, los elementos aprobados reciben un número al azar (se puede cambiar después en Moderación).
      Lo que se apruebe más tarde recibirá un número libre al azar; lo que se rechace dejará libre el suyo.
      Recomendado: múltiplos de {CARDS_PER_SERIES} para imprimir series completas.</p>
    <button disabled={busy || approved.length > TOTAL_BALLS} onclick={freeze}>Generar cartones</button>
  </section>
{:else}
  <div class="grid2">
    <section class="card-panel">
      <h3>Cartones generados</h3>
      <p>{event.num_cards} cartones ({Math.ceil(event.num_cards / CARDS_PER_SERIES)} series) · {byBall.size} de {TOTAL_BALLS} bolas con contenido</p>
      {#if withoutBall.length}<p class="warn">{withoutBall.length} elementos aprobados sin número (no quedan bolas libres).</p>{/if}
      <p><span class="chip">📱 Digitales: {stats.digital}</span> <span class="chip">🖨️ Impresos: {stats.printed}</span> <span class="chip">Libres: {stats.free}</span></p>
      <h4>Imprimir</h4>
      <p class="hint">Los cartones impresos se reservan para que no se asignen a un móvil. Se imprimen 6 por hoja A4.</p>
      <div class="row">
        <label for="pf">Del</label><input id="pf" type="number" min="1" max={event.num_cards} bind:value={printFrom} style="width:90px" />
        <label for="pt">al</label><input id="pt" type="number" min="1" max={event.num_cards} bind:value={printTo} style="width:90px" />
        <button disabled={busy} onclick={print}>Reservar e imprimir</button>
      </div>
      <h4>Cartones digitales</h4>
      <p class="hint">Los jugadores escanean este QR y reciben el siguiente cartón libre.</p>
      <div class="row">
        <Qr value={playerUrl} size={150} />
        <div class="grow"><input readonly value={playerUrl} onfocus={(e) => e.currentTarget.select()} aria-label="Enlace de jugadores" /></div>
      </div>
      <hr />
      <button class="danger small" disabled={busy} onclick={() => (confirmUnfreeze = true)}>Deshacer cartones</button>
    </section>
    <section class="card-panel">
      <h3>Vista previa</h3>
      <div class="row"><label for="pn">Cartón nº</label><input id="pn" type="number" min="1" max={event.num_cards} bind:value={previewN} style="width:100px" /></div>
      {#if cards[previewN - 1]}
        <div style="margin-top:1rem"><BingoCard number={previewN} grid={cards[previewN - 1].grid} series={cards[previewN - 1].series} eventName={event.name} /></div>
      {/if}
      <h4>Asignaciones</h4>
      <p class="hint">El tótem aparece en la grada de la pantalla del bombo. Los jugadores con móvil lo eligen ellos; a los de papel se lo asignas aquí.</p>
      <div class="assign">
        {#each rows.filter((r) => r.channel) as r (r.number)}
          <div class="arow">
            <span class="tslot">{#if totemDef(r.totem)}<Personaje id={r.totem!} size={24} />{/if}</span>
            <span class="grow"><strong>{r.number}</strong> · {r.channel === 'impreso' ? '🖨️' : '📱'} {r.player_name ?? ''}</span>
            <select aria-label="Tótem del cartón nº {r.number}" value={r.totem ?? ''} onchange={(e) => setTotem(r, e.currentTarget.value)}>
              <option value="">Sin tótem</option>
              {#each TOTEMS as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
            </select>
          </div>
        {:else}<p class="hint">Ninguno todavía.</p>{/each}
      </div>
    </section>
  </div>
  <section class="card-panel balls">
    <h3>Bolas y contenido</h3>
    <p class="hint">Toca cualquier bola con contenido para inspeccionarla. Para cambiar un número, ve a Moderación.</p>
    <div class="ballgrid">
      {#each Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1) as n (n)}
        {@const it = byBall.get(n)}
        <button
          type="button"
          class="b"
          class:has={!!it}
          class:sel={selectedBall === n}
          title={it ? `${n} · ${it.title}` : `${n} · solo número`}
          onclick={() => (selectedBall = selectedBall === n ? null : n)}
        >
          <span class="bn">{n}</span>{#if it}<span class="bk">{kindIcon[it.kind]}</span>{/if}
        </button>
      {/each}
    </div>
    {#if selectedBall != null}
      {@const selItem = byBall.get(selectedBall)}
      <div class="ball-detail">
        <span class="chip">🎱 Bola {selectedBall}</span>
        {#if selItem}
          <strong>{kindIcon[selItem.kind]} {selItem.title}</strong>
          <span class="hint">· {selItem.uploader_name ?? 'Anónimo'}</span>
          <a class="btn small secondary" href={href(['admin', event.slug, 'moderacion'])}>Cambiar en Moderación →</a>
        {:else}
          <span class="hint">Solo número (sin contenido asignado).</span>
        {/if}
      </div>
    {/if}
  </section>
{/if}
{#if error}<p class="error">{error}</p>{/if}

<ConfirmModal
  open={confirmUnfreeze}
  title="Deshacer cartones"
  message="Se borrarán los cartones actuales y la asignación de números. Los cartones ya impresos o repartidos dejarán de ser válidos."
  confirmLabel="Deshacer cartones"
  danger
  onConfirm={doUnfreeze}
  onCancel={() => (confirmUnfreeze = false)}
/>

<style>
  .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 1rem; align-items: start; }
  .low { color: var(--red); }
  .row label { margin: 0; }
  hr { border: 0; border-top: 1px solid var(--border); margin: 1.2rem 0; }
  .balls { margin-top: 1rem; }
  .ballgrid { display: grid; grid-template-columns: repeat(10, 1fr); gap: 4px; max-width: 640px; }
  .b { display: flex; gap: .2rem; align-items: center; justify-content: center; padding: .34rem 0; border-radius: 8px; background: var(--surface); color: var(--text-dim); font-size: .85rem; box-shadow: none; border: 1.5px solid transparent; }
  .b:hover { transform: none; border-color: rgba(255, 245, 224, .28); }
  .b.has { background: linear-gradient(180deg, var(--gold-2), var(--gold)); color: #2a1600; font-weight: 700; }
  .b.sel { border-color: var(--pink); box-shadow: 0 0 0 2px rgba(255, 79, 163, .35); }
  .ball-detail {
    margin-top: .9rem; padding: .75rem .9rem; border-radius: 14px; display: flex; flex-wrap: wrap; align-items: center; gap: .55rem;
    background: rgba(255, 248, 234, .05); border: 1px solid var(--border-gold);
  }
  .bk { font-size: .75rem; }
  .assign { max-height: 360px; overflow: auto; display: grid; gap: .3rem; font-size: .9em; }
  .arow { display: flex; align-items: center; gap: .5rem; }
  .arow select { width: auto; max-width: 11rem; padding: .25rem .4rem; font-size: .85rem; }
  .tslot { width: 24px; height: 34px; flex: none; }
</style>
