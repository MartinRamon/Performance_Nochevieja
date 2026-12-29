<script lang="ts">
  import { fade, scale } from 'svelte/transition';

  interface Props {
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
  }
  let {
    open, title, message,
    confirmLabel = 'Confirmar',
    cancelLabel = 'Cancelar',
    danger = false,
    onConfirm, onCancel,
  }: Props = $props();

  function onKey(e: KeyboardEvent) {
    if (open && e.key === 'Escape') onCancel();
  }
</script>

<svelte:window onkeydown={onKey} />

{#if open}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_noninteractive_element_interactions -->
  <div
    class="cmodal"
    role="dialog"
    aria-modal="true"
    tabindex="-1"
    aria-label={title}
    transition:fade={{ duration: 150 }}
    onclick={(e) => { if (e.target === e.currentTarget) onCancel(); }}
  >
    <div class="card-panel cbox" transition:scale={{ start: 0.94, duration: 180 }}>
      <h3>{title}</h3>
      <p class="hint">{message}</p>
      <div class="row actions">
        <button type="button" class="secondary" onclick={onCancel}>{cancelLabel}</button>
        <button type="button" class:danger onclick={onConfirm}>{confirmLabel}</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .cmodal {
    position: fixed;
    inset: 0;
    z-index: 55;
    background: rgba(6, 2, 18, .78);
    backdrop-filter: blur(6px);
    display: grid;
    place-items: center;
    padding: 1rem;
  }
  .cbox {
    width: min(440px, 95vw);
    background: linear-gradient(180deg, rgba(18, 28, 24, .97), rgba(10, 14, 18, .99));
    border-color: var(--border-gold);
  }
  .cbox h3 { color: var(--gold-2); margin-bottom: .4rem; }
  .cbox p { margin: 0 0 1.2rem; line-height: 1.45; }
  .actions { justify-content: flex-end; }
</style>
