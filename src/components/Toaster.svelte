<script lang="ts">
  import { fly } from 'svelte/transition';
  import { dismissToast, toasts, type ToastItem } from '../lib/toast.svelte';

  function act(t: ToastItem) {
    const fn = t.onAction;
    dismissToast(t.id);
    fn?.();
  }
</script>

{#if toasts.length}
  <div class="toaster no-print" aria-live="polite" aria-atomic="false">
    {#each toasts as t (t.id)}
      <div class="toast t-{t.tone}" role="status" transition:fly={{ y: 18, duration: 220 }}>
        <span class="msg">{t.message}</span>
        {#if t.actionLabel && t.onAction}
          <button type="button" class="act" onclick={() => act(t)}>{t.actionLabel}</button>
        {/if}
        <button type="button" class="close" onclick={() => dismissToast(t.id)} aria-label="Cerrar aviso">✕</button>
      </div>
    {/each}
  </div>
{/if}

<style>
  .toaster {
    position: fixed;
    left: 50%;
    bottom: max(1rem, env(safe-area-inset-bottom));
    transform: translateX(-50%);
    z-index: 60;
    display: grid;
    gap: .5rem;
    width: min(460px, calc(100vw - 1.5rem));
    pointer-events: none;
  }
  .toast {
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: .65rem;
    padding: .75rem .9rem .75rem 1.05rem;
    border-radius: 14px;
    background: rgba(24, 10, 44, 0.94);
    border: 1px solid var(--border);
    box-shadow: 0 12px 34px rgba(0, 0, 0, .55), inset 0 1px 0 rgba(255, 255, 255, .12);
    backdrop-filter: blur(14px);
    color: var(--text);
    font-size: .95rem;
  }
  .toast.t-ok { border-color: rgba(61, 220, 132, .55); }
  .toast.t-warn { border-color: rgba(247, 201, 72, .6); }
  .toast.t-error { border-color: rgba(255, 92, 108, .65); }
  .msg { flex: 1; line-height: 1.3; }
  .act {
    padding: .32em .8em;
    font-size: .85em;
    border-radius: 999px;
    box-shadow: none;
    flex: none;
  }
  .close {
    padding: .2em .45em;
    font-size: .85em;
    background: transparent;
    color: var(--text-dim);
    box-shadow: none;
    flex: none;
  }
  .close:hover { color: var(--text); background: var(--surface); }
</style>
