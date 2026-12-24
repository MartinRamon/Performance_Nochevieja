<script lang="ts">
  // Logotipo oficial de Deezer (versión horizontal en blanco, para fondos de color):
  // sus condiciones obligan a mostrarlo donde se use su música. Fuente: deezerbrand.com.
  import logo from '../assets/deezer.svg';
  let { alto = 22 }: { alto?: number } = $props();
</script>

<img src={logo} alt="Deezer" height={alto} style="height:{alto}px; margin:{Math.round(alto * 0.35)}px" />

<style>
  img { width: auto; display: block; }
</style>
