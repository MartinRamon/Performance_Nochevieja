<script lang="ts">
  // Selector de tótem: grupo de opciones (radio) con el medallón y el nombre.
  import Personaje from './Personaje.svelte';
  import { TOTEMS } from '../lib/totems';

  let { value = $bindable(null), label = 'Elige tu tótem' }: { value?: string | null; label?: string } = $props();
  // Al elegirlo, el personaje hace su reacción: así se ve qué hará en la pantalla grande.
  let shown = $state(0);
</script>

<fieldset class="picker">
  <legend>{label}</legend>
  <div class="grid">
    {#each TOTEMS as t (t.id)}
      <label class="opt" class:sel={value === t.id}>
        <input type="radio" name="totem" value={t.id} bind:group={value} onchange={() => shown++} />
        <Personaje id={t.id} size={50} react={value === t.id && shown ? { seq: shown, n: 1 } : null} />
        <span>{t.name}</span>
      </label>
    {/each}
  </div>
</fieldset>

<style>
  .picker { border: 0; padding: 0; margin: 1rem 0 0; }
  legend { font-weight: 600; margin-bottom: .55rem; padding: 0; color: var(--gold-2); }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: .45rem; }
  .opt {
    position: relative; padding-top: 1.45rem !important; display: grid; justify-items: center; gap: .25rem;
    padding: .5rem .25rem .55rem; border-radius: 15px; cursor: pointer;
    background: rgba(255, 248, 234, .04);
    border: 1.5px solid rgba(255, 248, 234, .1);
    text-align: center; font-size: .78rem; line-height: 1.15; color: var(--text-dim); margin: 0;
    transition: border-color .18s, background .18s, transform .15s var(--ease-out), box-shadow .18s;
  }
  .opt:hover { border-color: rgba(247, 201, 72, .45); background: rgba(255, 248, 234, .08); }
  .opt.sel {
    border-color: var(--gold);
    background: linear-gradient(180deg, rgba(247, 201, 72, .18), rgba(247, 201, 72, .06));
    color: var(--text);
    box-shadow: 0 6px 20px rgba(247, 201, 72, .16);
    transform: translateY(-2px);
  }
  .opt:has(input:focus-visible) { outline: 3px solid var(--cyan); outline-offset: 2px; }
  input { position: absolute; opacity: 0; pointer-events: none; }
</style>
