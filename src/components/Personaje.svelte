<script lang="ts" module>
  /** Lo que dice cada personaje al reaccionar. */
  export const FRASE: Record<string, string> = {
    anis: '¡Un palomita!',
    gato: '¡Miau!',
    cerveza: '¡Salud!',
    maria: '¡De chill!',
    trombon: '¡Paaam!',
    banderin: '¡Fuera de juego!',
    bigote: '¡Qué elegancia!',
    vaper: '¡Calada!',
    turbante: '¡A la aventura!',
  };
  /** `quiet`: saltito sin bocadillo (p. ej., al salir un número de su cartón). */
  export interface Reaccion { seq: number; n: number; say?: string | null; quiet?: boolean }
</script>

<script lang="ts">
  // Personaje de guiñol: los 9 tótems propios del grupo con cara, piernas, estado de ánimo
  // instantáneo (`mood`) y evolución acumulativa por aciertos (`level` 0–4).
  import { totemDef, type TotemLevel, type TotemMood } from '../lib/totems';

  let {
    id, mood = 'reposo', crown = null, level = 0, size = 100, react = null, title = null, mini = false,
  }: {
    id: string;
    mood?: TotemMood;
    crown?: 'linea' | 'bingo' | null;
    /** Nivel evolutivo acumulativo (0–4) según los aciertos del cartón. */
    level?: TotemLevel;
    /** Ancho en px (el alto es 1,38 veces). */
    size?: number;
    /** Cada cambio de `seq` dispara la reacción; `n` toques seguidos la agrandan. */
    react?: Reaccion | null;
    title?: string | null;
    /** Solo el dibujo, quieto, sin piernas ni efectos y del tamaño de su contenedor (marca del cartón). */
    mini?: boolean;
  } = $props();

  const def = $derived(totemDef(id));
  const ink = '#241040';

  type Face = { x: number; y: number; dx: number; my: number | null };
  interface Geo {
    bottom: number;
    legs: [number, number];
    top: number;
    bowY: number;
    glassesY: number;
    face: Face | null;
    caja: string;
  }
  // `caja`: recorte del dibujo sin piernas (x y ancho alto), para la versión mini (sello del cartón)
  const GEO: Record<string, Geo> = {
    anis:     { bottom: 84, legs: [42, 58], top: 14, bowY: 38, glassesY: 50, face: { x: 50, y: 51, dx: 6.5, my: 9 }, caja: '29 10 42 78' },
    gato:     { bottom: 86, legs: [42, 58], top: 17, bowY: 59, glassesY: 40, face: null, caja: '18 14 68 76' },
    cerveza:  { bottom: 82, legs: [42, 58], top: 16, bowY: 79, glassesY: 50, face: { x: 50, y: 52, dx: 7.5, my: 10 }, caja: '26 12 48 74' },
    maria:    { bottom: 78, legs: [43, 57], top: 12, bowY: 75, glassesY: 50, face: { x: 50, y: 52, dx: 7, my: 9 }, caja: '14 8 72 74' },
    trombon:  { bottom: 76, legs: [40, 60], top: 20, bowY: 71, glassesY: 45, face: { x: 46, y: 46, dx: 6.5, my: 9 }, caja: '12 16 78 64' },
    banderin: { bottom: 78, legs: [42, 58], top: 16, bowY: 74, glassesY: 44, face: { x: 50, y: 45, dx: 7, my: 9 }, caja: '14 14 72 68' },
    bigote:   { bottom: 76, legs: [40, 60], top: 24, bowY: 75, glassesY: 35, face: { x: 50, y: 36, dx: 8.5, my: null }, caja: '14 22 72 58' },
    vaper:    { bottom: 84, legs: [42, 58], top: 15, bowY: 80, glassesY: 48, face: { x: 50, y: 50, dx: 6.5, my: 9 }, caja: '28 12 44 76' },
    turbante: { bottom: 84, legs: [43, 57], top: 14, bowY: 66, glassesY: 47, face: null, caja: '24 10 52 78' },
  };
  const geo = $derived(GEO[id] ?? GEO.gato);
  const evo = $derived(mini ? 0 : level);
  const big = $derived(!react?.quiet && ((react?.n ?? 0) >= 3 || evo >= 4));
  const bubble = $derived(react && react.seq > 0 && !react.quiet
    ? (react.say ?? (mood === 'cerca' ? '¡Me falta una!' : FRASE[id] ?? '¡Eh!')) + (react.n >= 5 ? ` ×${react.n}` : '')
    : null);

  // Partículas propias de cada tótem (deterministas por índice).
  const PART: Record<string, string> = {
    anis: 'gota',
    gato: 'chispa',
    cerveza: 'espuma',
    maria: 'hoja',
    trombon: 'nota',
    banderin: 'tarjeta',
    bigote: 'chispa',
    vaper: 'vapor',
    turbante: 'moneda',
  };
  const parts = $derived.by(() => {
    if (!react || react.seq <= 0 || react.quiet) return [];
    const kind = PART[id] ?? 'chispa';
    const base = kind === 'vapor' ? (big ? 5 : 3) : big ? 14 : 8;
    const count = evo >= 3 ? base + 3 : base;
    return Array.from({ length: count }, (_, i) => {
      const a = kind === 'vapor' ? -120 + (60 * (i + 0.5)) / count : -160 + (140 * (i + 0.5)) / count + ((i * 37) % 11) - 5;
      const dist = (kind === 'vapor' ? 0.65 + i * 0.14 : 0.55 + ((i * 53) % 7) / 14) * (big ? 1.32 : 1);
      return { kind, a, dist, d: (i % 4) * 0.05 + (kind === 'vapor' ? i * 0.16 : 0) };
    });
  });
</script>

