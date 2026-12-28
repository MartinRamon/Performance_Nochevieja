<script lang="ts" module>
  export type PasoPremios = 'inicio' | 'sobre' | 'abre' | 'fin';
</script>

<script lang="ts">
  // Entrega de premios: un sobre por premio; al abrirse asoma el personaje de quien lo gana.
  // Termina con el palmarés completo, pensado para la foto.
  import { onDestroy, onMount } from 'svelte';
  import { juntar, type Premio } from '../lib/premios';
  import type { TotemMood } from '../lib/totems';
  import Personaje from './Personaje.svelte';

  let { premios, auto = true, alto = 700, onPaso }: {
    premios: Premio[];
    /** Pasa solo al siguiente premio. El sobre se abre solo en cualquier caso. */
    auto?: boolean;
    /** Alto disponible en px (sin la fila de personajes). */
    alto?: number;
    onPaso?: (paso: PasoPremios, premio: Premio | null) => void;
  } = $props();

  const SOBRE_PRIMERO_MS = 5000; // deja hablar al presentador
  const SOBRE_MS = 3200;
  const ABIERTO_MS = 8500;

  let i = $state(0);
  let abierto = $state(false);
  let fin = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const premio = $derived(premios[i]);
  /** Estado del personaje según lo que ha ganado. */
  const ANIMO: Record<Premio['id'], TotemMood> = { aUna: 'cerca', gafe: 'telaranas', pesado: 'racha', contenido: 'reposo' };
  const A = $derived(Math.round(Math.max(190, Math.min(400, alto * 0.42)))); // alto de la escena del sobre
  const nombres = (p: Premio) => juntar(p.ganadores.map((g) => g.nombre));

  function luego(ms: number) { clearTimeout(timer); timer = setTimeout(avanzar, ms); }
  /** Siguiente paso: abrir el sobre, pasar al siguiente o mostrar el palmarés. */
  export function avanzar() {
    if (fin) return;
    clearTimeout(timer);
    if (!abierto) {
      abierto = true;
      onPaso?.('abre', premio);
      if (auto) luego(ABIERTO_MS);
    } else if (i + 1 < premios.length) {
      i++; abierto = false;
      onPaso?.('sobre', premio);
      luego(SOBRE_MS);
    } else {
      fin = true;
      onPaso?.('fin', null);
    }
  }
  onMount(() => { onPaso?.('inicio', null); luego(SOBRE_PRIMERO_MS); });
  onDestroy(() => clearTimeout(timer));
</script>

