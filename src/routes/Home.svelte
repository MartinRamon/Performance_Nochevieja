<script lang="ts">
  import { href, navigate } from '../lib/router.svelte';
  import Drum from '../components/Drum.svelte';
  let slug = $state('');
</script>

<main class="container narrow home">
  <div class="hero">
    <Drum size={180} />
    <h1>Bingo de Nochevieja</h1>
    <p class="hint">Sube fotos, vídeos, audios o frases. Cada contenido se asocia a un número del bingo: cuando sale la bola, se reproduce en la pantalla grande y hay que adivinar qué o quién es.</p>
  </div>

  <section class="card-panel">
    <h3>Tengo un cartón</h3>
    <form class="row" onsubmit={(e) => { e.preventDefault(); if (slug.trim()) navigate(href(['carton', slug.trim().toLowerCase()])); }}>
      <input class="grow" placeholder="Identificador del evento" bind:value={slug} aria-label="Identificador del evento" />
      <button type="submit">Ir</button>
    </form>
    <p class="hint">Para subir contenido usa el enlace o QR que te haya pasado el organizador.</p>
  </section>

  <p class="admin-link"><a href={href(['admin'])}>Organizador →</a></p>
</main>

<style>
  .home { text-align: center; }
  .hero { display: grid; justify-items: center; gap: .5rem; margin: 2rem 0; }
  .hero h1 { font-size: clamp(2rem, 7vw, 3.2rem); }
  section { text-align: left; }
  .admin-link { margin-top: 2rem; }
</style>