<span class="pj m-{mini ? 'mini' : mood} lv-{evo}" style="--w:{size}px" role="img" aria-label={title ?? def?.name ?? 'Personaje'}>
  {#if !mini && evo >= 4}<span class="evo-aura" aria-hidden="true"></span>{/if}
  {#if !mini && mood === 'cerca'}<span class="cerca-glow" aria-hidden="true"></span>{/if}
  {#key react?.seq ?? 0}
    <span class="act r-{id}" class:reacting={!!react && react.seq > 0 && !react.quiet} class:quiet={!!react?.quiet && react.seq > 0} class:big>
      <svg viewBox={mini ? geo.caja : '0 -30 100 138'} preserveAspectRatio={mini ? 'xMidYMax meet' : undefined} aria-hidden="true">
        {#if !mini}<ellipse class="shadow" cx="50" cy="104" rx="24" ry="3.5" />{/if}

        {#if !mini && evo >= 3}
          <!-- Nivel 3+: capa VIP de gala detrás del personaje -->
          <g class="evo-cape">
            <path d="M32 {geo.bowY} Q18 76 14 96 Q50 104 86 96 Q82 76 68 {geo.bowY} Z" fill="#b8164c" stroke={ink} stroke-width="2" stroke-linejoin="round" />
            <path d="M32 {geo.bowY} Q50 {geo.bowY + 6} 68 {geo.bowY}" fill="none" stroke="#f7c948" stroke-width="3.2" stroke-linecap="round" />
            <path d="M18 93 Q50 100 82 93" fill="none" stroke="#f7c948" stroke-width="2.4" stroke-linecap="round" />
          </g>
        {/if}

        {#if mood === 'racha'}
          <g class="flames">
            <path d="M18 100 Q20 70 30 74 Q28 60 40 56 Q38 72 50 66 Q48 54 60 50 Q60 66 70 62 Q68 74 82 72 Q84 86 82 100Z" fill="#ff7a1a" />
            <path d="M26 100 Q30 80 38 82 Q38 72 48 70 Q48 80 56 76 Q58 70 66 72 Q66 82 76 84 L76 100Z" fill="#ffd23f" />
          </g>
        {/if}

        {#if !mini}
          <g class="legs">
            {#each geo.legs as x, i (i)}
              <path d="M{x} {geo.bottom - 3} V100" stroke={ink} stroke-width="4.5" stroke-linecap="round" />
              <ellipse cx={x + (i ? 3 : -3)} cy="101.5" rx="6.5" ry="3.6" fill={ink} />
            {/each}
          </g>
        {/if}

        <g class="art">
          {#if id === 'anis'}
            <!-- Botella de Anís Tenis: cristal transparente, bulbo en el cuello, tapón azul y etiqueta roja/azul -->
            <path d="M44 21 H56 V28 Q61 32 57 38 Q68 41 68 49 V81 Q68 85 62 85 H38 Q32 85 32 81 V49 Q32 41 43 38 Q39 32 44 28 Z"
              fill="#e9f6ff" stroke={ink} stroke-width="2.5" stroke-linejoin="round" />
            <path d="M35 50 V80 M65 50 V80" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" opacity=".8" />
            <path d="M43 34 H57" stroke="#9ecae8" stroke-width="2" />
            <!-- Cuello blanco con banda roja -->
            <rect x="44" y="20" width="12" height="7" fill="#fff" stroke={ink} stroke-width="1.6" />
            <path d="M44.5 23.5 H55.5" stroke="#d92929" stroke-width="2.4" />
            <!-- Tapón azul característico (salta al reaccionar) -->
            <g class="cap">
              <rect x="43.5" y="12.5" width="13" height="8" rx="2.5" fill="#1273e6" stroke={ink} stroke-width="2" />
              <path d="M46 15 H54" stroke="#7fc0ff" stroke-width="1.6" stroke-linecap="round" />
            </g>
            <!-- Etiqueta clásica Anís Tenis -->
            <rect x="37" y="45" width="26" height="34" rx="4" fill="#fffdf6" stroke="#c8d6e5" stroke-width="1.4" />
            <path d="M39 50 Q50 46 61 50 L60 56 Q50 53 40 56 Z" fill="#d92929" />
            <circle cx="50" cy="63" r="6" fill="#2185e6" stroke="#c99524" stroke-width="1.4" />
            <path d="M45 60 Q50 56 55 60" fill="none" stroke="#9e621c" stroke-width="2.2" stroke-linecap="round" />
            <rect x="40" y="72" width="20" height="4.5" rx="1" fill="#d92929" />
            {#if evo >= 2}
              <!-- Detalle propio Nv. 2+: destellos helados de copa fría -->
              <path d="M26 52 l2.5 5 5 2.5 -5 2.5 -2.5 5 -2.5 -5 -5 -2.5 5 -2.5Z" fill="#9ce8ff" />
              <path d="M74 44 l2 4 4 2 -4 2 -2 4 -2 -4 -4 -2 4 -2Z" fill="#ffffff" />
            {/if}

          {:else if id === 'gato'}
            <!-- Gato atigrado naranja sentado, con cola rayada y patita que saluda -->
            <path class="tail" d="M32 82 Q16 83 18 72 Q20 65 28 70" fill="none" stroke="#ef8b2e" stroke-width="7" stroke-linecap="round" />
            <path class="tail" d="M32 82 Q16 83 18 72 Q20 65 28 70" fill="none" stroke={ink} stroke-width="2.2" stroke-linecap="round" />
            <ellipse cx="50" cy="72" rx="20" ry="16" fill="#ef8b2e" stroke={ink} stroke-width="2.5" />
            <ellipse cx="50" cy="76" rx="11" ry="10" fill="#fff0d6" />
            <!-- Rayas atigradas en el cuerpo -->
            <path d="M33 67 q5 -2 8 1 M67 67 q-5 -2 -8 1 M32 74 q5 -2 7 1 M68 74 q-5 -2 -7 1" stroke="#b8500b" stroke-width="2.4" stroke-linecap="round" fill="none" />
            <!-- Cabeza y orejas -->
            <path d="M30 35 L33 17 L44 27 Q50 25 56 27 L67 17 L70 35 Q74 55 50 56 Q26 55 30 35Z" fill="#f29538" stroke={ink} stroke-width="2.5" stroke-linejoin="round" />
            <path d="M35 22 L37 29 L41 26Z M65 22 L63 29 L59 26Z" fill="#ff9fb8" />
            <!-- Rayas M en la frente y mejillas -->
            <path d="M46 27 v6 M50 26 v7 M54 27 v6 M30 43 l6 1 M70 43 l-6 1" stroke="#b8500b" stroke-width="2.2" stroke-linecap="round" />
            <!-- Ojos según estado -->
            {#if mood === 'telaranas'}
              <path d="M39 41 h7 M54 41 h7" stroke={ink} stroke-width="2.5" stroke-linecap="round" />
            {:else if mood === 'cerca'}
              <circle cx="42.5" cy="40" r="4" fill="#d9f07a" stroke={ink} stroke-width="1.6" />
              <circle cx="57.5" cy="40" r="4" fill="#d9f07a" stroke={ink} stroke-width="1.6" />
              <circle cx="42.5" cy="40" r="2.2" fill={ink} /><circle cx="57.5" cy="40" r="2.2" fill={ink} />
              <circle cx="43.5" cy="38.8" r="1.1" fill="#fff" /><circle cx="58.5" cy="38.8" r="1.1" fill="#fff" />
            {:else if mood === 'racha'}
              <path d="M39 41 q3.5 -5 7 0 M54 41 q3.5 -5 7 0" fill="none" stroke={ink} stroke-width="2.6" stroke-linecap="round" />
            {:else}
              <circle cx="42.5" cy="40" r="3.6" fill="#c7e66a" stroke={ink} stroke-width="1.6" />
              <circle cx="57.5" cy="40" r="3.6" fill="#c7e66a" stroke={ink} stroke-width="1.6" />
              <ellipse cx="42.5" cy="40" rx="1.5" ry="2.5" fill={ink} /><ellipse cx="57.5" cy="40" rx="1.5" ry="2.5" fill={ink} />
              <circle cx="43.5" cy="39" r=".9" fill="#fff" /><circle cx="58.5" cy="39" r=".9" fill="#fff" />
            {/if}
            {#if mood === 'humo'}<path d="M38 34 l8 3 M62 34 l-8 3" stroke={ink} stroke-width="2.4" stroke-linecap="round" />{/if}
            <!-- Hocico y bigotes -->
            <ellipse cx="50" cy="48" rx="6.5" ry="4" fill="#fff0d6" />
            <path d="M47.5 46 h5 l-2.5 2.8Z" fill="#ff6f9a" />
            <path d="M24 45 l10 2 M24 49 l10 0 M76 45 l-10 2 M76 49 l-10 0" stroke="#fff8ea" stroke-width="1.5" stroke-linecap="round" opacity=".9" />
            <!-- Patita que saluda -->
            <g class="paw"><ellipse cx="75" cy="46" rx="6" ry="9" fill="#f29538" stroke={ink} stroke-width="2.4" /><ellipse cx="75" cy="51" rx="3.5" ry="3" fill="#fff0d6" /></g>
            {#if evo >= 2}
              <!-- Detalle propio Nv. 2+: collar dorado con cascabel -->
              <path d="M34 55 Q50 62 66 55" fill="none" stroke="#e0313b" stroke-width="4.5" stroke-linecap="round" />
              <circle cx="50" cy="61" r="4.5" fill="#f7c948" stroke={ink} stroke-width="1.8" />
            {/if}

          {:else if id === 'cerveza'}
            <!-- Caña de cerveza dorada con espuma espesa y burbujas -->
            <path d="M31 28 H69 L63 81 Q50 85 37 81 Z" fill="#fff8e0" stroke={ink} stroke-width="2.5" stroke-linejoin="round" />
            <path d="M33 38 H67 L62 78 Q50 81 38 78 Z" fill="#f3a712" />
            <path d="M37 40 H46 L44 76 H39 Z" fill="#ffd84d" opacity=".65" />
            <!-- Burbujas -->
            {#each [[42, 68, 1.8], [56, 62, 2.2], [49, 73, 1.5], [60, 52, 1.8]] as [bx, by, br], i (i)}
              <circle class="bubble" cx={bx} cy={by} r={br} fill="#fff8d6" opacity=".85" />
            {/each}
            <!-- Espuma cremosa -->
            <path d="M29 36 Q28 24 38 24 Q43 16 53 20 Q62 16 66 24 Q73 25 71 36 Q64 41 56 38 Q48 42 40 38 Q33 41 29 36 Z"
              fill="#fffdf7" stroke={ink} stroke-width="2.4" stroke-linejoin="round" />
            {#if evo >= 2}
              <!-- Detalle propio Nv. 2+: espuma extra rebosando por el borde -->
              <path d="M62 36 Q68 38 66 49 Q62 49 62 41" fill="#fffdf7" stroke={ink} stroke-width="1.8" />
              <circle cx="44" cy="17" r="3" fill="#fffdf7" stroke={ink} stroke-width="1.4" />
            {/if}

          {:else if id === 'maria'}
            <!-- Hoja verde de 7 puntas estilizada -->
            <path d="M50 72 V82" stroke="#2d8a27" stroke-width="3.6" stroke-linecap="round" />
            <g fill="#3eb535" stroke={ink} stroke-width="2.2" stroke-linejoin="round">
              <!-- Punta central -->
              <path d="M50 12 Q58 34 54 66 H46 Q42 34 50 12 Z" />
              <!-- Puntas medias -->
              <path d="M25 22 Q40 36 48 64 L42 66 Q30 44 25 22 Z" />
              <path d="M75 22 Q60 36 52 64 L58 66 Q70 44 75 22 Z" />
              <!-- Puntas laterales -->
              <path d="M14 48 Q32 50 47 66 L44 70 Q28 62 14 48 Z" />
              <path d="M86 48 Q68 50 53 66 L56 70 Q72 62 86 48 Z" />
              <!-- Puntas bajas -->
              <path d="M26 74 Q37 68 48 69 L47 73 Q36 76 26 74 Z" />
              <path d="M74 74 Q63 68 52 69 L53 73 Q64 76 74 74 Z" />
            </g>
            <!-- Nervios luminosos -->
            <path d="M50 22 V66 M30 29 L48 63 M70 29 L52 63 M22 52 L46 66 M78 52 L54 66" stroke="#8ff078" stroke-width="1.4" stroke-linecap="round" opacity=".75" />
            {#if evo >= 2}
              <!-- Detalle propio Nv. 2+: destellos esmeralda-dorados -->
              <circle cx="24" cy="36" r="2.6" fill="#c8ff9e" /><circle cx="77" cy="34" r="2.8" fill="#ffe580" />
            {/if}

          {:else if id === 'trombon'}
            <!-- Trombón dorado con vara deslizable animada -->
            <g class="slide">
              <path d="M22 64 L78 46 Q87 43 85 52 Q84 56 76 59 L26 73" fill="none" stroke="#f7c948" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" />
              <path d="M22 64 L78 46 Q87 43 85 52 Q84 56 76 59 L26 73" fill="none" stroke={ink} stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
              <path d="M36 60 L39 69 M46 57 L49 66" stroke="#c98f12" stroke-width="2.5" />
            </g>
            <!-- Campana brillante -->
            <path d="M22 62 L52 44 L44 26 L18 54 Q15 58 22 62 Z" fill="#f7c948" stroke={ink} stroke-width="2.4" stroke-linejoin="round" />
            <ellipse cx="52" cy="34" rx="16" ry="20" transform="rotate(-18 52 34)" fill="#ffe07a" stroke={ink} stroke-width="2.5" />
            <ellipse cx="53" cy="34" rx="10" ry="13" transform="rotate(-18 53 34)" fill="#b86b14" stroke={ink} stroke-width="1.8" />
            <!-- Boquilla plateada -->
            <rect x="14" y="61" width="8" height="5" rx="2" transform="rotate(-16 18 63)" fill="#dce6f2" stroke={ink} stroke-width="1.8" />
            {#if evo >= 2}
              <!-- Detalle propio Nv. 2+: destellos metálicos de oro en la campana -->
              <path d="M72 22 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2Z" fill="#fff6b0" />
            {/if}

          {:else if id === 'banderin'}
            <!-- Par de banderines de linier de cuadros naranjas y amarillos -->
            <!-- Banderín trasero -->
            <g class="flag-b" transform="rotate(-12 34 68)">
              <path d="M24 72 L40 28" stroke="#fff" stroke-width="4" stroke-linecap="round" />
              <path d="M22 76 L28 60" stroke="#1c1526" stroke-width="6.5" stroke-linecap="round" />
              <path d="M23 73 L27 63" stroke="#ffe63b" stroke-width="2" stroke-dasharray="2 3" />
              <g transform="translate(38 22) rotate(22)">
                <rect x="0" y="0" width="32" height="22" rx="2" fill="#ffe63b" stroke={ink} stroke-width="2.2" />
                <rect x="0" y="0" width="16" height="11" fill="#ff6b1a" />
                <rect x="16" y="11" width="16" height="11" fill="#ff6b1a" />
              </g>
            </g>
            <!-- Banderín delantero -->
            <g class="flag-a" transform="rotate(8 56 68)">
              <path d="M36 78 L52 34" stroke="#fff" stroke-width="4" stroke-linecap="round" />
              <path d="M34 82 L40 66" stroke="#1c1526" stroke-width="6.5" stroke-linecap="round" />
              <path d="M35 79 L39 69" stroke="#ffe63b" stroke-width="2" stroke-dasharray="2 3" />
              <g transform="translate(50 28) rotate(22)">
                <rect x="0" y="0" width="34" height="23" rx="2" fill="#ffe63b" stroke={ink} stroke-width="2.2" />
                <rect x="0" y="0" width="17" height="11.5" fill="#ff6b1a" />
                <rect x="17" y="11.5" width="17" height="11.5" fill="#ff6b1a" />
              </g>
            </g>
            {#if evo >= 2}
              <!-- Detalle propio Nv. 2+: remates dorados en las astas -->
              <circle cx="38" cy="24" r="3.5" fill="#f7c948" stroke={ink} stroke-width="1.5" />
              <circle cx="52" cy="30" r="3.5" fill="#f7c948" stroke={ink} stroke-width="1.5" />
            {/if}

          {:else if id === 'bigote'}
            <!-- Bigote elegante + mosca + perilla curvada -->
            <path d="M50 48 Q40 38 22 47 Q17 50 18 57 Q24 53 33 54 Q43 55 50 51 Q57 55 67 54 Q76 53 82 57 Q83 50 78 47 Q60 38 50 48 Z"
              fill="#2b1e18" stroke={ink} stroke-width="2.3" stroke-linejoin="round" />
            <path d="M26 49 Q37 44 47 49 M74 49 Q63 44 53 49" stroke="#5c4234" stroke-width="2.2" stroke-linecap="round" fill="none" />
            <!-- Mosca bajo el labio -->
            <path d="M45 58 Q50 56 55 58 Q53 64 50 65 Q47 64 45 58 Z" fill="#2b1e18" stroke={ink} stroke-width="1.6" />
            <!-- Perilla -->
            <path d="M22 61 Q34 74 50 74 Q66 74 78 61 Q70 79 50 80 Q30 79 22 61 Z"
              fill="#2b1e18" stroke={ink} stroke-width="2.3" stroke-linejoin="round" />
            <path d="M35 73 Q50 77 65 73" stroke="#5c4234" stroke-width="2" stroke-linecap="round" fill="none" />
            {#if evo >= 2}
              <!-- Detalle propio Nv. 2+: puntas doradas de caballero -->
              <circle cx="18" cy="55" r="2.8" fill="#f7c948" stroke={ink} stroke-width="1.3" />
              <circle cx="82" cy="55" r="2.8" fill="#f7c948" stroke={ink} stroke-width="1.3" />
            {/if}

          {:else if id === 'vaper'}
            <!-- Vaper desechable verde neón estilo VapSolo -->
            <!-- Boquilla -->
            <path d="M43 15 H57 L60 28 H40 Z" fill="#32e875" stroke={ink} stroke-width="2.4" stroke-linejoin="round" />
            <rect x="46" y="16" width="8" height="3" rx="1.2" fill="#156b38" />
            <!-- Cuerpo translúcido verde -->
            <rect x="31" y="27" width="38" height="58" rx="6" fill="#25d366" stroke={ink} stroke-width="2.5" />
            <!-- Panel gráfico interior -->
            <rect x="35" y="32" width="30" height="46" rx="3" fill="#1d3545" stroke="#7cffab" stroke-width="1.4" />
            <path d="M35 58 Q46 50 65 62 V78 H35 Z" fill="#f7c948" />
            <path d="M35 67 Q50 60 65 70 V78 H35 Z" fill="#ff7a1a" />
            <path d="M39 38 H61" stroke="#5ef28e" stroke-width="3.2" stroke-linecap="round" />
            <!-- LED inferior -->
            <rect class="vled" x="42" y="80" width="16" height="3.5" rx="1.8" fill={evo >= 2 ? '#3be8ff' : '#b8ffcf'} />
            {#if evo >= 2}
              <!-- Detalle propio Nv. 2+: halo LED neón -->
              <ellipse cx="50" cy="84" rx="14" ry="3.5" fill="#3be8ff" opacity=".45" />
            {/if}

          {:else if id === 'turbante'}
            <!-- Personaje chibi con turbante rojo, bigote y tirantes -->
            <!-- Cuerpo con chaleco rojo y tirantes -->
            <rect x="34" y="62" width="32" height="23" rx="6" fill="#d92323" stroke={ink} stroke-width="2.4" />
            <rect x="44" y="63" width="12" height="14" fill="#fff8ea" />
            <path d="M42 63 V78 M58 63 V78" stroke="#1f1422" stroke-width="3.2" />
            <rect x="34" y="76" width="32" height="5" fill="#1f1422" />
            <rect x="46" y="75.5" width="8" height="6" rx="1.2" fill="#e6ecf2" stroke={ink} stroke-width="1.4" />
            <!-- Cabeza morena -->
            <circle cx="50" cy="46" r="18" fill="#7c4d32" stroke={ink} stroke-width="2.4" />
            <!-- Gran turbante rojo en capas -->
            <path d="M27 42 Q24 16 50 14 Q76 16 73 42 Q64 33 50 35 Q36 33 27 42 Z" fill="#d92323" stroke={ink} stroke-width="2.5" stroke-linejoin="round" />
            <path d="M32 34 Q46 21 67 27 M34 25 Q52 16 69 34" fill="none" stroke="#8c1111" stroke-width="2.5" stroke-linecap="round" />
            <path d="M36 22 Q48 16 58 21" fill="none" stroke="#ff6b6b" stroke-width="2.4" stroke-linecap="round" opacity=".75" />
            {#if evo >= 2}
              <!-- Detalle propio Nv. 2+: broche dorado con gema en el turbante -->
              <circle cx="50" cy="26" r="4.5" fill="#f7c948" stroke={ink} stroke-width="1.6" />
              <circle cx="50" cy="26" r="2" fill="#3be8ff" />
            {/if}
            <!-- Cejas gruesas, ojos según ánimo, nariz redonda y bigote -->
            <path d="M37 41 h9 M54 41 h9" stroke="#1d110c" stroke-width="3.2" stroke-linecap="round" />
            {#if mood === 'telaranas'}
              <path d="M39 47 h6 M55 47 h6" stroke="#1d110c" stroke-width="2.2" stroke-linecap="round" />
            {:else if mood === 'cerca'}
              <circle cx="42" cy="47" r="3" fill="#fff6b0" /><circle cx="58" cy="47" r="3" fill="#fff6b0" />
              <circle cx="42" cy="47" r="1.4" fill="#1d110c" /><circle cx="58" cy="47" r="1.4" fill="#1d110c" />
            {:else}
              <ellipse cx="42" cy="47" rx="2.3" ry="3.2" fill="#1d110c" /><ellipse cx="58" cy="47" rx="2.3" ry="3.2" fill="#1d110c" />
            {/if}
            <ellipse cx="51" cy="51.5" rx="5" ry="3.4" fill="#c48252" stroke={ink} stroke-width="1.5" />
            <path d="M39 56 Q45 53 50 56 Q55 53 61 56 Q57 61 50 59 Q43 61 39 56 Z" fill="#1d110c" />
          {/if}

          {#if geo.face}
            {@const f = geo.face}
            <g class="face" transform="translate({f.x} {f.y})">
              {#if mood === 'racha'}
                <path d="M{-f.dx - 4} 1 q4 -6 8 0 M{f.dx - 4} 1 q4 -6 8 0" fill="none" stroke={ink} stroke-width="2.6" stroke-linecap="round" />
              {:else if mood === 'telaranas'}
                <path d="M{-f.dx - 3.5} 0 q3.5 3 7 0 M{f.dx - 3.5} 0 q3.5 3 7 0" fill="none" stroke={ink} stroke-width="2.2" stroke-linecap="round" />
              {:else}
                <g class="eyes">
                  {#each [-f.dx, f.dx] as ex, i (i)}
                    <ellipse cx={ex} cy="0" rx="4.2" ry="5" fill="#fff" stroke={ink} stroke-width="1.6" />
                    {#if mood === 'cerca'}
                      <path d="M{ex} -3.4 l1.1 2.3 2.3 1.1 -2.3 1.1 -1.1 2.3 -1.1 -2.3 -2.3 -1.1 2.3 -1.1Z" fill="#e0a400" />
                    {:else}
                      <circle cx={ex + (mood === 'congelado' ? 0 : 0.6)} cy={mood === 'humo' ? 1.2 : 0.6} r={mood === 'congelado' ? 1.5 : 2.2} fill={ink} />
                    {/if}
                  {/each}
                </g>
              {/if}
              {#if mood === 'humo'}
                <path d="M{-f.dx - 5} -8 l9 3.5 M{f.dx + 5} -8 l-9 3.5" stroke={ink} stroke-width="2.4" stroke-linecap="round" />
              {/if}
              {#if f.my != null}
                {#if mood === 'racha'}
                  <path d="M-6 {f.my - 2} Q0 {f.my + 7} 6 {f.my - 2}Z" fill="#7a1030" stroke={ink} stroke-width="1.6" stroke-linejoin="round" />
                {:else if mood === 'cerca'}
                  <ellipse cx="0" cy={f.my} rx="3" ry="3.8" fill="#7a1030" stroke={ink} stroke-width="1.6" />
                {:else if mood === 'congelado'}
                  <path d="M-6 {f.my} l2 -2 2 2 2 -2 2 2 2 -2 2 2" fill="none" stroke={ink} stroke-width="1.6" stroke-linejoin="round" />
                {:else if mood === 'humo'}
                  <path d="M-5 {f.my + 1.5} Q0 {f.my - 2} 5 {f.my + 1.5}" fill="none" stroke={ink} stroke-width="2.2" stroke-linecap="round" />
                {:else if mood === 'telaranas'}
                  <ellipse cx="0" cy={f.my} rx="2" ry="1.5" fill={ink} />
                {:else}
                  <path d="M-4 {f.my - 1} Q0 {f.my + 3} 4 {f.my - 1}" fill="none" stroke={ink} stroke-width="2.2" stroke-linecap="round" />
                {/if}
              {/if}
            </g>
          {/if}

          {#if evo >= 1}
            <!-- Nivel 1+: pajarita de gala -->
            <g class="evo-bow" transform="translate(50 {geo.bowY})">
              <path d="M0 0 L-10 -5 Q-12 0 -10 5 Z M0 0 L10 -5 Q12 0 10 5 Z" fill="#ff4fa3" stroke={ink} stroke-width="1.6" stroke-linejoin="round" />
              <circle cx="0" cy="0" r="3" fill="#f7c948" stroke={ink} stroke-width="1.4" />
            </g>
          {/if}

          {#if evo >= 2}
            <!-- Nivel 2+: gafas de fiesta doradas -->
            <g class="evo-glasses" transform="translate(50 {geo.glassesY})">
              <rect x="-18" y="-5" width="15" height="10" rx="3.5" fill="rgba(26, 10, 48, .82)" stroke="#f7c948" stroke-width="2.4" />
              <rect x="3" y="-5" width="15" height="10" rx="3.5" fill="rgba(26, 10, 48, .82)" stroke="#f7c948" stroke-width="2.4" />
              <path d="M-3 -1 H3" stroke="#f7c948" stroke-width="2.4" />
              <path d="M-15 -2 l4 -2 M6 -2 l4 -2" stroke="#fff6b0" stroke-width="1.6" stroke-linecap="round" opacity=".85" />
            </g>
          {/if}
        </g>

        {#if mood === 'congelado'}
          <g class="ice">
            <rect x="15" y={geo.top - 8} width="70" height={106 - geo.top} rx="8" fill="#bfeaff" fill-opacity=".42" stroke="#e9f8ff" stroke-width="2" />
            <path d="M22 {geo.top + 2} l8 -6 M24 {geo.top + 12} l14 -11 M74 96 l6 -5" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".85" />
          </g>
        {:else if mood === 'telaranas'}
          <g class="web" stroke="#fff" stroke-width="1.6" fill="none">
            <path d="M8 {geo.top - 14} L30 {geo.top + 6} M8 {geo.top + 8} L30 {geo.top + 6} M26 {geo.top - 18} L30 {geo.top + 6}" />
            <path d="M12 {geo.top + 4} Q18 {geo.top - 2} 16 {geo.top - 9} Q22 {geo.top - 12} 27 {geo.top - 14}" />
            <path d="M74 {geo.top - 22} V{geo.top - 4}" />
            <circle cx="74" cy={geo.top - 2} r="3" fill={ink} stroke="none" />
          </g>
          <g class="zz" fill="#fff" font-family="Bungee, sans-serif">
            <text x="70" y={geo.top - 6} font-size="10">z</text><text x="80" y={geo.top - 16} font-size="13">z</text>
          </g>
        {/if}
        {#if mood === 'humo'}
          <g class="smoke" fill="#e4dfec">
            <circle cx="40" cy={geo.top - 6} r="7" /><circle cx="54" cy={geo.top - 12} r="9" /><circle cx="64" cy={geo.top - 4} r="6" />
          </g>
        {/if}
        {#if mood === 'cerca' || evo >= 3}
          <g class="sparks" fill="#fff6b0">
            <path d="M8 30 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3Z" /><path d="M88 74 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5Z" />
            <path d="M90 14 l2 4.5 4.5 2 -4.5 2 -2 4.5 -2 -4.5 -4.5 -2 4.5 -2Z" />
          </g>
        {/if}
        {#if crown}
          <path class="crown" transform="translate(0 {geo.top - 21})" d="M30 6 L34 -10 L42 0 L50 -13 L58 0 L66 -10 L70 6Z"
            fill={crown === 'bingo' ? '#ff4fa3' : '#f7c948'} stroke={ink} stroke-width="2.5" stroke-linejoin="round" />
        {:else if evo >= 4}
          <!-- Nivel 4 (Leyenda): gorro de cotillón de gala -->
          <g class="evo-hat" transform="translate(50 {geo.top - 4}) rotate(12)">
            <path d="M-13 4 L0 -26 L13 4 Z" fill="#ff4fa3" stroke={ink} stroke-width="2.2" stroke-linejoin="round" />
            <path d="M-10 -4 H10 M-6 -12 H6" stroke="#f7c948" stroke-width="3" stroke-linecap="round" />
            <circle cx="0" cy="-27" r="4.5" fill="#3be8ff" stroke={ink} stroke-width="1.6" />
          </g>
        {/if}
      </svg>
    </span>
    <!-- Fuera del cuerpo: no giran con él -->
    {#each parts as p, i (i)}
      <span class="part {p.kind}" style="--a:{p.a}deg; --dist:{p.dist}; --d:{p.d}s">{p.kind === 'nota' ? (i % 2 ? '♫' : '♪') : ''}</span>
    {/each}
    {#if bubble}<span class="bubble" class:long={bubble.length > 8}>{bubble}</span>{/if}
  {/key}
</span>

<style>
  .pj {
    --h: calc(var(--w) * 1.38);
    position: relative; display: inline-block; width: var(--w); height: var(--h); flex: none; line-height: 0;
  }
  .pj.m-mini { display: block; width: 100%; height: 100%; }
  .act { position: absolute; inset: 0; transform-origin: 50% 96%; }
  svg { width: 100%; height: 100%; overflow: visible; }
  .m-mini svg { overflow: hidden; }
  .shadow { fill: rgba(0, 0, 0, .35); }
  .art, .legs { transform-origin: 50px 100px; }

  /* ---- evolución (capas GPU) ---- */
  .evo-aura {
    position: absolute; inset: -6% -18% -4%; border-radius: 50%; pointer-events: none;
    background: radial-gradient(circle, rgba(247, 201, 72, .45) 0%, rgba(255, 79, 163, .18) 46%, transparent 72%);
    animation: aura 2s ease-in-out infinite alternate;
  }
  @keyframes aura { from { opacity: .55; transform: scale(.94); } to { opacity: 1; transform: scale(1.06); } }
  .evo-bow, .evo-glasses, .evo-hat { animation: crown .45s cubic-bezier(.2, 1.5, .4, 1) both; }

  /* ---- estados ---- */
  .m-reposo .art { animation: breathe 3.2s ease-in-out infinite; }
  .m-reposo .eyes { animation: blink 5.5s infinite; transform-box: fill-box; transform-origin: center; }
  .cerca-glow {
    position: absolute; inset: 8% -12% 0; border-radius: 50%; pointer-events: none;
    background: radial-gradient(circle, rgba(255, 224, 102, .55) 0%, rgba(255, 224, 102, 0) 70%);
    animation: glow 1s ease-in-out infinite alternate;
  }
  .m-cerca .art { animation: eager .45s ease-in-out infinite alternate; }
  .m-racha .art { animation: hop .5s ease-in-out infinite alternate; }
  .m-racha .flames { animation: flicker .35s ease-in-out infinite alternate; transform-origin: 50px 100px; }
  .m-humo .art { animation: fume .25s steps(2) infinite; }
  .m-congelado .art { filter: saturate(.45) brightness(1.08); animation: shiver .12s linear infinite alternate; }
  .m-telaranas .art, .m-telaranas .legs { filter: grayscale(.85) brightness(.85); }
  .m-telaranas .art { transform: rotate(-6deg) translateY(2px); }
  .smoke circle { animation: smoke 2.4s ease-out infinite; transform-box: fill-box; transform-origin: center; }
  .smoke circle:nth-child(2) { animation-delay: -.8s; }
  .smoke circle:nth-child(3) { animation-delay: -1.6s; }
  .sparks path { animation: twinkle 1s ease-in-out infinite alternate; transform-box: fill-box; transform-origin: center; }
  .sparks path:nth-child(2) { animation-delay: -.4s; }
  .sparks path:nth-child(3) { animation-delay: -.7s; }
  .zz text { animation: zz 2.6s ease-in-out infinite; }
  .zz text:nth-child(2) { animation-delay: -1.3s; }
  .m-racha .paw, .m-cerca .paw { animation: wave .35s ease-in-out infinite alternate; transform-origin: 72px 50px; }
  .crown { animation: crown .6s cubic-bezier(.2, 1.6, .4, 1) both; }

  /* ---- reacciones propias (al tocarlo desde el móvil) ---- */
  .quiet { animation: r-tick .6s cubic-bezier(.2, 1.4, .4, 1); }
  .reacting { --amp: 1; animation: r-hop .9s cubic-bezier(.2, 1.3, .4, 1); }
  .reacting.big { --amp: 1.55; animation-duration: 1.25s; }
  .reacting.r-anis { animation: r-shake 1.15s ease-in-out; }
  .reacting.r-anis .cap { animation: cap-pop 1.15s ease-out; transform-box: fill-box; transform-origin: center; }
  .reacting.r-gato .paw { animation: wave .12s ease-in-out 8 alternate; transform-origin: 72px 50px; }
  .reacting.r-cerveza { animation: r-drink 1.25s ease-in-out; }
  .reacting.r-maria { animation: r-float 1.35s ease-in-out; }
  .reacting.r-trombon { animation: r-ring 1.2s ease-in-out; }
  .reacting.r-trombon .slide { animation: slide-pump .24s ease-in-out 5 alternate; }
  .reacting.r-banderin { animation: r-ring 1.25s ease-in-out; }
  .reacting.r-bigote { animation: r-spin 1.1s cubic-bezier(.3, 1.2, .4, 1); }
  .reacting.r-vaper { animation: r-shake 1.05s ease-in-out; }
  .reacting.r-vaper .vled { fill: #ffffff; }
  .reacting.r-turbante { animation: r-hop 1.1s cubic-bezier(.2, 1.35, .4, 1); }

  .bubble {
    position: absolute; left: 50%; bottom: 88%; transform: translate(-50%, 0); white-space: nowrap; line-height: 1;
    font-family: var(--font-display); font-size: max(12px, calc(var(--w) * .17)); color: #241040; background: #fff;
    padding: .32em .55em .38em; border-radius: 1em; box-shadow: 0 4px 0 rgba(0, 0, 0, .25);
    animation: bubble 1.6s cubic-bezier(.2, 1.5, .4, 1) both; z-index: 2;
  }
  .bubble::after {
    content: ''; position: absolute; left: 50%; top: 100%; margin-left: -.35em; border: .35em solid transparent; border-top-color: #fff;
  }
  .bubble.long { font-size: max(11px, calc(var(--w) * .13)); }

  .part {
    position: absolute; left: 50%; top: 42%; width: calc(var(--w) * .12); height: calc(var(--w) * .12); margin: calc(var(--w) * -.06);
    border-radius: 50%; animation: fly 1.1s cubic-bezier(.15, .7, .4, 1) var(--d) both; pointer-events: none;
  }
  .part.gota { width: calc(var(--w) * .08); height: calc(var(--w) * .12); background: #7fe0ff; border-radius: 50% 50% 50% 50% / 60% 60% 40% 40%; }
  .part.chispa { background: #fff6b0; clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%); }
  .part.espuma { background: #fffdf0; border: 1.5px solid #f3a712; }
  .part.hoja { background: radial-gradient(circle at 35% 30%, #a5ff8f, #36a62e 70%); border-radius: 0 70% 0 70%; }
  .part.nota {
    width: auto; height: auto; margin: 0; background: none; border-radius: 0;
    color: #ffe270; font-size: max(14px, calc(var(--w) * .22)); font-weight: 700; text-shadow: 0 2px 4px rgba(0, 0, 0, .55);
  }
  .part.tarjeta { width: calc(var(--w) * .09); height: calc(var(--w) * .13); border-radius: 2px; background: linear-gradient(135deg, #ff6b1a 50%, #ffe63b 50%); border: 1px solid #241040; }
  .part.vapor {
    width: calc(var(--w) * .26); height: calc(var(--w) * .26); margin: calc(var(--w) * -.13);
    background: none; border: 2.5px solid rgba(130, 255, 180, .82); animation-name: vapor-up; animation-duration: 1.25s;
  }
  .part.moneda { background: radial-gradient(circle at 35% 30%, #fff1b0, #e0a400 65%); border: 1.5px solid #a8740b; }

  @keyframes breathe { 50% { transform: scaleY(1.025) scaleX(.99); } }
  @keyframes blink { 0%, 95%, 100% { transform: scaleY(1); } 97% { transform: scaleY(.1); } }
  @keyframes glow { from { opacity: .35; transform: scale(.92); } to { opacity: 1; transform: scale(1.08); } }
  @keyframes eager { to { transform: translateY(-5px); } }
  @keyframes hop { to { transform: translateY(-5px) rotate(4deg); } }
  @keyframes fume { from { transform: translateX(-.6px); } to { transform: translateX(.6px); } }
  @keyframes shiver { from { transform: translateX(-1.2px); } to { transform: translateX(1.2px); } }
  @keyframes flicker { to { transform: scaleY(1.12) scaleX(.96); } }
  @keyframes smoke { from { transform: translateY(6px) scale(.7); opacity: 1; } to { transform: translateY(-14px) scale(1.3); opacity: 0; } }
  @keyframes twinkle { from { transform: scale(.5); opacity: .4; } to { transform: scale(1.15); opacity: 1; } }
  @keyframes zz { 0% { opacity: 0; transform: translateY(4px); } 30%, 70% { opacity: 1; } 100% { opacity: 0; transform: translateY(-6px); } }
  @keyframes wave { from { transform: rotate(-18deg); } to { transform: rotate(16deg); } }
  @keyframes crown { from { opacity: 0; } }

  @keyframes r-hop {
    25% { transform: translateY(calc(-28% * var(--amp))) scale(1.08, .94); }
    45% { transform: translateY(calc(-34% * var(--amp))) scale(.95, 1.08); }
    70% { transform: translateY(0) scale(1.12, .88); }
    85% { transform: translateY(-4%) scale(.98, 1.03); }
  }
  @keyframes r-tick { 35% { transform: translateY(-14%) scale(.96, 1.05); } 70% { transform: translateY(0) scale(1.05, .95); } }
  @keyframes r-drink {
    20%, 60% { transform: rotate(-28deg) translateX(-6%); }
    70% { transform: rotate(0) translateY(-12%); } 78% { transform: translateY(0); }
    86% { transform: translateY(-8%); } 94% { transform: translateY(0); }
  }
  @keyframes r-float { 40%, 70% { transform: translateY(calc(-22% * var(--amp))) rotate(6deg); } }
  @keyframes r-spin { 0% { transform: perspective(400px) rotateY(0); } 70% { transform: perspective(400px) rotateY(calc(720deg * var(--amp))) translateY(-18%); } 100% { transform: perspective(400px) rotateY(calc(720deg * var(--amp))); } }
  @keyframes r-shake {
    10%, 30%, 50% { transform: translateX(-5%) rotate(-5deg); } 20%, 40% { transform: translateX(5%) rotate(5deg); }
    65% { transform: translateY(calc(-22% * var(--amp))); } 80% { transform: none; }
  }
  @keyframes r-ring { 15% { transform: rotate(20deg); } 35% { transform: rotate(-18deg); } 55% { transform: rotate(14deg); } 75% { transform: rotate(-8deg); } }
  @keyframes cap-pop { 40% { transform: none; } 60% { transform: translate(8px, -55px) rotate(180deg); opacity: 1; } 100% { transform: translate(14px, -36px) rotate(360deg); opacity: 0; } }
  @keyframes slide-pump { from { transform: translate(0, 0); } to { transform: translate(8px, -2.5px); } }
  @keyframes bubble { from { transform: translate(-50%, 30%) scale(.3); opacity: 0; } 15% { transform: translate(-50%, 0) scale(1); opacity: 1; } 80% { opacity: 1; } to { opacity: 0; transform: translate(-50%, -20%); } }
  @keyframes fly {
    from { transform: rotate(var(--a)) translateX(0) scale(.4); opacity: 1; }
    70% { opacity: 1; }
    to { transform: rotate(var(--a)) translateX(calc(var(--w) * var(--dist))) scale(1); opacity: 0; }
  }
  @keyframes vapor-up {
    from { transform: translateY(0) scale(.35); opacity: .95; }
    to { transform: translateY(calc(var(--w) * -.95)) scale(1.55); opacity: 0; }
  }
  @keyframes fade { 10%, 80% { opacity: 1; } from, to { opacity: 0; } }

  @media (prefers-reduced-motion: reduce) {
    .pj :global(*), .pj { animation: none !important; }
    .bubble { animation: fade 1.6s both !important; }
  }
</style>
