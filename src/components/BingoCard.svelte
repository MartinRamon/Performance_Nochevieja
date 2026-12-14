<script lang="ts">
  import { COLS } from '../lib/cards';

  interface Props {
    number: number;
    cells: string[]; // ids de categoría
    names: Record<string, string>; // id -> nombre
    marked?: boolean[];
    winningRows?: number[];
    eventName?: string;
    interactive?: boolean;
    onToggle?: (i: number) => void;
    variant?: 'screen' | 'print';
  }
  let { number, cells, names, marked = [], winningRows = [], eventName = '', interactive = false, onToggle, variant = 'screen' }: Props = $props();
</script>

<div class="card {variant}">
  <header>
    <span class="title">{eventName || 'Bingo'}</span>
    <span class="num">Nº {String(number).padStart(3, '0')}</span>
  </header>
  <div class="grid" style="--cols:{COLS}">
    {#each cells as c, i (i)}
      {@const row = Math.floor(i / COLS)}
      <button
        type="button"
        class="cell"
        class:marked={marked[i]}
        class:win={winningRows.includes(row)}
        disabled={!interactive}
        onclick={() => onToggle?.(i)}
        aria-pressed={marked[i] ?? false}
      >
        <span class="name">{names[c] ?? '¿?'}</span>
        {#if marked[i]}<span class="stamp" aria-hidden="true"></span>{/if}
      </button>
    {/each}
  </div>
</div>

<style>
  .card {
    background: linear-gradient(180deg, #fffaf0, #fff1cc); color: #2a1236; border-radius: 16px; padding: .6rem;
    box-shadow: 0 10px 30px rgba(0,0,0,.45), 0 0 0 4px var(--gold);
  }
  header { display: flex; justify-content: space-between; align-items: center; padding: .1rem .4rem .5rem; }
  .title { font-family: var(--font-display); font-size: .95rem; color: #7a1f5c; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .num { font-family: var(--font-display); color: #fff; background: #7a1f5c; border-radius: 999px; padding: .1em .7em; font-size: .9rem; flex: none; }
  .grid { display: grid; grid-template-columns: repeat(var(--cols), 1fr); gap: 5px; }
  .cell {
    all: unset; position: relative; aspect-ratio: 1 / 0.85; display: grid; place-items: center; text-align: center;
    background: #fff; border: 2px solid #e6c56a; border-radius: 10px; padding: 3px; overflow: hidden;
    font-weight: 600; line-height: 1.1; font-size: clamp(.62rem, 2.9vw, 1rem); word-break: break-word; hyphens: auto;
    transition: transform .1s;
  }
  .cell:not(:disabled) { cursor: pointer; }
  .cell:not(:disabled):active { transform: scale(.94); }
  .cell.win { border-color: var(--pink); box-shadow: 0 0 0 2px var(--pink); }
  .name { position: relative; z-index: 1; }
  .stamp {
    position: absolute; inset: 8%; border-radius: 50%; z-index: 0;
    background: radial-gradient(circle, rgba(255,79,163,.55), rgba(255,79,163,.35) 60%, rgba(255,79,163,0) 72%);
    animation: stamp .25s ease-out;
  }
  @keyframes stamp { from { transform: scale(1.8); opacity: 0; } }

  .card.print { box-shadow: none; border: 2px solid #7a1f5c; background: #fff; break-inside: avoid; }
  .card.print { padding: 2mm; }
  .card.print header { padding: 0 1mm 1.5mm; }
  .card.print .cell { aspect-ratio: auto; height: 12mm; font-size: 9pt; border: 1.5px solid #7a1f5c; }
</style>
