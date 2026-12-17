<script lang="ts">
  // Banco de pruebas del presentador: comparar diseños, probar la voz y la boca,
  // y guardar la configuración que usará el bombo (#/bombo/<evento>?presentador=1).
  import { onDestroy, onMount } from 'svelte';
  import Presentador, { AJUSTE_FOTO, type Pose } from '../components/Presentador.svelte';
  import { APODOS, Guion, varsBola, type Disparador, type Vars, type Visema } from '../lib/presentador';
  import { bocaDeAudio, decir, vocesEs } from '../lib/voz';
  import { cargarConfig, guardarConfig, type ConfigPresentador } from '../lib/presentadorConfig';

  let cfg = $state<ConfigPresentador>(cargarConfig());
  let boca = $state<Visema>('X');
  let pose = $state<Pose>('reposo');
  let dice = $state<string | null>(null);
  let texto = $state('¡El 15! La niña bonita.');
  let voces = $state<SpeechSynthesisVoice[]>([]);
  let audioUrl = $state<string | null>(null);
  let audioEl = $state<HTMLAudioElement | null>(null);
  let aviso = $state('');
  let cortar: (() => void) | null = null;
  let pararAudio: (() => void) | null = null;
  const guion = new Guion();

  onMount(() => {
    const load = () => (voces = vocesEs());
    load();
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.onvoiceschanged = load;
  });
  onDestroy(() => { cortar?.(); pararAudio?.(); });

  $effect(() => { guardarConfig($state.snapshot(cfg) as ConfigPresentador); });

  function hablar(t: string, gesto: Pose = 'habla') {
    cortar?.();
    dice = t; pose = gesto;
    cortar = decir(t, {
      voz: cfg.voz, mudo: cfg.mudo, onVisema: (v) => (boca = v),
      onFin: () => { pose = 'reposo'; setTimeout(() => { if (!cortar) dice = null; }, 1800); cortar = null; },
    });
  }
  function frase(on: Disparador, v: Vars = {}) {
    const r = guion.elegir(on, v);
    if (r) hablar(r.texto, r.gesto);
  }
  const bolaAlAzar = () => {
    const conApodo = Object.keys(APODOS).map(Number);
    const n = Math.random() < 0.6 ? conApodo[Math.floor(Math.random() * conApodo.length)] : 1 + Math.floor(Math.random() * 90);
    frase('bola', varsBola(n));
  };

  async function subirFoto(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    // Se reduce a 512 px para que quepa en el almacenamiento del navegador.
    const img = await createImageBitmap(file);
    const k = Math.min(1, 512 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    cfg.foto = c.toDataURL('image/jpeg', 0.85);
    cfg.variante = 'foto';
    cfg.ajuste = { ...AJUSTE_FOTO };
  }
  function subirAudio(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = URL.createObjectURL(file);
  }
  function tocarAudio() {
    if (!audioEl) return;
    cortar?.();
    pararAudio?.();
    dice = null; pose = 'habla';
    pararAudio = bocaDeAudio(audioEl, (v) => (boca = v));
    audioEl.currentTime = 0;
    audioEl.play().catch((err) => (aviso = String(err)));
    audioEl.onended = () => { pararAudio?.(); pararAudio = null; pose = 'reposo'; };
  }
</script>

<div class="lab">
  <section class="escenario">
    <div class="tablas"></div>
    <div class="pj"><Presentador variante={cfg.variante} traje={cfg.traje} foto={cfg.foto} ajuste={cfg.ajuste} {boca} {pose} {dice} size={300} /></div>
  </section>

  <section class="card-panel mandos">
    <h2>Presentador · pruebas de diseño</h2>
    <p class="hint">Lo que elijas aquí se guarda en este navegador y lo usa el bombo al abrirlo con <code>?presentador=1</code> al final de la dirección.</p>

    <fieldset>
      <legend>Cabeza</legend>
      <label class="opt"><input type="radio" bind:group={cfg.variante} value="cartulina" /> Dibujada en cartulina</label>
      <label class="opt"><input type="radio" bind:group={cfg.variante} value="foto" disabled={!cfg.foto} /> Foto recortada (mandíbula articulada)</label>
      <label for="foto">Foto de la cara (de frente, boca cerrada)</label>
      <input id="foto" type="file" accept="image/*" onchange={subirFoto} />
      {#if cfg.variante === 'foto' && cfg.foto}
        <div class="sliders">
          <label>Línea de la mandíbula <input type="range" min="0.45" max="0.9" step="0.01" bind:value={cfg.ajuste.mandibula} /></label>
          <label>Zoom <input type="range" min="0.6" max="2.5" step="0.01" bind:value={cfg.ajuste.zoom} /></label>
          <label>Horizontal <input type="range" min="-60" max="60" step="1" bind:value={cfg.ajuste.ox} /></label>
          <label>Vertical <input type="range" min="-60" max="60" step="1" bind:value={cfg.ajuste.oy} /></label>
        </div>
        <p class="hint">Coloca la línea justo entre los labios: lo que queda debajo es lo que baja al hablar.</p>
        <button class="secondary small" onclick={() => { cfg.foto = null; cfg.variante = 'cartulina'; }}>Quitar foto</button>
      {/if}
    </fieldset>

    <fieldset>
      <legend>Traje</legend>
      <label class="opt"><input type="radio" bind:group={cfg.traje} value="lentejuelas" /> Chaqueta de lentejuelas</label>
      <label class="opt"><input type="radio" bind:group={cfg.traje} value="esmoquin" /> Esmoquin</label>
    </fieldset>

    <fieldset>
      <legend>Voz (síntesis del navegador, mientras no haya voz grabada)</legend>
      <select bind:value={cfg.voz} aria-label="Voz">
        <option value={null}>Automática (primera local en español)</option>
        {#each voces as v (v.name)}<option value={v.name}>{v.name} · {v.lang}{v.localService ? ' · local' : ' · en red'}</option>{/each}
      </select>
      {#if !voces.length}<p class="hint">Este navegador no ofrece voces en español: la boca se moverá sin sonido.</p>{/if}
      <p class="hint">Mejor una voz «local»: las de red de Chrome no avisan de cada palabra y la boca se sincroniza peor.</p>
      <label class="opt"><input type="checkbox" bind:checked={cfg.mudo} /> Sin sonido (solo bocadillo y boca)</label>
    </fieldset>

    <fieldset>
      <legend>Probar</legend>
      <div class="row"><input bind:value={texto} aria-label="Texto" /><button onclick={() => hablar(texto)}>Decir</button></div>
      <div class="row wrap">
        <button class="secondary small" onclick={() => frase('inicio')}>Presentación</button>
        <button class="secondary small" onclick={bolaAlAzar}>Cantar una bola</button>
        <button class="secondary small" onclick={() => frase('antesClip')}>Antes de un vídeo</button>
        <button class="secondary small" onclick={() => frase('revelado', { quien: 'la tía Carmen' })}>Revelado</button>
        <button class="secondary small" onclick={() => frase('canto', { nombre: 'Marta' })}>Alguien canta</button>
        <button class="secondary small" onclick={() => frase('linea', { nombre: 'Marta' })}>Línea</button>
        <button class="secondary small" onclick={() => frase('bingo', { nombre: 'Luis' })}>Bingo</button>
        <button class="secondary small" onclick={() => frase('falsa')}>Falsa alarma</button>
        <button class="secondary small" onclick={() => frase('aUna', { k: 3 })}>Tres a una</button>
      </div>
      <div class="row wrap">
        {#each ['reposo', 'habla', 'senala', 'celebra', 'sorpresa'] as p (p)}
          <button class="small" class:secondary={pose !== p} onclick={() => (pose = p as Pose)}>{p}</button>
        {/each}
      </div>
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
  .lab { display: grid; grid-template-columns: minmax(320px, 1fr) minmax(320px, 480px); gap: 1.5rem; align-items: start; padding: 1rem; }
  .escenario {
    position: sticky; top: 1rem; height: min(80vh, 720px); border-radius: 18px; overflow: hidden; display: grid; place-items: end center;
    background: radial-gradient(ellipse at 50% 30%, #3b1a63, #12062a 70%);
  }
  .tablas {
    position: absolute; left: 0; right: 0; bottom: 0; height: 30px; border-top: 2px solid #f7c948;
    background: radial-gradient(circle at 50% 4px, #fff6b0 0 2.5px, rgba(255, 214, 90, .5) 3.5px, transparent 7px) 0 0 / 26px 30px repeat-x, linear-gradient(#9c1546, #5a0d2c);
  }
  .pj { position: relative; margin-bottom: 22px; z-index: 1; }
  fieldset { border: 1px solid var(--border); border-radius: 12px; margin: 1rem 0 0; padding: .6rem .9rem .9rem; display: grid; gap: .45rem; }
  legend { font-weight: 700; padding: 0 .3rem; }
  .opt { display: flex; gap: .5rem; align-items: center; margin: 0; font-weight: 500; }
  .opt input { width: auto; }
  .sliders { display: grid; gap: .3rem; }
  .sliders label { display: grid; grid-template-columns: 9.5rem 1fr; align-items: center; margin: 0; font-size: .9rem; }
  .wrap { flex-wrap: wrap; gap: .4rem; }
  code { background: var(--surface); padding: 0 .3em; border-radius: 4px; }
  @media (max-width: 800px) { .lab { grid-template-columns: 1fr; } .escenario { position: relative; height: 70vh; } }
</style>
