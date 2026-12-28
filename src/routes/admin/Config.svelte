<script lang="ts">
  import { DURACION } from '../../lib/extraccion';
  import { untrack } from 'svelte';
  import { backend } from '../../lib/backend';
  import { TOTAL_BALLS } from '../../lib/cards';
  import { formatSeconds } from '../../lib/media';
  import { randomCode } from '../../lib/rng';
  import { absoluteUrl, href } from '../../lib/router.svelte';
  import { showToast } from '../../lib/toast.svelte';
  import type { BingoEvent, EventSettings, Item } from '../../lib/types';
  import Qr from '../../components/Qr.svelte';

  let { event, items = [], reload }: { event: BingoEvent; items?: Item[]; reload: () => Promise<void> } = $props();

  let name = $state(untrack(() => event.name));
  let s = $state<EventSettings>(untrack(() => ({ ...event.settings })));
  let msg = $state('');
  let error = $state('');
  const uploadUrl = $derived(absoluteUrl(href(['subir', event.slug], { c: event.upload_code })));

  const PRESETS: { id: string; label: string; values: Omit<EventSettings, 'autoAdvance'> }[] = [
    { id: 'agil', label: '⚡ Fiesta ágil', values: { countdownSeconds: 2, imageSeconds: 7, textSeconds: 8, maxClipSeconds: 15, revealSeconds: 4, numberSeconds: 4 } },
    { id: 'estandar', label: '🎉 Estándar', values: { countdownSeconds: 3, imageSeconds: 10, textSeconds: 12, maxClipSeconds: 20, revealSeconds: 6, numberSeconds: 5 } },
    { id: 'relajada', label: '🥂 Relajada', values: { countdownSeconds: 3, imageSeconds: 14, textSeconds: 16, maxClipSeconds: 25, revealSeconds: 8, numberSeconds: 7 } },
  ];

  const approved = $derived(items.filter((i) => i.status === 'approved'));
  const estTotalS = $derived.by(() => {
    const ANIM = 2;
    const perBall = (i: Item) => {
      const show = i.kind === 'image' ? s.imageSeconds : i.kind === 'text' ? s.textSeconds
        : i.clip_start != null && i.clip_end != null ? i.clip_end - i.clip_start : Math.min(i.duration_s ?? s.maxClipSeconds, s.maxClipSeconds);
      return show + s.revealSeconds + s.countdownSeconds + ANIM + DURACION.asomar / 1000;
    };
    const countWithContent = Math.min(TOTAL_BALLS, approved.length);
    const numOnly = s.countdownSeconds + ANIM + s.numberSeconds;
    return approved.slice(0, countWithContent).reduce((a, i) => a + perBall(i), 0) + (TOTAL_BALLS - countWithContent) * numOnly;
  });

  function applyPreset(values: Omit<EventSettings, 'autoAdvance'>) {
    s = { ...s, ...values };
    showToast('Ritmo aplicado. Pulsa Guardar para confirmarlo.', { tone: 'info' });
  }

  async function save(patch: Parameters<typeof backend.updateEvent>[1]) {
    error = ''; msg = '';
    try {
      await backend.updateEvent(event.id, patch);
      await reload();
      msg = 'Guardado.';
      showToast('Guardado.', { tone: 'ok' });
    } catch (e) { error = (e as Error).message; }
  }
  const fields: [keyof EventSettings, string, number, number][] = [
    ['countdownSeconds', 'Cuenta atrás antes de cada bola (s)', 0, 10],
    ['imageSeconds', 'Tiempo para adivinar una imagen (s)', 2, 60],
    ['textSeconds', 'Tiempo para adivinar un texto (s)', 2, 60],
    ['maxClipSeconds', 'Duración máxima de clip de vídeo/audio (s)', 5, 60],
    ['revealSeconds', 'Tiempo mostrando la solución (s)', 2, 30],
    ['numberSeconds', 'Tiempo de una bola sin contenido (s)', 2, 20],
  ];
  async function saveSettings(e: Event) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) { error = 'Escribe un nombre para el evento.'; return; }
    const next: EventSettings = { ...$state.snapshot(s) };
    for (const [k, label, min, max] of fields) {
      const v = next[k];
      if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
        error = `${label}: indica un número entre ${min} y ${max}.`;
        return;
      }
      (next[k] as number) = Math.round(v);
    }
    s = { ...next };
    await save({ name: trimmed, settings: next });
  }
  async function copyUrl() {
    error = ''; msg = '';
    try {
      await navigator.clipboard.writeText(uploadUrl);
      msg = 'Enlace copiado.';
      showToast('Enlace de subida copiado.', { tone: 'ok' });
    } catch {
      error = 'No se ha podido copiar automáticamente. Selecciona el enlace y cópialo a mano.';
    }
  }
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
          <button type="button" class="small" onclick={copyUrl}>Copiar</button>
          <a class="btn small secondary" href={href(['subir', event.slug], { c: event.upload_code })} target="_blank">Abrir</a>
        </div>
      </div>
    </div>
  </section>

  <form class="card-panel" onsubmit={saveSettings}>
    <h3>Evento y tiempos</h3>
    <label for="evn">Nombre</label>
    <input id="evn" bind:value={name} maxlength="80" required />

    <div class="presets">
      <span class="hint">Ritmo rápido:</span>
      {#each PRESETS as p (p.id)}
        <button type="button" class="secondary small" onclick={() => applyPreset(p.values)}>{p.label}</button>
      {/each}
    </div>
    <p class="hint est">Duración estimada (hasta bingo ≈80 %): <strong>{formatSeconds(Math.round(estTotalS * 0.8))}</strong> · {TOTAL_BALLS} bolas: {formatSeconds(estTotalS)}</p>

    {#each fields as [k, label, min, max] (k)}
      <label for={k}>{label}</label>
      <input id={k} type="number" {min} {max} required bind:value={s[k]} />
    {/each}
    <label class="check"><input type="checkbox" bind:checked={s.autoAdvance} /> Avance automático (se puede pausar)</label>
    <div class="row" style="margin-top:1rem"><button type="submit">Guardar</button></div>
  </form>
</div>
{#if msg}<p class="ok">{msg}</p>{/if}
{#if error}<p class="error">{error}</p>{/if}

<style>
  .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 1rem; }
  .code { font-family: var(--font-display); color: var(--gold); letter-spacing: .1em; }
  .share { align-items: flex-start; }
  .presets { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; margin: .85rem 0 .3rem; }
  .est { margin: 0 0 .35rem; font-variant-numeric: tabular-nums; }
  .est strong { color: var(--gold-2); }
  .check { display: flex; gap: .5rem; align-items: center; font-weight: 500; }
  .check input { width: auto; }
</style>
