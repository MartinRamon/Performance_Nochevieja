<script lang="ts">
  // Ensayo de extracciones: el bombo de aire, los estilos de entrada de la bola y las cinemáticas
  // de los números especiales, sin necesidad de jugar una partida.
  import { onDestroy } from 'svelte';
  import BomboFisico from '../components/BomboFisico.svelte';
  import FondoBar from '../components/FondoBar.svelte';
  import Salida from '../components/Salida.svelte';
  import { sfx } from '../lib/sfx';
  import { APODOS } from '../lib/presentador';
  import { DURACION, ENTRADAS, ESPECIALES, duracionSalida, siguienteEntrada, type Dentro, type Entrada } from '../lib/extraccion';
  import { TOTAL_BALLS } from '../lib/cards';
  import type { Modo } from '../lib/bomboFisico';

  const TODAS = Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1);
  let quedan = $state<number[]>([...TODAS]);
  let modo = $state<Modo>('reposo');
  let extraer = $state<number | null>(null);
  let fuera = $state<number | null>(null);
  let boca = $state({ dx: 0, dy: -200 });
  let entrada = $state<Entrada>('salto');
  let eleccion = $state<Entrada | 'azar'>('azar');
  let ocupado = $state(false);
  // Lo que lleva dentro la bola (foto de muestra propia, dibujada en SVG)
  const FOTO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100"><defs><linearGradient id="c" x2="0" y2="1"><stop stop-color="#ff9a5c"/><stop offset="1" stop-color="#8a3f9e"/></linearGradient></defs><path fill="url(#c)" d="M0 0h160v100H0z"/><circle cx="80" cy="36" r="18" fill="#ffe9a8"/><path fill="#3a1f63" d="M0 100l42-44 40 44zM60 100l46-52 54 52z"/><g fill="#ffd2ab"><circle cx="58" cy="66" r="7"/><circle cx="80" cy="64" r="7"/><circle cx="102" cy="66" r="7"/></g><path fill="#e0313b" d="M47 100V84a11 11 0 0 1 22 0v16zM91 100V84a11 11 0 0 1 22 0v16z"/><path fill="#2a8fb0" d="M69 100V82a11 11 0 0 1 22 0v18z"/></svg>')}`;
  const CONTENIDOS: { id: string; nombre: string; dentro: Dentro | null }[] = [
    { id: 'nada', nombre: 'Nada: solo el número', dentro: null },
    { id: 'imagen', nombre: 'Foto o vídeo: su imagen', dentro: { tipo: 'imagen', url: FOTO } },
    { id: 'vinilo', nombre: 'Canción o audio: un vinilo, sin portada', dentro: { tipo: 'vinilo' } },
    { id: 'texto', nombre: 'Texto: unas comillas', dentro: { tipo: 'texto' } },
  ];
  let contenido = $state('imagen');
  let dentro = $state.raw<Dentro | null>(null);
  let asoma = $state(false);
  let ancho = $state(0);
  let alto = $state(0);
  let timers: ReturnType<typeof setTimeout>[] = [];

  const W = $derived(Math.round(Math.max(360, Math.min(820, (ancho || 800) * 0.88, (alto || 700) * 1.1))));
  const ballSize = $derived(Math.round(Math.min(260, W * 0.36)));
  /** Bolas sobre la mesa: las que quedan más la que está saliendo por la tronera. */
  const enBombo = $derived(extraer != null ? [...quedan, extraer] : quedan);

  function sacar(n: number) {
    if (ocupado) return;
    sfx.unlock();
    if (!quedan.includes(n)) quedan = [...quedan, n]; // para repetir un especial
    ocupado = true;
    fuera = null;
    asoma = false;
    dentro = CONTENIDOS.find((c) => c.id === contenido)?.dentro ?? null;
    modo = 'mezcla';
    entrada = eleccion === 'azar' ? siguienteEntrada(entrada) : eleccion;
    // Apunta con el taco como en la cuenta atrás y rompe el triángulo.
    timers.push(setTimeout(() => { quedan = quedan.filter((x) => x !== n); extraer = n; sfx.breakShot(); }, 1100));
  }
  function sale(n: number, b: { dx: number; dy: number }) {
    boca = b;
    extraer = null;
    fuera = n;
    const t = duracionSalida(n, !!dentro);
    if (dentro) timers.push(setTimeout(() => (asoma = true), t));
    timers.push(setTimeout(() => { ocupado = false; modo = 'reposo'; }, t + (dentro ? DURACION.asomar : 600)));
  }
  function alAzar() { if (quedan.length) sacar(quedan[Math.floor(Math.random() * quedan.length)]); }
  function llenar() { timers.forEach(clearTimeout); timers = []; quedan = [...TODAS]; fuera = null; extraer = null; ocupado = false; modo = 'reposo'; }
  onDestroy(() => { timers.forEach(clearTimeout); timers = []; });
</script>

