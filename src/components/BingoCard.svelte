<script lang="ts">
  import { COLS, type Cell } from '../lib/cards';
  import { totemDef } from '../lib/totems';
  import Personaje from './Personaje.svelte';

  interface Props {
    number: number;
    grid: Cell[][]; // 3 × 9; null = hueco
    series?: number;
    marked?: boolean[][];
    winningRows?: number[];
    /** Filas a un número de completarse según las marcas manuales (resalte sutil en pantalla). */
    almostRows?: number[];
    eventName?: string;
    interactive?: boolean;
    onToggle?: (row: number, col: number) => void;
    variant?: 'screen' | 'print';
    /** Número recién cantado, para resaltarlo (verificación en el bombo). */
    highlight?: number | null;
    /** Tótem del jugador: los números marcados se sellan con él. Sin tótem, marca redonda. */
    totem?: string | null;
    /** Miniaturas por número de bola ya revelada (sin spoilers). */
    thumbs?: ReadonlyMap<number, string> | Record<number, string> | null;
  }
  let {
    number, grid, series, marked = [], winningRows = [], almostRows = [], eventName = '', interactive = false, onToggle,
    variant = 'screen', highlight = null, totem = null, thumbs = null,
  }: Props = $props();
  const sello = $derived(totemDef(totem));
  const thumbOf = (n: number): string | null => {
    if (!thumbs) return null;
    if (thumbs instanceof Map) return thumbs.get(n) ?? null;
    return (thumbs as Record<number, string>)[n] ?? null;
  };
  /** Cada sello queda un poco torcido, como puesto a mano; siempre igual para el mismo número. */
  const giro = (n: number) => ((n * 37) % 17) - 8;
</script>

