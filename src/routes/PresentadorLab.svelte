<script lang="ts">
  // Banco de pruebas del presentador: un escenario de ensayo (bola y personajes) para ver su
  // comportamiento en cada momento de la partida, elegir cabeza, traje y voz, y guardar la
  // configuración que usará el bombo de este navegador.
  import { onDestroy, onMount } from 'svelte';
  import Presentador, { AJUSTE_FOTO } from '../components/Presentador.svelte';
  import Personaje, { type Reaccion } from '../components/Personaje.svelte';
  import Ball from '../components/Ball.svelte';
  import { TOTAL_BALLS } from '../lib/cards';
  import { APODOS, FRASES, varsBola } from '../lib/presentador';
  import { ACCIONES, Actor, type Accion, type Punto } from '../lib/actuacion';
  import { Escena } from '../lib/presentadorEscena';
  import { bocaDeAudio, vocesEs } from '../lib/voz';
  import { cargarConfig, elevenConfigDe, guardarConfig, type ConfigPresentador } from '../lib/presentadorConfig';
  import { procesarFotoPresentador } from '../lib/fotoPresentador';
  import {
    contarCacheEleven, frasesPrecarga, limpiarCacheEleven, listarVocesEleven, sintetizarEleven, type ElevenVoice,
  } from '../lib/elevenlabs';
  import { showToast } from '../lib/toast.svelte';

  let cfg = $state<ConfigPresentador>(cargarConfig());
  let dice = $state<string | null>(null);
  let texto = $state('¡El 15! La niña bonita.');
  let voces = $state<SpeechSynthesisVoice[]>([]);
  let vocesEleven = $state<ElevenVoice[]>([]);
  let cargandoVoces = $state(false);
  let precargando = $state<{ done: number; total: number } | null>(null);
  let cacheCount = $state(0);
  let pararPrecarga = false;
  let audioUrl = $state<string | null>(null);
  let audioEl = $state<HTMLAudioElement | null>(null);
  let aviso = $state('');
  let pararAudio: (() => void) | null = null;
  let mostrarGuia = $state(true);
  let ajustandoMandibula = $state(false);

  const reducido = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const actor = new Actor({ calma: reducido });
  const escena = new Escena(actor, () => cfg, (t) => (dice = t));

  // ---- escenario de ensayo ----
  const AMIGOS = [
    { id: 'gato', nombre: 'Marta' }, { id: 'anis', nombre: 'Luis' }, { id: 'cerveza', nombre: 'Ana' }, { id: 'trombon', nombre: 'Pepe' },
  ];
  let bola = $state(15);
  let escenarioEl = $state<HTMLElement | null>(null);
  let presEl = $state<HTMLElement | null>(null);
  let bolaEl = $state<HTMLElement | null>(null);
  let filaEl = $state<HTMLElement | null>(null);
  const amigoEls: HTMLElement[] = $state([]);
  let reacs = $state<Record<number, Reaccion>>({});
  let reacSeq = 0;
  let presW = $state(220);
  let timers: ReturnType<typeof setTimeout>[] = [];
  let simulando = $state(false);

  /** Punto de un elemento respecto al sitio del presentador (centro, a la altura de los hombros), en anchos. */
  function punto(el: HTMLElement | null | undefined): Punto | undefined {
    if (!el || !presEl) return undefined;
    const a = presEl.getBoundingClientRect(), b = el.getBoundingClientRect();
    return { dx: (b.left + b.width / 2 - (a.left + a.width / 2)) / a.width, dy: (b.top + b.height / 2 - (a.top + a.height * 0.618)) / a.width };
  }
  function ubicar() {
    if (!escenarioEl || !presEl) return;
    const e = escenarioEl.getBoundingClientRect(), a = presEl.getBoundingClientRect();
    presW = Math.round(Math.max(150, Math.min(240, e.width * 0.26)));
    actor.limites.max = Math.max(0, (e.right - a.left - a.width * 1.3) / a.width);
    actor.puntos = { bola: punto(bolaEl), fila: punto(filaEl), pantalla: punto(bolaEl) };
  }
  const luego = (ms: number, f: () => void) => { timers.push(setTimeout(f, ms)); };
  const amigo = () => Math.floor(Math.random() * AMIGOS.length);
  function reaccion(i: number, r: Omit<Reaccion, 'seq'>) { reacs[i] = { seq: ++reacSeq, ...r }; }

  function cantarBola() {
    ubicar();
    actor.cuentaAtras();
    luego(1600, () => {
      const conApodo = Object.keys(APODOS).map(Number);
      bola = Math.random() < 0.6 ? conApodo[Math.floor(Math.random() * conApodo.length)] : 1 + Math.floor(Math.random() * TOTAL_BALLS);
      actor.bola();
      escena.frase('bola', varsBola(bola), { numero: actor.puntos.bola });
    });
  }
  function video() {
    ubicar();
    escena.frase('antesClip');
    luego(2200, () => { escena.callar(); actor.apartarse(); });
    luego(7000, () => { actor.volver(); actor.revelado(); escena.frase('revelado', { quien: 'la tía Carmen' }); });
  }
  function canta(tipo: 'canto' | 'linea' | 'bingo') {
    ubicar();
    const i = amigo();
    const p = punto(amigoEls[i]);
    if (tipo === 'canto') actor.canto(p); else if (tipo === 'linea') actor.linea(p); else actor.bingo(p);
    reaccion(i, { n: 5, say: tipo === 'canto' ? '¡LÍNEA!' : tipo === 'linea' ? '¡Olé!' : '¡BINGO!' });
    escena.frase(tipo, { nombre: AMIGOS[i].nombre }, { prioridad: tipo === 'canto' ? 2 : 3, nombre: p });
    if (tipo !== 'canto') luego(4500, () => actor.irA(0));
  }
  function falsa() { actor.falsa(); escena.frase('falsa', {}, { prioridad: 2 }); }
  function aUna() { ubicar(); actor.aUna(); escena.frase('aUna', { k: 3 }); }
  function sequia() { actor.sequia(); escena.frase('sequia'); }
  function suelta() { ubicar(); escena.frase('suelta'); }
  function toque() {
    ubicar();
    const i = amigo();
    reaccion(i, { n: 1 + Math.floor(Math.random() * 4) });
    const p = punto(amigoEls[i]);
    if (p) actor.notarToque(p);
  }
  function entrar(id?: string) {
    ubicar();
    escena.callar();
    actor.entrar();
    luego(900, () => {
      const f = id ? FRASES.find((x) => x.id === id) : null;
      if (f) escena.decir(f.t, f.gesto ?? 'celebra');
      else escena.frase('inicio');
    });
  }
  function hacer(a: Accion) {
    if (!Number.isFinite(ACCIONES[a].dur) && actor.haciendo(a)) actor.parar(a);
    else actor.hacer(a);
  }
  function decirTexto() {
    ubicar();
    escena.decir(texto, 'habla', { numero: /\d/.test(texto) ? actor.puntos.bola : undefined });
  }

  /** Partida simulada: una bola cada pocos segundos y, de vez en cuando, algo que pasa. */
  function simular() {
    simulando = !simulando;
    if (!simulando) { timers.forEach(clearTimeout); timers = []; return; }
    const ronda = () => {
      if (!simulando) return;
      const r = Math.random();
      cantarBola();
      if (r < 0.15) luego(4200, video);
      else if (r < 0.25) luego(4200, () => canta('canto'));
      else if (r < 0.32) luego(4200, () => canta('linea'));
      else if (r < 0.38) luego(4200, aUna);
      else if (r < 0.44) luego(4200, falsa);
      for (let k = 0; k < 3; k++) luego(1500 + Math.random() * 6000, toque);
      luego(r < 0.15 ? 13000 : 8000, ronda);
    };
    entrar();
    luego(3500, ronda);
  }

  onMount(() => {
    const load = () => (voces = vocesEs());
    load();
    contarCacheEleven().then((n) => (cacheCount = n));
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.addEventListener?.('voiceschanged', load);
    ubicar();
    const ro = new ResizeObserver(ubicar);
    if (escenarioEl) ro.observe(escenarioEl);
    actor.entrar();
    return () => {
      ro.disconnect();
      if (typeof speechSynthesis !== 'undefined') speechSynthesis.removeEventListener?.('voiceschanged', load);
    };
  });
  onDestroy(() => {
    pararPrecarga = true;
    escena.destruir();
    pararAudio?.();
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    timers.forEach(clearTimeout);
  });

  async function cargarVocesEleven() {
    aviso = '';
    cargandoVoces = true;
    try {
      vocesEleven = await listarVocesEleven(cfg.elevenKey);
      if (!cfg.elevenVoiceId && vocesEleven.length) cfg.elevenVoiceId = vocesEleven[0].voice_id;
      showToast(`${vocesEleven.length} voces cargadas de ElevenLabs.`, { tone: 'ok' });
    } catch (e) {
      aviso = e instanceof Error ? e.message : String(e);
    } finally {
      cargandoVoces = false;
    }
  }

  async function precargarVoz() {
    const elCfg = elevenConfigDe(cfg);
    if (!elCfg) { aviso = 'Introduce la clave API y un Voice ID de ElevenLabs antes de precargar.'; return; }
    aviso = '';
    pararPrecarga = false;
    const lista = frasesPrecarga();
    precargando = { done: 0, total: lista.length };
    let fallos = 0;
    for (const frase of lista) {
      if (pararPrecarga) break;
      try {
        await sintetizarEleven(frase, elCfg);
      } catch (e) {
        fallos++;
        aviso = e instanceof Error ? e.message : String(e);
        if (/401|429/.test(aviso)) break;
      }
      precargando = { done: (precargando?.done ?? 0) + 1, total: lista.length };
    }
    cacheCount = await contarCacheEleven();
    const hecha = precargando?.done ?? 0;
    precargando = null;
    if (!pararPrecarga && fallos === 0) {
      showToast(`✓ ${hecha} frases precargadas en caché offline.`, { tone: 'ok' });
    }
  }

  async function borrarCacheVoz() {
    const n = await limpiarCacheEleven();
    cacheCount = 0;
    showToast(`Caché de voz borrada (${n} frases).`, { tone: 'info' });
  }

  function borrarClaveEleven() {
    cfg.elevenKey = '';
    cfg.proveedor = 'navegador';
    vocesEleven = [];
    showToast('Clave de ElevenLabs borrada de este navegador.', { tone: 'info' });
  }

  $effect(() => { guardarConfig($state.snapshot(cfg) as ConfigPresentador); });

  async function subirFoto(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    aviso = '';
    try {
      const { dataUrl, recorte } = await procesarFotoPresentador(file);
      cfg.foto = dataUrl;
      cfg.variante = 'foto';
      cfg.ajuste = { ...AJUSTE_FOTO, recorte };
      mostrarGuia = true;
      showToast(
        recorte === 'silueta'
          ? 'Foto sin fondo detectada: se mantiene la silueta real.'
          : 'Foto cargada con recorte en óvalo. Para la silueta real del pelo, sube un PNG sin fondo.',
        { tone: 'ok' },
      );
    } catch {
      aviso = 'No se ha podido leer esa imagen. Prueba con otro fichero.';
    }
  }
  function subirAudio(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = URL.createObjectURL(file);
  }
  function tocarAudio() {
    if (!audioEl) return;
    escena.callar();
    pararAudio?.();
    actor.hablar('');
    pararAudio = bocaDeAudio(audioEl, (v) => (actor.boca = v));
    audioEl.currentTime = 0;
    audioEl.play().catch((err) => (aviso = String(err)));
    audioEl.onended = () => { pararAudio?.(); pararAudio = null; actor.finHabla(); };
  }
