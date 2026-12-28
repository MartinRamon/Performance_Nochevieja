<script lang="ts">
  // Ensayo de los premios del final y de las reacciones, con una partida simulada: así se ve cómo
  // quedan sin tener que jugar una entera.
  import { onDestroy } from 'svelte';
  import Presentador from '../components/Presentador.svelte';
  import Premios, { type PasoPremios } from '../components/Premios.svelte';
  import Reacciones from '../components/Reacciones.svelte';
  import { Actor } from '../lib/actuacion';
  import { TOTAL_BALLS, checkCard, generateCards } from '../lib/cards';
  import { burst, fireworks } from '../lib/fx';
  import { REACCIONES } from '../lib/live';
  import { calcularPremios, juntar, type Premio } from '../lib/premios';
  import type { Disparador } from '../lib/presentador';
  import { cargarConfig } from '../lib/presentadorConfig';
  import { Escena } from '../lib/presentadorEscena';
  import { cryptoRng, shuffle } from '../lib/rng';
  import { TOTEM_IDS } from '../lib/totems';

  const NOMBRES = ['Ana', 'Luis', 'Marta', 'Paco', 'Lucía', 'Javi', 'Carmen', 'Nacho', 'Elena', 'Tío Ramón', 'Sara', 'Diego'];
  const COLORES = ['#ff4fa3', '#3be8ff', '#f7c948', '#3ddc84'];
  const foto = (i: number) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="${COLORES[i % 4]}"/><circle cx="5" cy="4" r="2" fill="#fff"/><path d="M1 10a4 4 0 0 1 8 0" fill="#fff"/></svg>`)}`;

  let premios = $state.raw<Premio[] | null>(null);
  let ronda = $state(0);
  let entrega = $state<Premios | null>(null);
  let reacciones = $state<Reacciones | null>(null);
  let ancho = $state(0);
  let alto = $state(0);
  let dice = $state<string | null>(null);
  const cfg = cargarConfig();
  const actor = new Actor({ calma: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches });
  const escena = new Escena(actor, () => cfg, (t) => (dice = t));
  const presW = $derived(Math.round(Math.max(120, Math.min(300, ancho * 0.16))));
  let stopFireworks: (() => void) | null = null;

  /** Juega una partida al azar hasta el bingo y calcula sus premios con el mismo código que el bombo. */
  function simular() {
    const cards = generateCards(NOMBRES.length, String(Math.random()));
    const orden = shuffle(Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1), cryptoRng());
    const salidas = new Set<number>();
    let lineAt = 0, line: number[] = [], bingo: number[] = [];
    for (const n of orden) {
      salidas.add(n);
      if (!line.length) { line = cards.filter((c) => checkCard(c, salidas).line).map((c) => c.number); lineAt = salidas.size; }
      bingo = cards.filter((c) => checkCard(c, salidas).bingo).map((c) => c.number);
      if (bingo.length) break;
    }
    premios = calcularPremios({
      cards, drawn: [...salidas], lineWinners: line, bingoWinners: bingo, lineAt,
      asignados: NOMBRES.map((player_name, i) => ({ number: i + 1, player_name, channel: 'digital', claimed_at: null, totem: TOTEM_IDS[i % TOTEM_IDS.length] })),
      toques: Object.fromEntries(NOMBRES.map((_, i) => [i + 1, Math.floor(Math.random() * 200)])),
      contenidos: Array.from({ length: 40 }, (_, i) => ({ autor: NOMBRES[Math.floor(Math.random() ** 2 * NOMBRES.length)], foto: foto(i) })),
    });
    ronda++;
  }
  const FRASE: Record<Premio['id'], Disparador> = { aUna: 'premioAUna', gafe: 'premioGafe', pesado: 'premioPesado', contenido: 'premioContenido' };
  let frase: ReturnType<typeof setTimeout> | undefined;
  function onPaso(paso: PasoPremios, p: Premio | null) {
    clearTimeout(frase);
    if (paso === 'sobre') escena.callar();
    else if (paso === 'inicio') escena.frase('premios', {}, { prioridad: 3 });
    else if (paso === 'fin') { stopFireworks?.(); stopFireworks = fireworks(3000); escena.frase('premiosFin', {}, { prioridad: 3 }); }
    else if (p) {
      burst(0.6);
      frase = setTimeout(() => escena.frase(FRASE[p.id], { nombre: juntar(p.ganadores.map((g) => g.nombre)), k: p.k }, { prioridad: 3 }), 900);
    }
  }
  const lluvia = () => reacciones?.lanzar(REACCIONES.map(() => 1 + Math.floor(Math.random() * 4)));
  onDestroy(() => { clearTimeout(frase); stopFireworks?.(); escena.destruir(); });
</script>

<div class="lab">
  <section class="escenario" bind:clientWidth={ancho} bind:clientHeight={alto}>
    <Reacciones bind:this={reacciones} />
    <div class="centro" style:padding-left="{presW}px">
      {#if premios}{#key ronda}<Premios bind:this={entrega} {premios} alto={alto - 60} {onPaso} />{/key}
      {:else}<p class="hint">Pulsa «Simular una partida» para ver la entrega.</p>{/if}
    </div>
    <div class="pres"><Presentador {actor} variante={cfg.variante} traje={cfg.traje} foto={cfg.foto} ajuste={cfg.ajuste} {dice} size={presW} /></div>
  </section>
  <section class="card-panel mandos">
    <h1>Premios y reacciones · pruebas</h1>
    <p class="hint">Los premios se calculan sobre una partida inventada con doce jugadores. En la fiesta salen al terminar, al pulsar «Entregar los premios».</p>
    <div class="row wrap">
      <button class="small" onclick={simular}>Simular una partida</button>
      <button class="secondary small" onclick={() => entrega?.avanzar()} disabled={!premios}>Siguiente paso</button>
    </div>
    <h3>Reacciones</h3>
    <div class="row wrap">
      {#each REACCIONES as e, i (e)}<button class="secondary small" onclick={() => reacciones?.lanzar(REACCIONES.map((_, k) => (k === i ? 1 : 0)))}>{e}</button>{/each}
      <button class="secondary small" onclick={lluvia}>Varios móviles a la vez</button>
    </div>
  </section>
</div>

<style>
  .lab { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 1rem; padding: 1rem; min-height: 100vh; box-sizing: border-box; }
  .escenario { position: relative; overflow: hidden; border: 1px solid var(--border); border-radius: var(--radius); min-height: 560px; display: grid; place-items: center; }
  .centro { position: relative; z-index: 1; width: 100%; box-sizing: border-box; padding: 1rem; display: grid; justify-items: center; }
  .pres { position: absolute; left: 10px; bottom: 10px; z-index: 2; }
  .mandos { align-self: start; }
  .mandos h1 { font-size: 1.3rem; }
  .wrap { flex-wrap: wrap; }
  @media (max-width: 900px) { .lab { grid-template-columns: minmax(0, 1fr); } }
</style>
