# Personalización del frontend para Nochevieja: investigación y propuestas

Fecha: 15/12/2026. Evento: 31/12/2026 (16 días; ensayo general previsto el 29/12).
Alcance: investigación y propuestas. **No incluye implementación.** Las decisiones abiertas están en §8.

## 0. Resumen ejecutivo

1. **Casi todo lo que se pide (tótems reactivos, pulsar el tótem para que pase algo en la pantalla, presentador que reacciona) necesita un canal en tiempo real que hoy no existe.** La partida vive en el `localStorage` de la pantalla anfitrión (`src/lib/game.ts`) y el móvil no sabe qué bolas han salido (`src/routes/Player.svelte`). Propuesta: Supabase Realtime Broadcast, ya incluido en el backend actual, con un diseño que respete los límites del plan gratuito (§1).
2. **El umbral de «10 bolas sin tachar» no debe ser fijo.** Según la simulación (§2.3), con 20 categorías solo se congela el 6,7 % de los cartones, y con 40 categorías el 65 %. El umbral tiene que calcularse a partir del número de categorías y elementos del evento.
3. **Presentador:** recomiendo un muñeco 2D por capas (estilo *PNGtuber*) con **la voz real del amigo grabada** y la boca sincronizada con el audio. Es lo de mejor relación impacto/riesgo para el plazo que queda. Rive o los vídeos de «cabeza parlante» generados por IA son alternativas con más coste o más riesgo (§3).
4. **Animación de extracción:** la física (Matter.js) o el 3D (Threlte) son solo cosméticos: **el orden ya lo decide `cryptoRng` y no debe decidirlo la física**. Cada segundo que se añada a la animación alarga la partida unos 40–50 s (§4).
5. **Idea nueva con más valor:** que en el móvil se **adivine la categoría** mientras se reproduce el clip, con un ranking aparte («mejor adivino»). Aprovecha la mecánica de adivinanza (D4) y da algo que hacer en el móvil durante el 80 % de la partida en que no se tacha nada (§5.1).

---

## 1. Habilitador común: canal en tiempo real

### 1.1 Situación actual

| Pieza | Estado |
|---|---|
| Estado de la partida | Solo en la pantalla anfitrión (`localStorage`, `bingo:game:<slug>`) |
| Móvil del jugador | Marca a mano; no recibe nada del bombo |
| Identidad del jugador | `claim_card` (RPC con clave `anon`, **sin** sesión anónima). Las sesiones anónimas solo se usan al subir contenido |
| Cartón impreso | Su QR abre `#/carton/<slug>/<n>` (versión digital del mismo cartón) |

### 1.2 Opción recomendada: Supabase Realtime Broadcast