<div class="lab">
  <section class="escenario" bind:clientWidth={ancho} bind:clientHeight={alto}>
    <FondoBar />
    <div class="zona" class:atras={fuera != null} style="width:{W}px; height:{Math.round(W * 420 / 680)}px; --cy:50%">
      <div class="cuerpo"><BomboFisico numeros={enBombo} {modo} size={W} {extraer} quieto={fuera != null} onSale={sale} /></div>
      {#if fuera != null}
        {#key fuera + entrada}
          <div class="sale" style="width:{ballSize}px; height:{ballSize}px">
            <Salida number={fuera} {entrada} especial={ESPECIALES[fuera] ?? null} desde={boca} size={ballSize} {dentro} {asoma} />
          </div>
          <div class="rotulo" style="top:calc(var(--cy) + {ballSize / 2 + 8}px)">
            <h2 class="ballno">¡El {fuera}!</h2>
            {#if APODOS[fuera]}<p class="apodo">{APODOS[fuera]}</p>{/if}
          </div>
        {/key}
      {/if}
    </div>
  </section>

  <section class="card-panel mandos">
    <h1>Extracciones · mesa de billar</h1>
    <p class="hint">En cada turno el taco rompe el triángulo de billar y la bola sorteada sale por la tronera con uno de tres tiros que se alternan sin repetirse.</p>
    <fieldset>
      <legend>Romper el triángulo</legend>
      <div class="row wrap">
        <button class="small" onclick={alAzar} disabled={ocupado || !quedan.length}>Bola al azar</button>
        <button class="secondary small" onclick={llenar}>Recolocar las {TOTAL_BALLS} bolas</button>
        <button class="secondary small" onclick={() => (modo = modo === 'mezcla' ? 'reposo' : 'mezcla')} disabled={ocupado}>{modo === 'mezcla' ? 'Retirar el taco' : 'Apuntar el taco'}</button>
      </div>
      <p class="hint">Quedan {quedan.length} bolas en la mesa.</p>
    </fieldset>
    <fieldset>
      <legend>Números especiales</legend>
      <div class="row wrap">
        {#each Object.keys(ESPECIALES).map(Number) as n (n)}
          <button class="secondary small" onclick={() => sacar(n)} disabled={ocupado}>{n} · {APODOS[n]}</button>
        {/each}
      </div>
    </fieldset>
    <fieldset>
      <legend>Qué lleva dentro</legend>
      {#each CONTENIDOS as c (c.id)}
        <label class="opt"><input type="radio" bind:group={contenido} value={c.id} /> {c.nombre}</label>
      {/each}
      <p class="hint">Con contenido, la bola gira y lo enseña un momento antes de abrirse.</p>
    </fieldset>
    <fieldset>
      <legend>Estilo de entrada</legend>
      <label class="opt"><input type="radio" bind:group={eleccion} value="azar" /> Alternar al azar (como en la partida)</label>
      {#each ENTRADAS as e (e)}
        <label class="opt"><input type="radio" bind:group={eleccion} value={e} /> {({ salto: 'Carambola en arco (Jump shot)', rueda: 'Tiro a banda con efecto', zoom: 'Tacada directa a cámara' })[e]}</label>
      {/each}
    </fieldset>
  </section>
</div>

<style>
  .lab { display: grid; grid-template-columns: minmax(360px, 1fr) minmax(320px, 440px); gap: 1.5rem; align-items: start; padding: 1rem; }
  .escenario {
    position: sticky; top: 1rem; height: min(86vh, 820px); border-radius: 18px; overflow: hidden; display: grid; place-items: center;
    background: #0b0d14;
  }
  .zona { position: relative; z-index: 1; }
  .cuerpo { transition: transform .6s cubic-bezier(.3, .7, .3, 1), opacity .6s; transform-origin: 50% var(--cy); }
  .atras .cuerpo { transform: scale(.62); opacity: .3; }
  .sale { position: absolute; left: 50%; top: var(--cy); transform: translate(-50%, -50%); z-index: 2; }
  .rotulo { position: absolute; left: 50%; transform: translateX(-50%); width: max-content; display: grid; justify-items: center; z-index: 2; }
  .ballno { font-size: clamp(2rem, 4vw, 3.4rem); margin: 0; color: var(--gold-2); animation: fadeup .6s .5s both; }
  .apodo { margin: 0; font-family: var(--font-display); font-size: clamp(1.2rem, 2.4vw, 2rem); color: var(--pink); animation: fadeup .6s .7s both; }
  @keyframes fadeup { from { transform: translateY(20px); opacity: 0; } }
  fieldset { border: 1px solid var(--border); border-radius: 12px; margin: 1rem 0 0; padding: .6rem .9rem .9rem; display: grid; gap: .45rem; }
  legend { font-weight: 700; padding: 0 .3rem; }
  .opt { display: flex; gap: .5rem; align-items: center; margin: 0; font-weight: 500; }
  .opt input { width: auto; }
  .wrap { flex-wrap: wrap; gap: .4rem; }
  @media (max-width: 800px) { .lab { grid-template-columns: 1fr; } .escenario { position: relative; height: 70vh; } }
</style>
