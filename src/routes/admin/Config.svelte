<script lang="ts">
  import { untrack } from 'svelte';
  import { backend } from '../../lib/backend';
  import { randomCode } from '../../lib/rng';
  import { absoluteUrl, href } from '../../lib/router.svelte';
  import type { BingoEvent, EventSettings } from '../../lib/types';
  import Qr from '../../components/Qr.svelte';

  let { event, reload }: { event: BingoEvent; reload: () => Promise<void> } = $props();

  let name = $state(untrack(() => event.name));
  let s = $state<EventSettings>(untrack(() => ({ ...event.settings })));
  let msg = $state('');
  let error = $state('');
  const uploadUrl = $derived(absoluteUrl(href(['subir', event.slug], { c: event.upload_code })));

  async function save(patch: Parameters<typeof backend.updateEvent>[1]) {
    error = ''; msg = '';
    try { await backend.updateEvent(event.id, patch); await reload(); msg = 'Guardado.'; }
    catch (e) { error = (e as Error).message; }
  }
  const fields: [keyof EventSettings, string, number, number][] = [
    ['countdownSeconds', 'Cuenta atrás antes de cada bola (s)', 0, 10],
    ['imageSeconds', 'Tiempo para adivinar una imagen (s)', 3, 60],
    ['textSeconds', 'Tiempo para adivinar un texto (s)', 3, 60],
    ['maxClipSeconds', 'Duración máxima de clip de vídeo/audio (s)', 5, 60],
    ['revealSeconds', 'Tiempo mostrando la solución (s)', 2, 30],
    ['numberSeconds', 'Tiempo de una bola sin contenido (s)', 2, 20],
  ];
</script>

<div class="grid2">
  <section class="card-panel">
    <h3>Recogida de contenido</h3>
    <p>Estado: <strong>{event.uploads_open ? 'abierta' : 'cerrada'}</strong>
      {#if !event.frozen}
        <button class="small secondary" onclick={() => save({ uploads_open: !event.uploads_open })}>{event.uploads_open ? 'Cerrar' : 'Abrir'}</button>
      {/if}
    </p>
    <p>Código de subida: <strong class="code">{event.upload_code}</strong>
      <button class="small secondary" onclick={() => save({ upload_code: randomCode(6) })}>Cambiar</button></p>
    <p class="hint">Comparte este enlace o QR con los invitados:</p>
    <div class="row share">
      <Qr value={uploadUrl} size={150} />
      <div class="grow">
        <input readonly value={uploadUrl} onfocus={(e) => e.currentTarget.select()} aria-label="Enlace de subida" />
        <div class="row" style="margin-top:.5rem">
          <button class="small" onclick={() => navigator.clipboard.writeText(uploadUrl).then(() => (msg = 'Enlace copiado.'))}>Copiar</button>
          <a class="btn small secondary" href={href(['subir', event.slug], { c: event.upload_code })} target="_blank">Abrir</a>
        </div>
      </div>
    </div>
  </section>

  <section class="card-panel">
    <h3>Evento y tiempos</h3>
    <label for="evn">Nombre</label>
    <input id="evn" bind:value={name} maxlength="80" />
    {#each fields as [k, label, min, max] (k)}
      <label for={k}>{label}</label>
      <input id={k} type="number" {min} {max} bind:value={s[k]} />
    {/each}
    <label class="check"><input type="checkbox" bind:checked={s.autoAdvance} /> Avance automático (se puede pausar)</label>
    <div class="row" style="margin-top:1rem"><button onclick={() => save({ name: name.trim(), settings: $state.snapshot(s) })}>Guardar</button></div>
  </section>
</div>
{#if msg}<p class="ok">{msg}</p>{/if}
{#if error}<p class="error">{error}</p>{/if}

<style>
  .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 1rem; }
  .code { font-family: var(--font-display); color: var(--gold); letter-spacing: .1em; }
  .share { align-items: flex-start; }
  .check { display: flex; gap: .5rem; align-items: center; font-weight: 500; }
  .check input { width: auto; }
</style>