</script>

<svelte:window onpointerup={() => (ajustandoMandibula = false)} onpointercancel={() => (ajustandoMandibula = false)} onblur={() => (ajustandoMandibula = false)} />

<div class="lab">
  <section class="escenario" bind:this={escenarioEl}>
    <div class="tablas"></div>
    <div class="bola" bind:this={bolaEl}>{#key bola}<Ball number={bola} size={96} />{/key}</div>
    <div class="fila" bind:this={filaEl}>
      {#each AMIGOS as a, i (a.id)}
        <div class="amigo" bind:this={amigoEls[i]}><Personaje id={a.id} size={64} react={reacs[i] ?? null} /><span>{a.nombre}</span></div>
      {/each}
    </div>
    <div class="pj" bind:this={presEl}>
      <Presentador {actor} variante={cfg.variante} traje={cfg.traje} foto={cfg.foto} ajuste={cfg.ajuste} {dice} size={presW}
        guiaMandibula={cfg.variante === 'foto' && !!cfg.foto && (mostrarGuia || ajustandoMandibula)}
        abrirMandibula={ajustandoMandibula} />
    </div>
  </section>

  <section class="card-panel mandos">
    <h2>Presentador · pruebas</h2>
    <p class="hint">El escenario de la izquierda es un ensayo: pulsa un momento de la partida y mira cómo actúa. Lo que elijas de cabeza, traje y voz se guarda en este navegador y lo usa el bombo.</p>

    <fieldset>
      <legend>Momentos de la partida</legend>
      <div class="row wrap">
        <button class="small" class:secondary={!simulando} onclick={simular}>{simulando ? '■ Parar partida simulada' : '▶ Partida simulada'}</button>
      </div>
      <div class="row wrap">
        <button class="secondary small" onclick={() => entrar('ini1')}>Inicio 1 (~30 s)</button>
        <button class="secondary small" onclick={() => entrar('ini2')}>Inicio 2 (~30 s)</button>
        <button class="secondary small" onclick={cantarBola}>Cuenta atrás y bola</button>
        <button class="secondary small" onclick={video}>Vídeo (se aparta) y revelado</button>
        <button class="secondary small" onclick={() => canta('canto')}>Alguien canta</button>
        <button class="secondary small" onclick={() => canta('linea')}>Línea</button>
        <button class="secondary small" onclick={() => canta('bingo')}>Bingo</button>
        <button class="secondary small" onclick={falsa}>Falsa alarma</button>
        <button class="secondary small" onclick={aUna}>Tres a una</button>
        <button class="secondary small" onclick={sequia}>Veinte bolas sin línea</button>
        <button class="secondary small" onclick={suelta}>Frase suelta</button>
        <button class="secondary small" onclick={toque}>Toque desde un móvil</button>
      </div>
      <div class="row"><input bind:value={texto} aria-label="Texto" /><button onclick={decirTexto}>Decir</button></div>
      <details>
        <summary>Gestos sueltos</summary>
        <div class="row wrap">
          {#each Object.keys(ACCIONES) as a (a)}<button class="secondary small" onclick={() => hacer(a as Accion)}>{a}</button>{/each}
        </div>
      </details>
    </fieldset>

    <fieldset>
      <legend>Cabeza</legend>
      <label class="opt"><input type="radio" bind:group={cfg.variante} value="cartulina" /> Dibujada en cartulina</label>
      <label class="opt"><input type="radio" bind:group={cfg.variante} value="foto" disabled={!cfg.foto} /> Foto recortada (mandíbula articulada)</label>
      <label for="foto">Foto de la cara (de frente, boca cerrada; mejor PNG sin fondo)</label>
      <input id="foto" type="file" accept="image/*" onchange={subirFoto} />
      {#if cfg.variante === 'foto' && cfg.foto}
        <div class="row wrap">
          <label class="opt"><input type="radio" bind:group={cfg.ajuste.recorte} value="silueta" /> Silueta real (PNG sin fondo)</label>
          <label class="opt"><input type="radio" bind:group={cfg.ajuste.recorte} value="ovalo" /> Recorte en óvalo</label>
        </div>
        <div class="sliders">
          <label>Línea de la mandíbula
            <input type="range" min="0.35" max="0.9" step="0.01" bind:value={cfg.ajuste.mandibula}
              onpointerdown={() => (ajustandoMandibula = true)} />
          </label>
          <label>Ancho de la boca
            <input type="range" min="0.16" max="1" step="0.01" bind:value={cfg.ajuste.anchoBoca}
              onpointerdown={() => (ajustandoMandibula = true)} />
          </label>
          <label>Centrar boca
            <input type="range" min="-45" max="45" step="1" bind:value={cfg.ajuste.bocaX}
              onpointerdown={() => (ajustandoMandibula = true)} />
          </label>
          <label>Zoom <input type="range" min="0.6" max="2.5" step="0.01" bind:value={cfg.ajuste.zoom} /></label>
          <label>Horizontal <input type="range" min="-60" max="60" step="1" bind:value={cfg.ajuste.ox} /></label>
          <label>Vertical <input type="range" min="-60" max="60" step="1" bind:value={cfg.ajuste.oy} /></label>
        </div>
        <label class="opt"><input type="checkbox" bind:checked={mostrarGuia} /> Mostrar línea guía de la mandíbula (solo en pruebas)</label>
        <p class="hint">Ajusta altura, ancho y centro de la línea dorada para encajarla justo sobre las comisuras de la boca: al arrastrar se abre en directo.</p>
        <div class="row wrap">
          <button type="button" class="secondary small" onclick={decirTexto}>▶ Probar boca hablando</button>
          <button type="button" class="secondary small" onclick={() => { cfg.foto = null; cfg.variante = 'cartulina'; }}>Quitar foto</button>
        </div>
      {/if}
    </fieldset>

    <fieldset>
      <legend>Traje</legend>
      <label class="opt"><input type="radio" bind:group={cfg.traje} value="lentejuelas" /> Chaqueta de lentejuelas</label>
      <label class="opt"><input type="radio" bind:group={cfg.traje} value="esmoquin" /> Esmoquin</label>
    </fieldset>

    <fieldset>
      <legend>Voz del presentador</legend>
      <label class="opt"><input type="radio" bind:group={cfg.proveedor} value="navegador" /> Voz del navegador (local, gratuita)</label>
      <label class="opt"><input type="radio" bind:group={cfg.proveedor} value="elevenlabs" /> ElevenLabs (voz clonada / realista)</label>

      {#if cfg.proveedor === 'elevenlabs'}
        <div class="el-box">
          <label for="el-key">API Key de ElevenLabs (solo se guarda en este navegador)</label>
          <div class="row">
            <input id="el-key" class="grow" type="password" bind:value={cfg.elevenKey} placeholder="sk_..." autocomplete="off" />
            <button type="button" class="secondary small" disabled={cargandoVoces || !cfg.elevenKey.trim()} onclick={cargarVocesEleven}>
              {cargandoVoces ? 'Cargando…' : 'Cargar mis voces'}
            </button>
          </div>

          {#if vocesEleven.length}
            <label for="el-vsel">Elegir voz de tu cuenta</label>
            <select id="el-vsel" bind:value={cfg.elevenVoiceId}>
              {#each vocesEleven as v (v.voice_id)}
                <option value={v.voice_id}>{v.name}{v.category === 'cloned' ? ' · clonada' : ''}</option>
              {/each}
            </select>
          {/if}

          <label for="el-vid">Voice ID</label>
          <input id="el-vid" bind:value={cfg.elevenVoiceId} placeholder="Pega el Voice ID o cárgalo arriba" autocomplete="off" />

          <label for="el-mod">Modelo</label>
          <select id="el-mod" bind:value={cfg.elevenModel}>
            <option value="eleven_flash_v2_5">Flash v2.5 · ultrarrápida y mitad de créditos (recomendada)</option>
            <option value="eleven_multilingual_v2">Multilingual v2 · máxima expresividad</option>
          </select>

          <label class="slider-one">
            Estabilidad ({cfg.elevenStability.toFixed(2)})
            <input type="range" min="0.15" max="0.85" step="0.05" bind:value={cfg.elevenStability} />
          </label>
          <label class="slider-one">
            Velocidad ({cfg.elevenSpeed.toFixed(2)}×)
            <input type="range" min="0.7" max="1.15" step="0.02" bind:value={cfg.elevenSpeed} />
          </label>
          <p class="hint">Por defecto habla más pausado (0.86×). Menor estabilidad = más expresiva; mayor = más constante. Si falla la red, cae sola a la voz del navegador.</p>

          <div class="row wrap">
            <button type="button" class="small" disabled={!!precargando || !elevenConfigDe(cfg)} onclick={decirTexto}>▶ Probar frase</button>
            {#if precargando}
              <button type="button" class="secondary small" onclick={() => (pararPrecarga = true)}>Detener ({precargando.done}/{precargando.total})</button>
            {:else}
              <button type="button" class="secondary small" disabled={!elevenConfigDe(cfg)} onclick={precargarVoz}>Precargar {TOTAL_BALLS} bolas y frases fijas</button>
            {/if}
            {#if cacheCount > 0}
              <button type="button" class="secondary small" disabled={!!precargando} onclick={borrarCacheVoz}>Borrar caché ({cacheCount})</button>
            {/if}
            {#if cfg.elevenKey}
              <button type="button" class="danger small" onclick={borrarClaveEleven}>Borrar clave</button>
            {/if}
          </div>

          {#if precargando}
            <div class="pbar"><div style="width:{(precargando.done / precargando.total) * 100}%"></div></div>
          {/if}
          <p class="hint">En caché offline: <strong>{cacheCount}</strong> {cacheCount === 1 ? 'frase' : 'frases'}. Precargar antes de la fiesta garantiza latencia 0 ms y funciona sin Wi-Fi.</p>
        </div>
      {:else}
        <select bind:value={cfg.voz} aria-label="Voz">
          <option value={null}>Automática (primera local en español)</option>
          {#each voces as v (v.name)}<option value={v.name}>{v.name} · {v.lang}{v.localService ? ' · local' : ' · en red'}</option>{/each}
        </select>
        {#if !voces.length}<p class="hint">Este navegador no ofrece voces en español: la boca se moverá sin sonido.</p>{/if}
        <p class="hint">Mejor una voz «local»: las de red de Chrome no avisan de cada palabra y la boca se sincroniza peor.</p>
      {/if}

      <label class="opt"><input type="checkbox" bind:checked={cfg.mudo} /> Sin sonido (solo bocadillo y boca)</label>
      <label for="aud">Voz grabada (prueba de boca por volumen)</label>
      <input id="aud" type="file" accept="audio/*" onchange={subirAudio} />
      {#if audioUrl}
        <audio bind:this={audioEl} src={audioUrl} preload="auto"></audio>
        <button class="secondary small" onclick={tocarAudio}>▶ Reproducir con la boca</button>
      {/if}
      {#if aviso}<p class="error">{aviso}</p>{/if}
    </fieldset>
  </section>
</div>

<style>
  .lab { display: grid; grid-template-columns: minmax(360px, 1fr) minmax(320px, 460px); gap: 1.5rem; align-items: start; padding: 1rem; }
  .escenario {
    position: sticky; top: 1rem; height: min(82vh, 760px); border-radius: 18px; overflow: hidden;
    background: radial-gradient(ellipse at 60% 30%, #123b28, #080b10 72%);
  }
  .tablas {
    position: absolute; left: 0; right: 0; bottom: 0; height: 30px; border-top: 2px solid #f0c14b;
    background: radial-gradient(circle at 50% 4px, #fff6b0 0 2.5px, rgba(255, 214, 90, .5) 3.5px, transparent 7px) 0 0 / 28px 30px repeat-x, linear-gradient(#6b2f14, #3d1808);
  }
  .bola { position: absolute; right: 16%; top: 14%; }
  .fila { position: absolute; right: 14px; bottom: 26px; display: flex; gap: 6px; align-items: flex-end; z-index: 1; }
  .amigo { display: grid; justify-items: center; font-size: .8rem; font-weight: 700; }
  .pj { position: absolute; left: 24px; bottom: 26px; z-index: 2; }
  fieldset { border: 1px solid var(--border); border-radius: 12px; margin: 1rem 0 0; padding: .6rem .9rem .9rem; display: grid; gap: .45rem; }
  legend { font-weight: 700; padding: 0 .3rem; }
  .opt { display: flex; gap: .5rem; align-items: center; margin: 0; font-weight: 500; }
  .opt input { width: auto; }
  .sliders { display: grid; gap: .3rem; }
  .sliders label { display: grid; grid-template-columns: 9.5rem 1fr; align-items: center; margin: 0; font-size: .9rem; }
  .el-box {
    display: grid; gap: .45rem; padding: .75rem .85rem; border-radius: 12px; margin: .25rem 0;
    background: rgba(247, 201, 72, .06); border: 1px solid var(--border-gold);
  }
  .el-box label { margin: .25rem 0 0; font-size: .88rem; }
  .slider-one { display: grid; grid-template-columns: 9.5rem 1fr; align-items: center; gap: .5rem; }
  .pbar { height: 8px; border-radius: 999px; background: var(--surface-strong); overflow: hidden; }
  .pbar div { height: 100%; background: linear-gradient(90deg, var(--gold), var(--pink)); transition: width .2s; }
  .wrap { flex-wrap: wrap; gap: .4rem; }
  summary { cursor: pointer; font-weight: 600; margin: .3rem 0; }
  @media (max-width: 800px) { .lab { grid-template-columns: 1fr; } .escenario { position: relative; height: 70vh; } }
</style>
