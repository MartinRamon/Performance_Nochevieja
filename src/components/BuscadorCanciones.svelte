<script lang="ts" module>
  import type { Cancion } from '../lib/deezer';
  export interface CancionElegida { cancion: Cancion; duracion: number; inicio: number; fin: number }
</script>

<script lang="ts">
  // Buscador de canciones de Deezer y elección del tramo que sonará en la partida.
  import { onDestroy, untrack } from 'svelte';
  import { ENLACE_MS, buscarCanciones, cancion as pedirCancion, durTramo, inicioAleatorio, tramo } from '../lib/deezer';
  import LogoDeezer from './LogoDeezer.svelte';

  interface Props { max: number; elegida: CancionElegida | null; onElegir?: (c: CancionElegida) => void }
  let { max, elegida = $bindable(), onElegir }: Props = $props();

  const DUR_FRAGMENTO = 30; // se corrige con la duración real al cargar el audio

  let q = $state('');
  let resultados = $state.raw<Cancion[]>([]);
  let buscado = $state('');
  let buscando = $state(false);
  let error = $state('');
  let espera: ReturnType<typeof setTimeout> | undefined;
  let nBusqueda = 0;

  // ---------- reproductor (uno solo: elegir otra canción detiene la anterior) ----------
  const audio = new Audio();
  audio.preload = 'auto';
  let sonando = $state<number | null>(null);
  let cargando = $state<number | null>(null);
  let pos = $state(0);
  let inicioPedido = 0;
  let hasta = Infinity;
  let raf = 0;
  let nSuena = 0;
  audio.onended = parar;
  audio.onloadedmetadata = () => {
    // Algún navegador ignora la posición fijada antes de conocer la duración.
    if (Math.abs(audio.currentTime - inicioPedido) > 0.3) audio.currentTime = inicioPedido;
    if (!elegida || !Number.isFinite(audio.duration) || audio.dataset.id !== String(elegida.cancion.id)) return;
    if (Math.abs(audio.duration - elegida.duracion) > 0.05) {
      elegida = { ...elegida, duracion: audio.duration, ...tramo(elegida.inicio, audio.duration, max) };
    }
  };
  function seguir() {
    pos = audio.currentTime;
    if (audio.currentTime >= hasta) { parar(); return; }
    raf = requestAnimationFrame(seguir);
  }
  function parar() {
    nSuena++;
    audio.pause();
    cancelAnimationFrame(raf);
    sonando = null; cargando = null;
  }
  /** Suena o está cargando: el mismo botón la detiene. */
  const activa = (c: Cancion) => sonando === c.id || cargando === c.id;
  async function sonar(c: Cancion, desde = 0, fin = Infinity) {
    parar();
    const n = nSuena;
    error = '';
    cargando = c.id;
    try {
      // Si la lista lleva un rato abierta, el enlace puede haber caducado.
      const reciente = Date.now() - c.obtenida < ENLACE_MS ? c : await pedirCancion(c.id);
      if (n !== nSuena) return;
      if (!reciente?.fragmento) throw new Error('sin fragmento');
      if (audio.dataset.id !== String(c.id) || audio.src !== reciente.fragmento) {
        audio.dataset.id = String(c.id);
        audio.src = reciente.fragmento;
      }
      hasta = fin; inicioPedido = desde;
      audio.currentTime = desde;
      await audio.play();
      if (n !== nSuena) return;
      sonando = c.id; cargando = null;
      seguir();
    } catch (e) {
      if (n !== nSuena) return;
      parar();
      // El navegador puede bloquear el sonido sin un toque previo: basta con pulsar ▶.
      if ((e as Error).name !== 'NotAllowedError') error = 'No se ha podido reproducir la canción. Comprueba la conexión y vuelve a intentarlo.';
    }
  }
  onDestroy(() => { parar(); clearTimeout(espera); audio.removeAttribute('src'); audio.load(); });

  // Al enviar el formulario la elección se vacía desde fuera: que no siga sonando.
  let habia = false;
  $effect(() => {
    const hay = elegida != null;
    if (habia && !hay) untrack(() => { parar(); q = ''; resultados = []; buscado = ''; });
    habia = hay;
  });

  // ---------- búsqueda ----------
  function alEscribir() {
    clearTimeout(espera);
    const t = q.trim();
    if (t.length < 2) { nBusqueda++; buscando = false; resultados = []; buscado = ''; error = ''; return; }
    if (t === buscado) return;
    buscando = true;
    espera = setTimeout(() => buscar(t), 350);
  }
  async function buscar(t: string) {
    clearTimeout(espera);
    if (t.length < 2) return;
    const n = ++nBusqueda;
    buscando = true; error = '';
    try {
      const r = await buscarCanciones(t);
      if (n !== nBusqueda) return;
      resultados = r; buscado = t;
    } catch {
      if (n !== nBusqueda) return;
      resultados = []; buscado = '';
      error = 'No se ha podido buscar en Deezer. Comprueba la conexión y vuelve a intentarlo.';
    } finally {
      if (n === nBusqueda) buscando = false;
    }
  }
  function alPulsar(e: KeyboardEvent) {
    // Intro busca ya; no debe enviar el formulario que contiene al buscador.
    if (e.key === 'Enter') { e.preventDefault(); buscar(q.trim()); }
  }
  function elegir(c: Cancion) {
    parar();
    elegida = { cancion: c, duracion: DUR_FRAGMENTO, ...tramo(0, DUR_FRAGMENTO, max) };
    onElegir?.(elegida);
    probar();
  }
  function cambiar() { habia = false; parar(); elegida = null; } // conserva la búsqueda

  // ---------- tramo ----------
  let anchoPista = $state(0);
  const largo = $derived(elegida ? durTramo(elegida.duracion, max) : 0);
  const margen = $derived(elegida ? Math.max(0, elegida.duracion - largo) : 0);
  const ventana = $derived(elegida ? Math.round((anchoPista * largo) / elegida.duracion) : 0);
  const avance = $derived(elegida && sonando === elegida.cancion.id ? Math.min(1, pos / elegida.duracion) : null);
  function mover(inicio: number) {
    if (!elegida) return;
    elegida = { ...elegida, ...tramo(inicio, elegida.duracion, max) };
  }
  function probar() { if (elegida) sonar(elegida.cancion, elegida.inicio, elegida.fin); }
  function fijar(inicio: number) { mover(inicio); probar(); }
  const seg = (n: number) => `0:${String(Math.floor(n)).padStart(2, '0')}`;
