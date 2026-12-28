<script lang="ts">
  import { route } from './lib/router.svelte';
  import { backend } from './lib/backend';
  import Sky from './components/Sky.svelte';
  import Toaster from './components/Toaster.svelte';
  import Home from './routes/Home.svelte';
  import Upload from './routes/Upload.svelte';
  import Admin from './routes/Admin.svelte';
  import Bombo from './routes/Bombo.svelte';
  import Player from './routes/Player.svelte';
  import Print from './routes/Print.svelte';
  import PresentadorLab from './routes/PresentadorLab.svelte';
  import ExtraccionLab from './routes/ExtraccionLab.svelte';
  import PremiosLab from './routes/PremiosLab.svelte';

  const page = $derived(route.path[0] ?? '');
  const slug = $derived(route.path[1] ?? '');
</script>

{#if page !== 'imprimir'}<Sky />{/if}
<div class="page">
  {#if page === 'subir' && slug}
    {#key slug}<Upload {slug} code={route.query.c ?? ''} />{/key}
  {:else if page === 'admin'}
    <Admin slug={slug || null} tab={route.path[2] ?? 'config'} />
  {:else if page === 'bombo' && slug}
    {#key slug}<Bombo {slug} />{/key}
  {:else if page === 'carton' && slug}
    {#key slug + (route.path[2] ?? '')}<Player {slug} fixedNumber={route.path[2] ? Number(route.path[2]) : null} />{/key}
  {:else if page === 'presentador'}
    <PresentadorLab />
  {:else if page === 'extracciones'}
    <ExtraccionLab />
  {:else if page === 'premios'}
    <PremiosLab />
  {:else if page === 'imprimir' && slug}
    <Print {slug} from={Number(route.query.desde ?? 1)} to={Number(route.query.hasta ?? 0)} />
  {:else}
    <Home />
  {/if}
</div>
{#if backend.mode === 'demo'}<div class="demo-banner">Modo demo · datos solo en este navegador</div>{/if}
<Toaster />
