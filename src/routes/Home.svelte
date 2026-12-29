<script lang="ts">
  import { onMount } from 'svelte';
  import { href, navigate } from '../lib/router.svelte';
  import { TOTAL_BALLS } from '../lib/cards';
  import Ball from '../components/Ball.svelte';
  import Personaje from '../components/Personaje.svelte';
  import { totemDef } from '../lib/totems';
  import barFondo from '../assets/bar-fondo.jpg';

  let slug = $state('');
  let savedCards = $state<{ slug: string; number: number; totem: string | null }[]>([]);

  onMount(() => {
    const found: { slug: string; number: number; totem: string | null }[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k?.startsWith('bingo:mycard:')) continue;
        const evSlug = k.slice('bingo:mycard:'.length);
        const raw = JSON.parse(localStorage.getItem(k) ?? 'null');
        if (evSlug && raw && Number.isInteger(raw.number) && raw.number > 0) {
          found.push({ slug: evSlug, number: raw.number, totem: totemDef(raw.totem) ? raw.totem : null });
        }
      }
    } catch { /* sin almacenamiento */ }
    savedCards = found.slice(0, 3);
  });
</script>

<div class="home-bg" aria-hidden="true"><img src={barFondo} alt="" decoding="async" /></div>

<main class="container narrow home">
  <div class="hero">
    <div class="trio" aria-hidden="true">
      <span class="b b1"><Ball number={12} size={84} /></span>
      <span class="b b2"><Ball number={31} size={116} /></span>
      <span class="b b3"><Ball number={27} size={84} /></span>
    </div>
    <span class="eyebrow">Bingo Pub · {TOTAL_BALLS} bolas</span>
    <h1>Bingo de Nochevieja</h1>
    <p class="lead">Sube fotos, vídeos, canciones o frases del año. Cada recuerdo se esconde en una bola del bombo: suena en la pantalla grande y toda la sala intenta adivinar qué es.</p>
  </div>

  {#if savedCards.length}
    <section class="card-panel resume">
      <h3>Volver a tu cartón</h3>
      <div class="saved-list">
        {#each savedCards as c (c.slug)}
          <a class="saved-item" href={href(['carton', c.slug])}>
            {#if c.totem}<span class="st"><Personaje id={c.totem} size={42} /></span>{/if}
            <span class="grow">
              <strong>Cartón nº {String(c.number).padStart(3, '0')}</strong>
              <span class="hint">/{c.slug}</span>
            </span>
            <span class="go">Abrir →</span>
          </a>
        {/each}
      </div>
    </section>
  {/if}

  <section class="card-panel join">
    <h3>Entrar a una partida</h3>
    <form class="row" onsubmit={(e) => { e.preventDefault(); if (slug.trim()) navigate(href(['carton', slug.trim().toLowerCase()])); }}>
      <input class="grow" placeholder="Identificador del evento (ej.: nochevieja)" bind:value={slug} aria-label="Identificador del evento" />
      <button type="submit">Ir al cartón</button>
    </form>
    <p class="hint">Para subir recuerdos usa el enlace o código QR que te haya compartido el organizador.</p>
  </section>

  <div class="steps" aria-label="Cómo funciona">
    <div><span>1</span><strong>Sube recuerdos</strong><small>Fotos, vídeos, canciones o frases</small></div>
    <div><span>2</span><strong>Elige tu tótem</strong><small>Sale en directo en la pantalla</small></div>
    <div><span>3</span><strong>¡A cantar!</strong><small>Línea, bingo y premios finales</small></div>
  </div>

  <p class="admin-link"><a class="btn secondary small" href={href(['admin'])}>Panel de organizador →</a></p>
</main>

<style>
  .home-bg { position: fixed; inset: 0; pointer-events: none; z-index: 0; overflow: hidden; }
  .home-bg img {
    width: 100%; height: 100%; object-fit: cover; object-position: center 44%;
    filter: brightness(.3) contrast(1.06) saturate(1.05); transform: scale(1.03);
  }
  .home-bg::after {
    content: ''; position: absolute; inset: 0;
    background: radial-gradient(ellipse 70% 60% at 50% 35%, rgba(16, 28, 23, .3), rgba(7, 9, 13, .88) 78%);
  }
  .home { position: relative; z-index: 1; text-align: center; display: grid; gap: 1.15rem; padding-top: 2.2rem; }
  .hero { display: grid; justify-items: center; gap: .65rem; }
  .trio { display: flex; align-items: flex-end; justify-content: center; gap: .25rem; margin-bottom: .35rem; }
  .b { display: inline-flex; filter: drop-shadow(0 12px 24px rgba(0, 0, 0, .45)); }
  .b1 { transform: rotate(-10deg) translateY(8px); animation: float 4.2s ease-in-out infinite; }
  .b2 { z-index: 2; animation: float 3.6s ease-in-out -.8s infinite; }
  .b3 { transform: rotate(10deg) translateY(8px); animation: float 4.5s ease-in-out -1.6s infinite; }
  @keyframes float { 50% { transform: translateY(-6px); } }
  .eyebrow {
    font-size: .78rem; letter-spacing: .16em; text-transform: uppercase; font-weight: 600;
    color: var(--gold-2); padding: .28em .9em; border-radius: 999px;
    background: rgba(247, 201, 72, .11); border: 1px solid var(--border-gold);
  }
  .hero h1 { font-size: clamp(2.1rem, 7vw, 3.35rem); line-height: 1.05; margin: 0; }
  .lead { margin: 0; max-width: 46ch; color: var(--text-dim); font-size: 1rem; line-height: 1.5; }
  section { text-align: left; }
  .resume { border-color: var(--border-gold); }
  .saved-list { display: grid; gap: .55rem; }
  .saved-item {
    display: flex; align-items: center; gap: .8rem; padding: .55rem .85rem; border-radius: 14px;
    background: rgba(255, 248, 234, .06); border: 1px solid var(--border);
    text-decoration: none; color: var(--text); transition: border-color .18s, background .18s;
  }
  .saved-item:hover { border-color: var(--gold); background: rgba(247, 201, 72, .1); }
  .saved-item .grow { display: grid; }
  .st { flex: none; margin-top: -.4rem; }
  .go { font-weight: 600; color: var(--gold-2); }
  .join p.hint { margin: .7rem 0 0; }
  .steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: .65rem; text-align: center; }
  .steps div {
    display: grid; justify-items: center; gap: .2rem; padding: .85rem .6rem; border-radius: 16px;
    background: rgba(255, 248, 234, .04); border: 1px solid rgba(255, 248, 234, .09);
  }
  .steps span {
    width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center;
    background: rgba(247, 201, 72, .18); color: var(--gold-2); font-family: var(--font-display); font-size: .82rem;
  }
  .steps strong { font-size: .92rem; }
  .steps small { color: var(--text-dim); font-size: .78rem; line-height: 1.25; }
  .admin-link { margin: .5rem 0 0; }
  @media (max-width: 520px) { .steps { grid-template-columns: 1fr; } }
  @media (prefers-reduced-motion: reduce) { .b1, .b2, .b3 { animation: none; } }
</style>