</script>

{#if !elegida}
  <div class="busca">
    <input type="search" bind:value={q} oninput={alEscribir} onkeydown={alPulsar} placeholder="Busca una canción o un artista"
      aria-label="Buscar canción" autocomplete="off" enterkeyhint="search" maxlength="80" />
    <div class="estado" role="status">
      {#if buscando}Buscando…{:else if buscado && !resultados.length}Deezer no encuentra «{buscado}». Prueba con el título y el artista.{/if}
    </div>
    {#if resultados.length}
      <ul class="lista">
        {#each resultados as c (c.id)}
          <li class:activa={sonando === c.id}>
            <button type="button" class="escuchar" onclick={() => (activa(c) ? parar() : sonar(c))}
              aria-label={activa(c) ? `Parar ${c.titulo}` : `Escuchar ${c.titulo}`}>
              {#if c.portada}<img src={c.portada} alt="" loading="lazy" width="52" height="52" />{/if}
              <span class="icono" aria-hidden="true">{cargando === c.id ? '…' : sonando === c.id ? '❚❚' : '▶'}</span>
            </button>
            <button type="button" class="cual" onclick={() => elegir(c)}>
              <span class="tit">{c.titulo}</span>
              <span class="art">{c.artista}</span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
{:else}
  <div class="elegida">
    <div class="ficha">
      {#if elegida.cancion.portada}<img src={elegida.cancion.portada} alt="" width="92" height="92" />{/if}
      <div class="datos">
        <strong>{elegida.cancion.titulo}</strong>
        <span class="art">{elegida.cancion.artista}</span>
        <button type="button" class="secondary small" onclick={cambiar}>Elegir otra</button>
      </div>
    </div>

    <p class="que">Sonará de <strong>{seg(elegida.inicio)}</strong> a <strong>{seg(elegida.fin)}</strong> del fragmento</p>
    <div class="pista" bind:clientWidth={anchoPista} style="--ventana:{ventana}px">
      {#if avance != null}<span class="cabezal" style="left:{avance * 100}%"></span>{/if}
      <input type="range" min="0" max={margen} step="0.1" value={elegida.inicio} disabled={margen <= 0} aria-label="Inicio del tramo"
        aria-valuetext="de {seg(elegida.inicio)} a {seg(elegida.fin)}"
        oninput={(e) => { parar(); mover(+e.currentTarget.value); }} onchange={probar} />
    </div>
    <div class="row atajos">
      <button type="button" class="small" onclick={() => (activa(elegida!.cancion) ? parar() : probar())}>
        {cargando === elegida.cancion.id ? 'Cargando…' : sonando === elegida.cancion.id ? '❚❚ Parar' : '▶ Escuchar'}
      </button>
      <button type="button" class="secondary small" onclick={() => fijar(0)}>Desde el principio</button>
      <button type="button" class="secondary small" onclick={() => fijar(inicioAleatorio(elegida!.duracion, max))}>Aleatorio</button>
    </div>
    <p class="hint">Deezer ofrece un fragmento de {Math.round(elegida.duracion)} segundos de cada canción. Arrastra la barra para escoger los {Math.round(largo)} segundos que sonarán.</p>
  </div>
{/if}
{#if error}<p class="error">{error}</p>{/if}
<div class="pie"><LogoDeezer alto={20} /><span>Música de Deezer, solo para uso privado y no comercial.</span></div>

<style>
  .estado { min-height: 1.5em; margin: .5rem .2rem; color: var(--text-dim); font-size: .95em; }
  .lista { list-style: none; margin: 0 -.5rem; padding: 0; max-height: min(52vh, 420px); overflow-y: auto; overscroll-behavior: contain; }
  li { display: flex; align-items: center; gap: .75rem; padding: .35rem .5rem; border-radius: 10px; }
  li:hover, li.activa { background: var(--surface-strong); }
  li.activa .tit { color: var(--gold); }
  .escuchar, .cual { background: none; box-shadow: none; color: inherit; border-radius: 6px; padding: 0; }
  .escuchar:hover, .cual:hover { filter: none; }
  .escuchar:active, .cual:active { transform: none; box-shadow: none; }
  .escuchar { position: relative; flex: none; width: 52px; height: 52px; justify-content: center; overflow: hidden; background: rgba(0, 0, 0, .4); }
  .escuchar img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .icono {
    position: relative; width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center;
    background: rgba(10, 5, 32, .72); color: #fff; font-size: .72rem; line-height: 1;
  }
  .cual { flex: 1; min-width: 0; min-height: 52px; display: grid; align-content: center; justify-items: start; gap: .1rem; text-align: left; }
  .tit, .art { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .art { color: var(--text-dim); font-weight: 400; font-size: .92em; }
  button:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }

  .ficha { display: flex; gap: 1rem; align-items: center; }
  .ficha img { border-radius: 10px; flex: none; }
  .datos { min-width: 0; display: grid; justify-items: start; gap: .2rem; }
  .datos strong { font-size: 1.15rem; line-height: 1.2; overflow-wrap: anywhere; }
  .datos button { margin-top: .3rem; }
  .que { margin: 1rem 0 .5rem; }
  .que strong { color: var(--gold); font-variant-numeric: tabular-nums; }

  /* La ventana de 20 s es el propio tirador del control: se arrastra con el dedo o con las flechas. */
  .pista { position: relative; height: 52px; border-radius: 12px; background: rgba(0, 0, 0, .38); overflow: hidden; }
  .pista:focus-within { outline: 2px solid var(--gold); outline-offset: 2px; }
  .pista input {
    appearance: none; -webkit-appearance: none; position: absolute; inset: 0; width: 100%; height: 100%;
    margin: 0; padding: 0; border: 0; background: none; cursor: grab; touch-action: pan-y;
  }
  .pista input:focus { outline: none; }
  .pista input:active { cursor: grabbing; }
  .pista input::-webkit-slider-runnable-track { height: 52px; background: none; }
  .pista input::-webkit-slider-thumb {
    -webkit-appearance: none; width: var(--ventana); height: 52px; border-radius: 12px; border: 2px solid var(--gold);
    background: rgba(247, 201, 72, .24);
  }
  .pista input::-moz-range-track { height: 52px; background: none; }
  .pista input::-moz-range-thumb {
    box-sizing: border-box; width: var(--ventana); height: 52px; border-radius: 12px; border: 2px solid var(--gold);
    background: rgba(247, 201, 72, .24);
  }
  .cabezal { position: absolute; top: 0; bottom: 0; width: 3px; margin-left: -1px; background: var(--pink); z-index: 1; pointer-events: none; }
  .atajos { margin-top: .8rem; gap: .5rem; }

  .pie { display: flex; align-items: center; gap: .4rem; flex-wrap: wrap; margin-top: .6rem; color: var(--text-dim); font-size: .85em; }
  .pie :global(img) { margin-left: 0 !important; }
</style>