Datos verificados del plan gratuito ([límites](https://supabase.com/docs/guides/realtime/limits), [facturación](https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages)):

| Límite | Valor | Consecuencia de diseño |
|---|---|---|
| Conexiones concurrentes | 200 | Holgado para una fiesta |
| Mensajes por segundo (proyecto) | 100 | **Si se supera, se desconectan clientes** |
| Presence por segundo | 20 | **No usar Presence** con 30–40 móviles entrando a la vez |
| Mensajes al mes | 2 M | Holgado si se diseña bien (cálculo abajo) |
| Cómputo | Un mensaje cuenta 1 al enviarse **más 1 por cada suscriptor que lo recibe** | El reparto a todos los suscriptores multiplica el consumo |

**Regla de diseño que se desprende:** usar **dos canales separados**.

- `bingo:<slug>:sala` (anfitrión → móviles): solo cambios de fase (`countdown`, `play`, `reveal`) con marca de tiempo. Los móviles animan en local. **Nunca enviar «ticks» por segundo**: con 40 móviles serían 41 mensajes/s, casi la mitad del límite.
- `bingo:<slug>:mando` (móviles → anfitrión): pulsaciones de tótem, predicciones, reacciones. Solo se suscribe el anfitrión, así que cada pulsación cuenta 2 mensajes en lugar de 41.

Estimación para 40 jugadores y 60 bolas: unos 180 cambios de fase × 41 ≈ 7.400 mensajes, más unos 7.000 envíos × 2 ≈ 14.000 en pulsaciones y predicciones (1 cada 10 s por jugador). En total, unos 22.000: **alrededor del 1 % de la cuota mensual**.

### 1.3 Seguridad y autenticación: decisión a tomar

| Opción | Ventaja | Inconveniente |
|---|---|---|
| A. Canal **público** con clave `anon` | Sin sesión anónima por jugador; cero fricción | Cualquiera que conozca el *slug* puede emitir mensajes falsos (p. ej., pulsaciones en nombre de otro cartón) |
| B. Canal **privado** con RLS en `realtime.messages` ([doc](https://supabase.com/docs/guides/realtime/authorization)) | Solo emiten sesiones autorizadas | Cada jugador necesitaría una **sesión anónima**, y el límite por defecto es de **30 sesiones anónimas por hora y por IP** ([doc](https://supabase.com/docs/guides/auth/rate-limits)). Toda la fiesta sale por la misma IP de la wifi |

**Recomendación: A**, porque es una fiesta privada. Además:
- El anfitrión es la **única autoridad**: valida los mensajes, aplica límites por número de cartón y la verificación de línea/bingo sigue haciéndose en la pantalla (D7). Un mensaje falso como mucho dispara un efecto cosmético.
- Si se opta por B, hay que subir `rate_limit_anonymous_users` antes del evento (ya figura en `docs/SETUP.md`). Las fuentes no coinciden en si se puede cambiar desde el panel, así que habría que comprobarlo en el proyecto.

**Requisito no negociable:** si el canal falla, el bombo tiene que seguir funcionando exactamente igual que hoy. El tiempo real es una capa añadida, no una dependencia.

---

## 2. Tótems con impacto en la sala

### 2.1 Catálogo propuesto

Tradiciones españolas de Nochevieja, reconocibles al momento: **uva**, **copa de cava con anillo de oro**, **ropa interior roja**, **chupito**, **gato de la suerte**, **estampita**, **herradura**, **cerdito**, **campana**, **matasuegras**. A eso se suman **tótems personales del grupo**: bromas internas, la cara del presentador o un objeto icónico de alguien.

Asignación: **cada tótem es único y se reparte por orden de llegada**, en un «draft» en la sala de espera, al estilo Jackbox. Ver el tótem que se escoge en la pantalla grande ya es un momento de juego. Los cartones impresos eligen tótem escaneando su QR, que ya lleva a la versión digital; si no, el organizador lo asigna desde el panel.

### 2.2 ¿Quién calcula el estado del tótem?

| Fuente | Cómo | Pros | Contras |
|---|---|---|---|
| **Anfitrión (verdad)** | Ya calcula `checkCard` para todos los cartones (`currentWinners` en `Bombo.svelte`) | Incluye cartones impresos; no depende de los móviles; no se puede manipular | — |
| Móvil (verdad) | Regenera su cartón (`generateCards` es determinista) y cruza con las categorías recibidas | Sin trabajo extra para el anfitrión | **Funciona como un autocorrector**: avisa «te falta una» aunque el jugador no haya marcado. Se pierde la gracia de estar atento |
| Móvil (marcas del jugador) | Según lo que ha tachado | Respeta el juego manual | Un jugador despistado tendría un tótem «congelado» falso |

**Recomendación:** el estado lo calcula el **anfitrión** y se muestra **en la pantalla grande** («muro de la sala», §5.2). En el móvil se muestra el mismo estado, salvo «te falta una», que por defecto aparece solo en la pantalla grande, sin decir qué casilla falta. Ajuste en `EventSettings`.

### 2.3 Estados y umbrales, con datos

Simulación propia (2.000 partidas × 20 cartones, 3×5, hasta el primer bingo). Reproduce los tiempos de bingo de `PLAN.md` §0 (40,8 / 52,7 / 44,4 bolas), lo que valida el modelo. Porcentaje de cartones que en algún momento encadenan ≥ N bolas sin tachar nada nuevo:

| Categorías | Elementos/cat. | Bingo (bolas) | ≥ 6 | ≥ 8 | ≥ 10 | ≥ 12 | ≥ 15 |
|---|---|---|---|---|---|---|---|
| 20 | 1–3 | 29,5 | 42,6 % | 18,2 % | 6,7 % | 2,6 % | 0,6 % |
| 30 | 1–3 | 40,8 | 84,4 % | 55,7 % | 31,4 % | 16,8 % | 6,1 % |
| 40 | 1–3 | 52,7 | 98,2 % | 86,7 % | 65,5 % | 44,3 % | 21,9 % |
| 30 | 2–4 | 44,4 | 90,7 % | 68,4 % | 45,6 % | 28,5 % | 13,5 % |

Conclusión: **un umbral fijo o no ocurre nunca o le ocurre a media sala**. Propuesta: al pulsar «¡Comenzar!», el anfitrión ejecuta unas 500 simulaciones en el navegador (milisegundos, con la configuración real del evento) y fija el umbral que alcanza el ~15 % de los cartones. Con la configuración por defecto del PLAN (30 categorías, 1–3 elementos) saldría **≈ 12 bolas**. Complemento que siempre genera tensión: «**el más frío de la sala**» (relativo, no absoluto).

Estados propuestos:

| Estado | Condición | Efecto visual |
|---|---|---|
| Normal | — | Animación en reposo (respira, parpadea) |
| Caliente | Le ha tocado la última bola | Destello + rebote, 1 bola |
| En racha | ≥ 3 aciertos en las últimas 5 bolas | Brillo dorado continuo |
| Congelado | ≥ umbral calculado sin acierto | Escarcha (filtro `hue-rotate` + capa de hielo), tiembla |
| Echa humo | Congelado y además el más frío de la sala | Partículas de humo en CSS |
| A una | Le falta 1 casilla para línea o bingo | Latido + halo; en la pantalla grande se acerca al centro |
| Premiado | Línea dada por buena | Corona permanente |
| Multado | Cantó en falso (la verificación falló) | Sello de «MULTA», 2 minutos (ver §5.7) |

### 2.4 Pulsar tu tótem: efecto en la pantalla principal

Cada tótem tiene un efecto de firma: el gato maúlla y cruza la pantalla, el chupito hace «chin-chin» y salpica, la campana suena y se balancea, el matasuegras pita…

Restricciones obligatorias, que salen de la mecánica y de los límites del §1:
1. **No tapar el audio del clip.** En la fase `play` de vídeo o audio la gente está adivinando de oído. Durante `play` solo se permiten efectos **visuales y discretos** en el borde; los sonidos se encolan para `reveal` o `countdown`.
2. **Enfriamiento por cartón** (p. ej., 20 s) aplicado **en el anfitrión**, no solo en el móvil.
3. **Cola global** en el anfitrión: un efecto con sonido a la vez y un máximo de N por minuto. Lo que sobra se agrupa («×5»), como hacen los sistemas de reacciones en directo ([caso Vercel/Liveblocks](https://liveblocks.io/blog/how-vercel-used-live-reactions-to-improve-engagement-on-their-vercel-ship-livestream)).
4. **Tecla de silencio** en el bombo (p. ej., `M`) para cortar los efectos al instante.
5. **Respuesta inmediata en el móvil** (animación local) aunque el efecto en la pantalla grande se retrase por la cola.

Variante para meter presión, que es lo que pides: cuando alguien está «a una», los demás pueden pulsar «**mal de ojo**» sobre su tótem en la pantalla grande. Es puramente cosmético: nubarrón y trueno, y el presentador lo comenta. No altera el juego.

### 2.5 Tecnología para el tótem

| Opción | Esfuerzo | Comentario |
|---|---|---|
| **SVG + CSS** (estados por clase, `filter`, partículas) | Bajo | Suficiente para todos los estados del §2.3. Recomendado |
| dotLottie con *state machine* ([doc](https://docs.lottiefiles.com/en/runtimes/distributions/js/v0.x/state-machines)) | Medio | Útil si se compran animaciones hechas. La API ha cambiado de nombres entre versiones: fijar la versión |
| Rive (§3.2) | Medio-alto | Solo si se usa también para el presentador |

Háptica en el móvil: `navigator.vibrate` funciona en Android. **Safari en iOS nunca ha implementado la Vibration API** ([W3C](https://w3c.github.io/vibration/reports/implementation.html)). El truco del `<input type="checkbox" switch>` quedó corregido en iOS 26.5 ([ios-haptics](https://unpkg.com/ios-haptics@3.1.1/README.md)). Conclusión: la háptica es un extra, y toda respuesta tiene que ser también visual.

---

## 3. El presentador: muñeco de un amigo

### 3.1 Opciones

| Opción | Cómo | Coste/esfuerzo | Riesgo | Veredicto |
|---|---|---|---|---|
| **A. Muñeco 2D por capas («PNGtuber»)** | Foto recortada o caricatura en capas: cuerpo, cabeza, 2–3 bocas, ojos. Boca movida por el volumen del audio (`AnalyserNode` → RMS con umbral, [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Visualizations_with_Web_Audio_API)). Animación en reposo con CSS | 1,5–2 días | Bajo | **Recomendado** |
| A+. A con visemas | Igual, pero con 6–9 bocas sincronizadas con **Rhubarb Lip Sync**, procesado una vez fuera de línea. Genera JSON con `start/end/value` ([repo](https://github.com/despossivel/rhubarb-lip-sync); existe [port WASM](https://unpkg.com/rhubarb-lip-sync-wasm@0.1.8/README.md)) | +1 día | Bajo | Mejora clara si hay tiempo |
| B. Rive | Muñeco con huesos y máquina de estados (reposo, hablar, reaccionar), controlada con *inputs* desde Svelte. Runtimes MIT. **El plan gratuito exporta con pantalla de bienvenida de Rive**; quitarla exige Cadet (≈ 9 $/mes en pago anual, 17 $ mensual) ([precios](https://rive.app/docs/account-admin/pricing)) | 3–5 días + curva de aprendizaje | Medio | Solo si alguien del grupo ya domina Rive |
| C. Vídeos de «cabeza parlante» generados con IA | A partir de una foto y su audio se generan clips MP4 de antemano (SadTalker, LivePortrait [MIT, pensado para vídeo, no confirmado para audio], o servicios comerciales). En la app es trivial: el bombo ya reproduce vídeo | Necesita GPU o un servicio de pago; ~40 clips | Medio-alto: efecto «valle inquietante» y consentimiento | Como sorpresa puntual (intro o bingo), no como sistema |
| D. Avatar 3D | — | — | **Ready Player Me cerró el 31/01/2026** ([TechCrunch](https://techcrunch.com/2025/12/19/netflix-acquires-gaming-avatar-maker-ready-player-me/)) | Descartado |

### 3.2 La voz

1. **Recomendado: grabar al amigo.** Es lo más personal, el consentimiento es explícito y no hay coste. Guion de unas 60–80 frases cortas, con **2–3 variantes por situación** (se reproducen sin repetirse) para que no canse.
2. **Nombres de los jugadores:** que el amigo grabe el nombre de cada invitado («¡Línea para… Marta!»). Con unos 30 invitados son 10 minutos de grabación y es probablemente el detalle con más impacto de todo el documento.
3. Clonar la voz con IA (ElevenLabs y similares) **solo con su consentimiento expreso**: el propio servicio exige declarar que se tienen los derechos y el consentimiento ([ElevenLabs](https://elevenlabs.io/docs/help-center/product/voices/voice-cloning/are-there-any-restrictions-on-what-voices-i-can-upload-for-voice-cloning)). Sirve para generar frases de relleno, pero no aporta nada que la grabación directa no dé.
4. Voz sintética genérica sin conexión (Piper, voces `es_ES`): disponible, pero **no he encontrado evaluaciones de calidad** y cada voz tiene su propia licencia. No la recomiendo como voz principal.

### 3.3 Cuándo habla: «director» de eventos

Un módulo único (`presenter.ts`) recibe eventos de la partida y decide qué decir. Tiene prioridades y **nunca habla encima del audio de un clip**: espera a `reveal` o baja el volumen del clip.

| Evento | Ejemplo de reacción |
|---|---|
| Inicio de partida | Presentación, normas, «¡que empiece el bombo!» |
| Categoría repetida (`lastWasNew = false`) | Lamento cómico |
| Sala fría (nadie acierta en N bolas) | «¿Pero alguien está jugando?» |
| Cartón «a una» | «Ojo, que [nombre] está a una…» |
| Pulsación de tótem o «mal de ojo» | Comentario breve, como máximo 1 cada X minutos |
| Verificación fallida | Bronca o «multa» (§5.7) |
| Línea o bingo | Celebración con el nombre del ganador grabado |
| Contenido de un invitado concreto | «Esto lo ha subido [nombre]…» (ya existe `uploader_name`) |

Es el principio que Jackbox describe como «mantener la ilusión de que el sistema se entera»: responder a lo que hace cada jugador concreto ([Built In](https://www.builtinchicago.org/articles/jackbox-games-design-party-pack)).

---

## 4. Animación de extracción personalizada

**Principio:** la animación solo representa una decisión ya tomada. El orden sale de `newGame()` con `cryptoRng` y se guarda en `GameState`. Una simulación física que «elija» la bola rompería la auditabilidad y la reanudación tras recargar. La bola que sale ya se sabe; la física solo la lleva hasta la boca del bombo.

**Presupuesto de tiempo:** hoy son cuenta atrás (3 s) + extracción (1,8 s) por bola. Con unas 40–50 bolas hasta el bingo (PLAN §0), **cada segundo extra cuesta 40–50 s de partida**. Las animaciones largas deben reservarse para momentos señalados.

| Idea | Descripción | Tecnología | Esfuerzo |
|---|---|---|---|
| **Bolas personalizadas** | Las bolas del bombo llevan los tótems de los jugadores o las miniaturas del contenido; al revelar, la bola muestra el tótem de quien subió el contenido | CSS actual (`Drum.svelte`, `Ball.svelte`) | Bajo |
| **El presentador gira la manivela** | El muñeco aparece junto al bombo y lo acciona durante la cuenta atrás | Capas del §3 | Bajo-medio |
| **Remate por categoría** | Cada categoría tiene color, emoji y sonido propios al revelarse | Tabla de configuración | Bajo |
| **Repetida = casi** | Si la categoría ya había salido: trombón triste y reacción del presentador | CSS + audio | Bajo |
| **Imagen que se va enfocando** | Las imágenes empiezan pixeladas o desenfocadas y se aclaran durante `play`: más suspense para adivinar | `filter: blur()` animado | Bajo |
| **Bola de la Puerta del Sol** | Para los momentos especiales (primera bola, línea, bingo): una bola dorada baja por un mástil mientras suenan los cuartos. En el reloj real, la bola la sueltan a mano unos 28 s antes de las campanadas ([El Debate](https://www.eldebate.com/espana/madrid/20251221/interior-reloj-sol-cuando-suena-ultima-campanada-satisfaccion-total-nosotros_366191.html)). Aquí se acortaría a 4–6 s | SVG/CSS | Medio |
| Bombo con física 2D | Bolas que rebotan dentro de un tambor giratorio; la elegida sale por el tubo. Hay ejemplos de bombos de lotería con Matter.js ([freeCodeCamp](https://www.freecodecamp.org/news/how-to-create-a-lotto-balls-blowing-effect/)), pero **no he encontrado ninguno con tambor giratorio**: habría que construirlo | Matter.js | Medio-alto |
| Bombo 3D | Escena 3D con física | Threlte + `@threlte/rapier` | Alto; riesgo de rendimiento en el portátil anfitrión |

Recomendación: las cinco primeras ideas (bajo coste, mucha personalidad) y la bola de la Puerta del Sol solo para los momentos especiales. Física y 3D, solo si sobra tiempo después del ensayo.

---

## 5. Lluvia de ideas: propuestas nuevas

Ordenadas por relación impacto/esfuerzo.

### 5.1 Adivina la categoría desde el móvil ★
Durante `play`, el móvil muestra 4 opciones: la correcta más 3 categorías del evento escogidas al azar por el anfitrión. **El mensaje no indica cuál es la correcta**. Al revelar, el anfitrión puntúa y se lleva un ranking aparte: premio al «mejor adivino». Ventajas: el móvil tiene algo que hacer en cada bola, la mecánica de adivinanza (D4) se vuelve competitiva y es independiente del cartón. Sigue el principio de Jackbox de **una sola tarea a la vez** en el móvil ([Built In](https://www.builtinchicago.org/articles/jackbox-games-design-party-pack)).

### 5.2 Muro de la sala / termómetro de tensión ★
En la barra lateral del bombo: todos los tótems con su estado, y un contador «🔥 3 cartones a una». Lo calcula el anfitrión **sin depender de ningún móvil** (incluye cartones impresos). Es la forma más barata de crear tensión colectiva.

### 5.3 Sala de espera con QR
Antes de «¡Comenzar!», un QR grande en la pantalla: los invitados piden cartón, eligen tótem y lo ven aparecer en la tele. Reduce la fricción del arranque y crea ambiente.

### 5.4 Las tradiciones como estética
- El sello al marcar una casilla (`.stamp` en `BingoCard.svelte`) pasa a ser **una uva**. Al completar una línea, las uvas forman un racimo.
- El cielo de fondo (`Sky.svelte`) pasa del atardecer a la medianoche según avanzan las bolas, con fuegos artificiales más frecuentes cerca del bingo.
- Coste: bajo, porque `theme.css` ya centraliza el tema.

### 5.5 Reacciones con emojis
Botonera de 5 emojis en el móvil; en la tele flotan **agrupados** (§2.4). Mismo canal, mismas reglas de enfriamiento.

### 5.6 Mando del organizador en el móvil
Pausa, siguiente, repetir y comprobar cartón desde el móvil del organizador por el canal en tiempo real, para no depender del teclado del portátil junto a la tele. Requiere sesión de administrador en el móvil (ya existe el inicio de sesión).

### 5.7 Cantar en falso
Tradición del bingo: si la comprobación falla, el presentador echa la bronca y el tótem del cartón queda «multado» un rato. Puramente cosmético. El dato ya existe: `vCheck` en `Bombo.svelte`.

### 5.8 Resumen del año al terminar
Pantalla final con collage de lo que ha salido, ganadores y estadísticas (más aciertos, racha más fría, mejor adivino, contenido más visto), descargable como imagen para el grupo. Se genera en local; no se publica nada.

### 5.9 Respetar las campanadas
La gente verá las campanadas en la tele. Proposición: un reloj discreto en una esquina y una **pausa automática** a una hora configurada (p. ej., 23:50), con pantalla «¡A por las uvas!» y vuelta a la partida (o una «ronda de año nuevo») después. Hay que evitar que la partida compita con la retransmisión.

### 5.10 Legibilidad a distancia y accesibilidad
Interfaz de «3 metros» en la tele: tamaños mínimos de letra, contraste, `prefers-reduced-motion` para quien lo necesite. Revisión con una skill de accesibilidad (§6).

### 5.11 Sonido en los móviles: desactivado por defecto
30 móviles sonando a la vez generan ruido y compiten con el audio de los clips. Además, Safari en iOS exige un gesto previo y presenta latencia ([howler.js](https://github.com/goldfire/howler.js); [audiosprite](https://github.com/PBS-KIDS/audiosprite)). El sonido debe salir solo de la pantalla anfitrión, que es Chrome o Edge de escritorio (PLAN §2.4).

---

## 6. Skills y herramientas disponibles para la implementación

| Herramienta | Qué aporta aquí | Estado |
|---|---|---|
| Plugin **frontend-design** (Anthropic) | Criterio visual al implementar pantallas y componentes | Disponible en el directorio; no instalado |
| Plugin **Design** (Anthropic): `accessibility-review`, `design-critique`, `ux-copy` | Auditoría de legibilidad a distancia, revisión crítica del diseño, redacción del guion del presentador y de los textos | Disponible; no instalado |
| Plugin **animation-studio** (comunidad) | Genera vídeos MP4 animados con sonido sintetizado, dibujados por código: candidato para una intro o un cierre | Disponible; autor externo, revisar antes |
| Plugin **GameGene** (comunidad) | Consultas de diseño de juego basadas en precedentes reales | Disponible; autor externo |
| Skill **run** (instalada) | Lanzar la app y hacer capturas para revisar animaciones | Instalada |
| Pruebas e2e con Playwright (`e2e/`) | Ya existen; ampliables con varios contextos de navegador (anfitrión + N móviles) para probar el canal en tiempo real | En el repo |

---

## 7. Plan propuesto (16 días)

| Prioridad | Bloque | Esfuerzo estimado | Depende de |
|---|---|---|---|
| P0 | Canal en tiempo real (§1) con degradación sin red y prueba e2e de varios clientes | 2 días | — |
| P0 | Tótems: catálogo SVG/CSS, columna `totem` en `cards`, elección en el móvil, umbral simulado, muro de la sala (§2, §5.2) | 2,5 días | Canal |
| P0 | Presentador opción A con voz grabada y director de eventos (§3) | 2 días + grabación | Guion |
| P1 | Pulsar el tótem con cola, enfriamiento y silencio (§2.4) | 1 día | Canal, tótems |
| P1 | Adivina la categoría (§5.1) | 1,5 días | Canal |
| P1 | Estética de uvas, cielo progresivo, remates por categoría, «repetida» (§4, §5.4) | 1 día | — |
| P2 | Bola de la Puerta del Sol, mando del organizador, reacciones, resumen final, pausa de las campanadas | 0,5–1 día cada una | Varía |
| P3 | Visemas Rhubarb, física 2D o 3D, vídeos de IA | — | Solo si sobra tiempo |

Calendario: P0 hasta el 22/12, P1 hasta el 26/12, P2 hasta el 28/12, **congelación del código el 28/12** y ensayo general el 29/12 con móviles reales iOS y Android y la wifi del lugar.

Entrega externa con plazo: **las grabaciones de voz del amigo**. El guion debería estar cerrado hacia el 19/12.

---

## 8. Decisiones abiertas

| # | Decisión | Opciones | Recomendación |
|---|---|---|---|
| D16 | Canal en tiempo real | Sí (Broadcast) / No (solo mejoras visuales en la tele) | Sí, canal público (§1.3) |
| D17 | Fuente del estado del tótem | Anfitrión / móvil (verdad) / marcas del jugador | Anfitrión; «a una» solo en la tele |
| D18 | Tecnología del presentador | PNGtuber / Rive / vídeos de IA | PNGtuber con voz grabada |
| D19 | Voz del presentador | Grabada / clonada con consentimiento / sintética | Grabada, con los nombres de los invitados |
| D20 | Juego de adivinar en el móvil | Sí / No | Sí, con premio aparte |
| D21 | Animación de extracción | Mejoras CSS / física 2D / 3D | Mejoras CSS + bola de la Puerta del Sol en momentos señalados |
| D22 | Pausa de las campanadas | Hora configurable / manual | Hora configurable con anulación manual |
| D23 | Quién es el presentador y qué tótems personales hay | — | Lo decide el organizador; necesito fotos o dibujos y audios |

## Anexo. Script de la simulación de rachas (§2.3)

```python
import random, statistics as st
def sim(C, lo, hi, K=20, trials=2000):
    res = {t: 0 for t in (6, 8, 10, 12, 15)}; ends = []
    for _ in range(trials):
        items = [c for c in range(C) for _ in range(random.randint(lo, hi))]
        random.shuffle(items)
        cards = [set(random.sample(range(C), 15)) for _ in range(K)]
        drawn = set(); end = len(items)
        for i, c in enumerate(items):
            drawn.add(c)
            if any(cd <= drawn for cd in cards): end = i + 1; break
        ends.append(end)
        for cd in cards:
            seen = set(); run = best = 0
            for c in items[:end]:
                if c in cd and c not in seen: run = 0
                else: run += 1; best = max(best, run)
                seen.add(c)
            for t in res:
                if best >= t: res[t] += 1
    return st.mean(ends), {t: round(100 * v / (trials * K), 1) for t, v in res.items()}
```
