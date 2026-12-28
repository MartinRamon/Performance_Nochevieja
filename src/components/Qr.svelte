<script lang="ts">
  import QRCode from 'qrcode';
  let { value, size = 160, dark = '#1a0b2e', light = '#ffffff' }: { value: string; size?: number; dark?: string; light?: string } = $props();
  let svg = $state('');
  $effect(() => {
    let cancelled = false;
    QRCode.toString(value, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark, light } })
      .then((s) => { if (!cancelled) svg = s; })
      .catch(() => { if (!cancelled) svg = ''; });
    return () => { cancelled = true; };
  });
</script>

<div class="qr" style="width:{size}px;height:{size}px">{@html svg}</div>

<style>
  .qr :global(svg) { width: 100%; height: 100%; display: block; border-radius: 6px; }
</style>