{#snippet figura(p: Premio, w: number)}
  {@const g = p.ganadores.slice(0, 3)}
  {#if p.id === 'contenido'}
    {@const fotos = g.flatMap((x) => x.fotos).slice(0, 3)}
    <span class="fotos" style="--f:{Math.round(w * 0.92)}px; --n:{fotos.length}">
      {#each fotos as f, k (k)}<img src={f} alt="" style="--k:{k - (fotos.length - 1) / 2}" />{:else}<span class="boleto">📸</span>{/each}
    </span>
  {:else}
    <span class="grupo">
      {#each g as x (x.card)}
        {#if x.totem}
          <Personaje id={x.totem} mood={ANIMO[p.id]} size={Math.round(w * (g.length > 1 ? 0.78 : 1))} react={{ seq: 1, n: 1, quiet: true }} title={x.nombre} />
        {:else}<span class="boleto" style="font-size:{w * 0.3}px">nº {x.card}</span>{/if}
      {/each}
    </span>
  {/if}
{/snippet}

<div class="raiz" class:fin style="min-height:{Math.round(alto - 60)}px">
{#if fin}
  <div class="palmares">
    <h1>Premios de la noche</h1>
    <ul style="--n:{premios.length}">
      {#each premios as p, k (p.id)}
        <li style="--d:{k * 0.18}s">
          <span class="mini">{@render figura(p, Math.round(Math.min(110, alto * 0.13)))}</span>
          <strong>{nombres(p)}</strong>
          <span class="tit">{p.titulo}</span>
          <span class="dato">{p.dato}</span>
        </li>
      {/each}
    </ul>
  </div>
{:else if premio}
  {#key premio.id}
    <div class="entrega" class:abierto>
      <h1>{premio.titulo}</h1>
      <p class="motivo">{premio.motivo}</p>
      <div class="escena" style="height:{A}px; --a:{A}px">
        <span class="luz"></span>
        <div class="sobre">
          <span class="dorso"></span>
          <span class="solapa"></span>
          {#if abierto}<div class="sale" class:foto={premio.id === 'contenido'}>{@render figura(premio, Math.round(A * (premio.id === 'contenido' ? 0.56 : 0.64)))}</div>{/if}
          <span class="frente"></span>
          <span class="lacre">{i + 1}</span>
        </div>
      </div>
      <!-- El hueco del nombre existe desde el principio para que nada se mueva al abrir -->
      <div class="quien" aria-live="polite">
        {#if abierto}
          <strong>{nombres(premio)}</strong>
          <span class="dato">{premio.dato}</span>
          {#if !auto}<button onclick={avanzar}>{i + 1 < premios.length ? 'Siguiente premio →' : 'Ver todos los premios →'}</button>{/if}
        {:else}<span class="espera">Y el premio es para…</span>{/if}
      </div>
    </div>
  {/key}
{/if}
</div>

<style>
  /* El palmarés va arriba: a media altura está el bocadillo del presentador */
  .raiz { display: grid; align-content: center; justify-items: center; width: 100%; }
  .raiz.fin { align-content: start; padding-top: 1rem; box-sizing: border-box; }
  .entrega { display: grid; justify-items: center; gap: .3rem; text-align: center; }
  h1 { margin: 0; font-size: clamp(1.9rem, 4vw, 3.6rem); color: var(--gold); text-wrap: balance; line-height: 1.1; animation: baja .5s both; }
  .motivo { margin: 0; font-size: clamp(1.1rem, 1.7vw, 1.6rem); color: var(--text-dim); animation: baja .5s .15s both; }
  @keyframes baja { from { transform: translateY(-20px); opacity: 0; } }

  .escena { position: relative; width: calc(var(--a) * 1.5); display: grid; align-items: end; justify-items: center; }
  .luz {
    position: absolute; left: 50%; bottom: 0; width: calc(var(--a) * 1.7); height: calc(var(--a) * 1.05); transform: translateX(-50%);
    background: linear-gradient(to top, rgba(255, 230, 140, .5), rgba(255, 230, 140, 0));
    clip-path: polygon(8% 100%, 92% 100%, 64% 0, 36% 0); opacity: 0; transition: opacity .5s;
  }
  .abierto .luz { opacity: 1; }
  .sobre {
    position: relative; width: calc(var(--a) * .86); height: calc(var(--a) * .5); perspective: 900px;
    animation: llega .7s cubic-bezier(.2, 1.3, .4, 1) both, nervios .5s 1.1s ease-in-out infinite;
  }
  .abierto .sobre { animation: none; }
  @keyframes llega { from { transform: translateY(120%) rotate(-8deg); opacity: 0; } }
  @keyframes nervios { 0%, 100% { transform: rotate(-1.2deg); } 50% { transform: rotate(1.2deg); } }
  .sobre > span { position: absolute; }
  .dorso, .frente { inset: 0; border-radius: 0 0 12px 12px; }
  .dorso { background: #4d0a26; }
  .solapa {
    left: 0; right: 0; top: 0; height: 64%; background: linear-gradient(#d6296a, #a8184c); transform-origin: 50% 0;
    clip-path: polygon(0 0, 100% 0, 50% 100%); transition: transform .45s ease-in, z-index 0s .22s; z-index: 4;
  }
  .abierto .solapa { transform: rotateX(178deg); z-index: 0; }
  .frente { z-index: 3; background: linear-gradient(#b51b50, #8a123d); clip-path: polygon(0 0, 50% 52%, 100% 0, 100% 100%, 0 100%); }
  .lacre {
    z-index: 5; left: 50%; top: 58%; width: 2.6em; height: 2.6em; margin: -1.3em 0 0 -1.3em; display: grid; place-items: center; border-radius: 50%;
    font: 1.1rem var(--font-display); color: #4a2a00; background: radial-gradient(circle at 35% 30%, #ffe9a6, var(--gold) 60%, var(--gold-3));
    box-shadow: 0 3px 8px rgba(0, 0, 0, .45); transition: opacity .15s, transform .3s;
  }
  .abierto .lacre { opacity: 0; transform: scale(1.8); }
  /* Las piernas quedan dentro del sobre; el dibujo del personaje deja aire por arriba para sus efectos */
  .sale { position: absolute; z-index: 2; left: 50%; bottom: 58%; animation: asoma .9s .35s cubic-bezier(.2, 1.35, .4, 1) both; }
  .sale.foto { bottom: 62%; }
  @keyframes asoma { from { transform: translate(-50%, 55%) scale(.5); opacity: 0; } 25% { opacity: 1; } to { transform: translate(-50%, 0); opacity: 1; } }

  .grupo { display: flex; justify-content: center; align-items: flex-end; }
  .fotos { position: relative; display: block; width: var(--f); height: calc(var(--f) * 1.15); }
  .fotos img {
    position: absolute; left: 0; top: 0; width: 100%; aspect-ratio: 1; object-fit: cover; box-sizing: border-box; border: calc(var(--f) * .06) solid #fff8ea; border-radius: 4px;
    box-shadow: 0 6px 18px rgba(0, 0, 0, .5); transform-origin: 50% 130%; transform: rotate(calc(var(--k) * 17deg));
  }
  .boleto {
    display: grid; place-items: center; padding: .5em .6em; border-radius: 8px; background: #fff8ea; color: #5a0d2c; font-family: var(--font-display);
    font-size: 3rem; line-height: 1; white-space: nowrap; box-shadow: 0 6px 18px rgba(0, 0, 0, .5);
  }

  .quien { display: grid; align-content: start; justify-items: center; gap: .3rem; min-height: clamp(6rem, 13vh, 8.5rem); padding-top: .8rem; }
  .quien strong { max-width: 560px; font-size: clamp(1.8rem, 3.6vw, 3.2rem); line-height: 1.1; text-wrap: balance; animation: sube .5s .75s both; }
  .quien .dato { animation: sube .5s 1s both; }
  .espera { font-size: clamp(1.2rem, 2vw, 1.8rem); color: var(--text-dim); animation: sube .5s .9s both; }
  @keyframes sube { from { transform: translateY(18px); opacity: 0; } }
  .dato { font-size: clamp(1.1rem, 1.9vw, 1.7rem); font-weight: 600; color: var(--gold-2); }

  .palmares { display: grid; justify-items: center; gap: 1rem; width: 100%; }
  .palmares ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 250px)); gap: .7rem; justify-content: center; width: 100%; }
  .palmares li { display: grid; grid-template-rows: auto auto auto auto; justify-items: center; align-content: start; gap: .25rem; animation: sube .5s var(--d) both; }
  .mini { display: grid; align-items: end; justify-items: center; height: clamp(100px, 17vh, 170px); }
  .palmares strong { font-size: clamp(1.1rem, 1.8vw, 1.7rem); line-height: 1.15; overflow-wrap: anywhere; }
  .tit { color: var(--gold); font-weight: 600; font-size: clamp(.9rem, 1.25vw, 1.2rem); white-space: nowrap; }
  .palmares .dato { font-size: clamp(.95rem, 1.2vw, 1.15rem); color: var(--text-dim); }

  @media (prefers-reduced-motion: reduce) {
    .sobre, .sale, h1, .motivo, .quien strong, .quien .dato, .espera, .palmares li { animation: none; }
    .sale { transform: translate(-50%, 0); }
    .solapa { transition: none; }
  }
</style>
