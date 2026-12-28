<script lang="ts">
  // Ensayo de extracciones: el bombo de aire, los estilos de entrada de la bola y las cinemáticas
  // de los números especiales, sin necesidad de jugar una partida.
  import { onDestroy } from 'svelte';
  import BomboFisico from '../components/BomboFisico.svelte';
  import Salida from '../components/Salida.svelte';
  import { APODOS } from '../lib/presentador';
  import { ENTRADAS, ESPECIALES, duracionSalida, siguienteEntrada, type Entrada } from '../lib/extraccion';
  import type { Modo } from '../lib/bomboFisico';

  const TODAS = Array.from({ length: 90 }, (_, i) => i + 1);
  let quedan = $state<number[]>([...TODAS]);
  let modo = $state<Modo>('reposo');
  let extraer = $state<number | null>(null);
  let fuera = $state<number | null>(null);
  let boca = $state({ dx: 0, dy: -200 });
  let entrada = $state<Entrada>('salto');
  let eleccion = $state<Entrada | 'azar'>('azar');
  let ocupado = $state(false);
  let ancho = $state(0);
  let alto = $state(0);
  let timers: ReturnType<typeof setTimeout>[] = [];

  const W = $derived(Math.round(Math.max(220, Math.min(420, (alto || 700) * 0.55, (ancho || 600) * 0.6))));
  const ballSize = $derived(Math.round(Math.min(300, W * 0.78)));
  /** Bolas dentro del bombo: las que quedan más la que está subiendo por el tubo. */
  const enBombo = $derived(extraer != null ? [...quedan, extraer] : quedan);

  function sacar(n: number) {
    if (ocupado) return;
    if (!quedan.includes(n)) quedan = [...quedan, n]; // para repetir un especial
    ocupado = true;
    fuera = null;
    modo = 'mezcla';
    entrada = eleccion === 'azar' ? siguienteEntrada(entrada) : eleccion;
    // Mezcla como en la cuenta atrás y luego la saca.
    timers.push(setTimeout(() => { quedan = quedan.filter((x) => x !== n); extraer = n; }, 1800));
  }
  function sale(n: number, b: { dx: number; dy: number }) {
    boca = b;
    extraer = null;
    fuera = n;
    timers.push(setTimeout(() => { ocupado = false; modo = 'reposo'; }, duracionSalida(n, false) + 600));
  }
  function alAzar() { if (quedan.length) sacar(quedan[Math.floor(Math.random() * quedan.length)]); }
  function llenar() { timers.forEach(clearTimeout); timers = []; quedan = [...TODAS]; fuera = null; extraer = null; ocupado = false; modo = 'reposo'; }
  onDestroy(() => { timers.forEach(clearTimeout); timers = []; });
</script>

<div class="lab">
  <section class="escenario" bind:clientWidth={ancho} bind:clientHeight={alto}>
    <div class="zona" class:atras={fuera != null} style="width:{W}px; height:{Math.round(W * 590 / 460)}px; --cy:{(315 / 590) * 100}%">
      <div class="cuerpo"><BomboFisico numeros={enBombo} {modo} size={W} {extraer} onSale={sale} /></div>
      {#if fuera != null}
        {#key fuera + entrada}
          <div class="sale" style="width:{ballSize}px; height:{ballSize}px">
            <Salida number={fuera} {entrada} especial={ESPECIALES[fuera] ?? null} desde={boca} size={ballSize} />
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
    <h1>Extracciones · pruebas</h1>
    <p class="hint">Así sale cada bola en el bombo: se mezcla con el soplador, sube por el tubo y llega al centro con uno de tres estilos, que se alternan sin repetirse. Ocho números tienen además su propia escena.</p>
    <fieldset>
      <legend>Sacar una bola</legend>
      <div class="row wrap">
        <button class="small" onclick={alAzar} disabled={ocupado || !quedan.length}>Bola al azar</button>
        <button class="secondary small" onclick={llenar}>Volver a llenar el bombo</button>
        <button class="secondary small" onclick={() => (modo = modo === 'mezcla' ? 'reposo' : 'mezcla')} disabled={ocupado}>{modo === 'mezcla' ? 'Apagar el soplador' : 'Encender el soplador'}</button>
      </div>
      <p class="hint">Quedan {quedan.length} bolas.</p>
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
      <legend>Estilo de entrada</legend>
      <label class="opt"><input type="radio" bind:group={eleccion} value="azar" /> Alternar al azar (como en la partida)</label>
      {#each ENTRADAS as e (e)}
        <label class="opt"><input type="radio" bind:group={eleccion} value={e} /> {({ salto: 'Salto desde el tubo', rueda: 'Cae y rueda', zoom: 'Vuela hacia la cámara' })[e]}</label>
      {/each}
    </fieldset>
  </section>
</div>

<style>
  .lab { display: grid; grid-template-columns: minmax(360px, 1fr) minmax(320px, 440px); gap: 1.5rem; align-items: start; padding: 1rem; }
  .escenario {
    position: sticky; top: 1rem; height: min(86vh, 820px); border-radius: 18px; overflow: hidden; display: grid; place-items: center;
    background: radial-gradient(ellipse at 50% 35%, #3b1a63, #12062a 70%);
  }
  .zona { position: relative; }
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
