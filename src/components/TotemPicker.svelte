<script lang="ts">
  // Selector de tótem: grupo de opciones (radio) con el medallón y el nombre.
  import Totem from './Totem.svelte';
  import { TOTEMS } from '../lib/totems';

  let { value = $bindable(null), label = 'Elige tu tótem' }: { value?: string | null; label?: string } = $props();
</script>

<fieldset class="picker">
  <legend>{label}</legend>
  <div class="grid">
    {#each TOTEMS as t (t.id)}
      <label class="opt" class:sel={value === t.id}>
        <input type="radio" name="totem" value={t.id} bind:group={value} />
        <Totem id={t.id} size={58} mood={value === t.id ? 'cerca' : 'reposo'} />
        <span>{t.name}</span>
      </label>
    {/each}
  </div>
</fieldset>

<style>
  .picker { border: 0; padding: 0; margin: 1rem 0 0; }
  legend { font-weight: 600; margin-bottom: .5rem; padding: 0; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: .4rem; }
  .opt {
    display: grid; justify-items: center; gap: .25rem; padding: .45rem .2rem .5rem; border-radius: 14px; cursor: pointer;
    border: 2px solid transparent; text-align: center; font-size: .78rem; line-height: 1.15; color: var(--text-dim); margin: 0;
  }
  .opt.sel { border-color: var(--gold); background: var(--surface); color: var(--text); }
  .opt:has(input:focus-visible) { outline: 3px solid var(--cyan); outline-offset: 2px; }
  input { position: absolute; opacity: 0; pointer-events: none; }
</style>
