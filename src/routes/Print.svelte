<script lang="ts">
  import { backend } from '../lib/backend';
  import { generateCards, type Card } from '../lib/cards';
  import { absoluteUrl, href } from '../lib/router.svelte';
  import type { PublicEvent } from '../lib/types';
  import BingoCard from '../components/BingoCard.svelte';
  import Qr from '../components/Qr.svelte';

  let { slug, from, to }: { slug: string; from: number; to: number } = $props();
  let ev = $state<PublicEvent | null>(null);
  let error = $state('');

  $effect(() => { backend.getPublicEvent(slug).then((e) => (ev = e)).catch((e) => (error = (e as Error).message)); });

  const cards = $derived.by((): Card[] => {
    if (!ev?.card_seed || !ev.num_cards) return [];
    const all = generateCards(ev.num_cards, ev.card_seed);
    const start = Number.isFinite(from) && from >= 1 ? Math.floor(from) : 1;
    const end = Number.isFinite(to) && to > 0 ? Math.min(Math.floor(to), all.length) : all.length;
    return all.slice(start - 1, end);
  });
</script>

<div class="toolbar no-print">
  <span>{cards.length} cartones · 6 por hoja A4 (series de 5 cartones si el rango empieza en 1, 6, 11…)</span>
  <button onclick={() => window.print()}>🖨️ Imprimir / Guardar PDF</button>
</div>
{#if error}<p class="error no-print">{error}</p>{/if}
{#if ev && !ev.frozen}<p class="error no-print">Los cartones no están generados.</p>{/if}
<div class="sheet">
  {#each cards as c (c.number)}
    <div class="slot">
      <div class="cardwrap"><BingoCard number={c.number} grid={c.grid} series={c.series} eventName={ev?.name} variant="print" /></div>
      <div class="qr"><Qr value={absoluteUrl(href(['carton', slug, c.number]))} size={80} dark="#000" /><small>Versión digital</small></div>
    </div>
  {/each}
</div>

<style>
  :global(body:has(.sheet)) { background: #eee; }
  .toolbar { position: sticky; top: 0; z-index: 2; display: flex; gap: 1rem; align-items: center; justify-content: space-between; padding: .8rem 1rem; background: #1b0b33; }
  .sheet { width: 210mm; margin: 1rem auto; background: #fff; color: #000; padding: 10mm; }
  .slot { display: flex; gap: 3mm; align-items: center; padding: 1.6mm 0; border-bottom: 1px dashed #aaa; break-inside: avoid; }
  .slot:nth-child(6n) { break-after: page; border-bottom: 0; }
  .cardwrap { flex: 1; }
  .qr { display: grid; justify-items: center; gap: .5mm; color: #444; font-size: 6.5pt; }
  @media print {
    @page { size: A4 portrait; margin: 8mm; }
    .sheet { margin: 0; width: auto; padding: 0; }
  }
</style>