<div class="card {variant}">
  <header>
    <span class="title">{eventName || 'Bingo'}</span>
    {#if series}<span class="series">Serie {series}</span>{/if}
    <span class="num">Nº {String(number).padStart(3, '0')}</span>
  </header>
  <div class="grid" style="--cols:{COLS}">
    {#each grid as row, r (r)}
      {#each row as n, c (c)}
        {#if n == null}
          <div class="cell empty" aria-hidden="true"></div>
        {:else}
          {@const thumb = variant === 'screen' ? thumbOf(n) : null}
          <button
            type="button"
            class="cell"
            class:marked={marked[r]?.[c]}
            class:sellada={marked[r]?.[c] && sello}
            class:has-thumb={!!thumb}
            style:--fondo={marked[r]?.[c] ? sello?.bg : null}
            class:win={winningRows.includes(r)}
            class:almost={almostRows.includes(r) && !winningRows.includes(r)}
            class:hl={highlight === n}
            disabled={!interactive}
            onclick={() => onToggle?.(r, c)}
            aria-pressed={marked[r]?.[c] ?? false}
            aria-label={`Número ${n}`}
          >
            {#if thumb}<img class="cthumb" src={thumb} alt="" decoding="async" />{/if}
            <span class="n">{n}</span>
            {#if marked[r]?.[c] && sello}
              <span class="totem" data-totem={sello.id} style="--giro:{giro(n)}deg" aria-hidden="true"><Personaje id={sello.id} mini /></span>
            {:else if marked[r]?.[c]}<span class="stamp" aria-hidden="true"></span>{/if}
          </button>
        {/if}
      {/each}
    {/each}
  </div>
</div>

<style>
  .card {
    background: linear-gradient(180deg, #fffcf5, #fff0c7); color: #2a1236; border-radius: 16px; padding: .55rem;
    box-shadow: 0 14px 36px rgba(0, 0, 0, .5), 0 0 0 3px var(--gold), inset 0 1px 0 #fff;
  }
  header { display: flex; gap: .5rem; align-items: center; padding: .12rem .35rem .48rem; }
  .title { flex: 1; font-family: var(--font-display); font-size: .95rem; color: #7a1f5c; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .series { font-size: .75rem; color: #7a1f5c; opacity: .8; flex: none; }
  .num { font-family: var(--font-display); color: #fff; background: linear-gradient(135deg, #8e2269, #631348); border-radius: 999px; padding: .12em .72em; font-size: .88rem; flex: none; }
  .grid { display: grid; grid-template-columns: repeat(var(--cols), 1fr); gap: 3px; }
  .cell {
    all: unset; position: relative; aspect-ratio: 1 / 1.14; display: grid; place-items: center; text-align: center;
    background: #fff; border: 2px solid #e6c56a; border-radius: 8px; overflow: hidden;
    font-family: var(--font-display); font-size: clamp(.95rem, 4.6vw, 1.7rem); line-height: 1; color: #2a1236;
    touch-action: manipulation; -webkit-tap-highlight-color: transparent;
    transition: transform .1s var(--ease-out), border-color .18s, background .18s, box-shadow .18s;
  }
  .cell.empty {
    border-color: transparent;
    background: repeating-linear-gradient(45deg, #7a1f5c 0 6px, #8f2d6e 6px 12px);
    opacity: .9;
  }
  .cell:not(:disabled):not(.empty) { cursor: pointer; }
  .cell:not(:disabled):focus-visible { outline: 3px solid var(--cyan); outline-offset: -2px; z-index: 2; }
  .cell:not(:disabled):active { transform: scale(.91); }
  .cell.marked { background: #ffd9ec; border-color: var(--pink); color: #7a1f5c; }
  .cell.almost { border-color: #d98c00; box-shadow: inset 0 0 0 1px rgba(247, 201, 72, .5); }
  .cell.win { border-color: var(--pink); box-shadow: 0 0 0 2px var(--pink); }
  .cell.hl { outline: 3px solid var(--gold-3, #c98a00); outline-offset: -3px; }
  .n { position: relative; z-index: 2; }
  .cthumb {
    position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; z-index: 0;
    opacity: .78; pointer-events: none; animation: thumb-in .35s ease-out both;
  }
  .cell.marked .cthumb { opacity: .36; }
  .cell.has-thumb .n {
    color: #fff; text-shadow: 0 1px 4px rgba(10, 4, 24, .95), 0 0 8px rgba(10, 4, 24, .8);
    background: rgba(20, 8, 38, .58); border-radius: 5px; padding: .04em .22em;
  }
  .cell.has-thumb.sellada .n { background: rgba(20, 8, 38, .66); }
  @keyframes thumb-in { from { opacity: 0; transform: scale(1.12); } }
  .stamp {
    position: absolute; inset: 6%; border-radius: 50%; z-index: 1;
    background: radial-gradient(circle, rgba(255,79,163,.6), rgba(255,79,163,.4) 60%, rgba(255,79,163,0) 72%);
    animation: stamp .25s ease-out;
  }
  @keyframes stamp { from { transform: scale(1.8); opacity: 0; } }

  /* Con tótem: el número sube y el tótem se estampa debajo, sin taparlo. Medidas relativas al cartón. */
  .card.screen .grid { container-type: inline-size; }
  .cell.marked.sellada { background: var(--fondo); color: #2a1236; }
  .sellada .n { align-self: start; margin-top: 1%; font-size: clamp(.8rem, 3.8vw, 1.3rem); }
  /* Con @supports: si van seguidas, el compactador elimina la medida para navegadores sin cqw (Safari < 16) */
  @supports (width: 1cqw) { .sellada .n { font-size: 4.3cqw; } }
  .totem { position: absolute; left: 6%; right: 6%; bottom: 4%; height: 56%; z-index: 1; transform: rotate(var(--giro)); animation: sello .28s cubic-bezier(.3, 1.5, .5, 1); }
  @keyframes sello { from { transform: rotate(var(--giro)) scale(2.2); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .stamp, .totem, .cthumb { animation: none; } }

  .card.print { box-shadow: none; border: 2px solid #7a1f5c; background: #fff; break-inside: avoid; padding: 1.5mm; border-radius: 3mm; }
  .card.print header { padding: 0 1mm 1mm; }
  .card.print .title { font-size: 9pt; }
  .card.print .num { font-size: 9pt; }
  .card.print .series { font-size: 7pt; }
  .card.print .grid { gap: .6mm; }
  .card.print .cell { aspect-ratio: auto; height: 10mm; font-size: 15pt; border: 1.2px solid #7a1f5c; border-radius: 1.5mm; }
  .card.print .cell.empty { background: #e9d3e2; border-color: #e9d3e2; }
</style>
