<script lang="ts">
  // Bola del bombo: esfera dorada con número y, opcionalmente, miniatura dentro.
  let { number, thumbUrl = null, size = 160, label = null }: { number: number; thumbUrl?: string | null; size?: number; label?: string | null } = $props();
</script>

<div class="ball" style="--size:{size}px">
  <div class="window">
    {#if thumbUrl}
      <img src={thumbUrl} alt="" />
    {:else}
      <span class="num">{number}</span>
    {/if}
  </div>
  {#if thumbUrl}<span class="badge">{number}</span>{/if}
  {#if label}<span class="label">{label}</span>{/if}
</div>

<style>
  .ball {
    position: relative; width: var(--size); height: var(--size); border-radius: 50%; flex: none;
    background: radial-gradient(circle at 32% 28%, var(--ball-1), var(--ball-2) 45%, var(--ball-3) 100%);
    box-shadow: inset -10px -14px 30px rgba(0,0,0,.35), 0 10px 40px rgba(247, 201, 72, .45);
    display: grid; place-items: center;
  }
  .window {
    width: 68%; height: 68%; border-radius: 50%; background: #fff; overflow: hidden;
    display: grid; place-items: center; box-shadow: inset 0 3px 10px rgba(0,0,0,.35);
  }
  .window img { width: 100%; height: 100%; object-fit: cover; }
  .num { font-family: var(--font-display); color: #241040; font-size: calc(var(--size) * .3); }
  .badge {
    position: absolute; right: 2%; bottom: 4%; min-width: 34%; height: 34%; border-radius: 999px;
    background: var(--pink); color: #fff; font-family: var(--font-display); display: grid; place-items: center;
    font-size: calc(var(--size) * .14); box-shadow: 0 4px 12px rgba(0,0,0,.4); padding: 0 .3em;
  }
  .label {
    position: absolute; top: 100%; left: 50%; transform: translateX(-50%); margin-top: .4em;
    white-space: nowrap; font-size: .8em; color: var(--text-dim); max-width: 140%; overflow: hidden; text-overflow: ellipsis;
  }
</style>
