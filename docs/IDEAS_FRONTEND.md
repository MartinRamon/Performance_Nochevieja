# Personalización del frontend para Nochevieja: investigación, ideas y opciones

Fecha: 17/12/2026. Evento: 31/12/2026 (14 días). Documento de análisis: no implica cambios en el código.

## 0. Resumen ejecutivo

1. **Hallazgo condicionante.** La aplicación no tiene hoy ningún canal en tiempo real: el bombo guarda la partida en el `localStorage` del equipo de la TV (`src/lib/game.ts`) y los móviles solo conocen su cartón (`docs/SETUP.md` §6, «Sin tiempo real»). Las dos conductas de tótem propuestas (estado reactivo e interacción con la pantalla) **necesitan** que el móvil sepa qué bolas han salido y que la TV reciba los toques. Sin eso solo se puede ofrecer un tótem estático. El backend no está «listo» para estas ideas: le faltan dos piezas pequeñas (§2).
2. **Las piezas que faltan son baratas.** Supabase Realtime Broadcast (ya incluido en el proyecto) cubre ambos sentidos con un consumo muy inferior a los límites del plan gratuito (§2.3). La TV puede calcular el estado de *todos* los tótems por sí misma, porque ya genera todos los cartones a partir de la semilla; los móviles no tienen que enviar su estado.
3. **Recomendación de alcance para el 31/12**, por impacto/coste: (a) canal en tiempo real + tótems con estado y «grada» en la TV; (b) presentador con la voz real del amigo y muñeco recortado de fotos; (c) cánticos de números con apodos y cinemáticas solo para números especiales; (d) premios finales tipo «resumen del año». El resto queda como opcional (§7).
4. **Umbrales calibrados por simulación** con el generador real de cartones (§5.2): el «seco» de 10 bolas aparece un 12,6 % del tiempo de cada jugador (≈2,5 jugadores a la vez con 20 jugadores); con 20 jugadores hay alguien «a una de línea» en 16 de las 37 bolas previas a la línea.

---

## 1. Estado actual relevante para el frontend

| Elemento | Situación | Archivo |
|---|---|---|
| Fases del bombo | `ready → countdown → extract (2,6 s con contenido / 1,8 s sin él) → play → reveal → finished` | `src/routes/Bombo.svelte` |
| Animación de extracción | Bombo decorativo en CSS (14 bolas que giran) y bola que «aparece» (`.pop`) | `src/components/Drum.svelte`, `Ball.svelte` |
| Efectos | `canvas-confetti` (`burst`, `fireworks`) | `src/lib/fx.ts` |
| Tema | Variables CSS centralizadas (colores, fuentes Bungee/Fredoka) | `src/theme.css` |
| Móvil | Cartón con marcado manual, botones «¡LÍNEA!/¡BINGO!» que solo muestran el número a pantalla completa | `src/routes/Player.svelte` |
| Robustez | La TV precarga los medios y sigue funcionando sin red (decisión D12); las canciones de Deezer necesitan red y, si falla, salen sin sonido | `src/lib/preload.ts` |
| Audio | El gesto «¡Comenzar!» ya desbloquea la reproducción con sonido en la TV | `Bombo.svelte` |

Implicaciones de diseño que se derivan:
- Una partida hasta bingo dura **≈73 extracciones** (20 jugadores). Cualquier animación que se repita en cada bola se verá 73 veces: debe ser corta o variar. Cada segundo añadido por bola alarga la partida ≈1,2 min.
- Durante la fase `play` suena el clip del invitado («¿Qué suena?»): **ningún efecto sonoro de tótem ni del presentador debe sonar entonces**.
- El principio D12 (la partida no depende de la red) debe mantenerse: todo lo nuevo en tiempo real ha de degradarse sin romper el bombo.

## 2. Pieza habilitadora: tiempo real

> **Estado (17/12/2026): implementado** en `src/lib/live.ts` (protocolo y lógica), `src/lib/backend/*` (Supabase Realtime y `BroadcastChannel` en demo) y `supabase/schema.sql` (políticas de los canales, `cards.totem`, `claim_card` y `set_card_totem`). Diferencias con el diseño: los móviles abren sesión anónima, porque sin sesión supabase-js se identifica con la clave *publishable*, que no es un JWT, y no está documentado que sirva para canales privados; y un móvil que entra saluda a la sala y la TV le reenvía el estado al momento (como mucho un reenvío cada 2 s), además del latido de 15 s.

### 2.1 Diseño propuesto

- **Canal `bombo:<slug>` (TV → móviles).** En cada extracción la TV envía la **lista completa** de bolas extraídas (≤ 90 números, < 1 KB), no solo la última. Así cada mensaje es idempotente: un móvil que se reconecta o entra tarde queda al día con el siguiente mensaje. Un latido cada 15 s cubre a quien entra entre bolas.
- **Canal `sala:<slug>` (móviles → TV).** Toques de tótem, reacciones y «¡canto!». Los móviles **no se suscriben** a este canal (solo envían), para que cada toque no se reparta a todos los teléfonos.
- **Estado de los tótems calculado en la TV.** La TV ya genera todos los cartones (`generateCards`) y conoce las bolas; con saber qué tótem tiene cada cartón calcula el estado de todos, incluidos los cartones impresos. Esto elimina mensajes y evita que un móvil «mienta» sobre su estado.
- **Elección de tótem persistida en base de datos**, no en tiempo real: columna `cards.totem` y parámetro adicional en `claim_card`; el organizador puede asignar tótem a los cartones impresos desde el panel de cartones.

### 2.2 Cambios de backend necesarios

| Cambio | Alcance |
|---|---|
| `alter table cards add column totem text` + parámetro `p_totem` en `claim_card` + lectura en `listCards` | Pequeño |
| `subscribe/send` de Realtime en `backend/supabase.ts` (y una implementación local con `BroadcastChannel` en `backend/demo.ts` para pruebas en un solo equipo) | Pequeño |
| **Recomendado:** canales privados con RLS sobre `realtime.messages`: INSERT en `bombo:*` solo para administradores; INSERT en `sala:*` para jugadores. Requiere desactivar «Allow public access» en los ajustes de Realtime | Medio |

Sin canales privados, cualquiera con la página abierta podría enviar a los móviles una lista de bolas falsa. No afecta a la verificación oficial (que se hace en la TV), pero sí a lo que ve cada jugador. Nota: `claimCard` hoy no inicia sesión anónima; las políticas para el rol `anon` o el uso de `signInAnonymously` (ya presente en `ensureSession`) deben decidirse al implementar. Fuente: [Realtime Authorization](https://supabase.com/docs/guides/realtime/authorization).

### 2.3 Consumo frente a los límites del plan gratuito

Límites de Supabase Free: 200 conexiones concurrentes, 100 mensajes/s, 2 M mensajes/mes, 256 KB por mensaje ([límites](https://supabase.com/docs/guides/realtime/limits)). Facturación: un *broadcast* cuenta 1 envío + 1 por cada receptor ([uso](https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages)).

Estimación con 30 jugadores y 1 h de partida:

| Tráfico | Cálculo | Mensajes |
|---|---|---|
| Bolas | 90 × (1 + 30) | 2.790 |
| Latido cada 15 s | 240 × 31 | 7.440 |
| Toques de tótem (enfriamiento 8 s, uso máximo) | 30 jugadores × 450 toques × 2 | ≤ 27.000 |
| **Total** | | **< 40.000** (2 % de la cuota mensual) |

Pico: 30 jugadores a un toque cada 8 s = 3,75 toques/s ≈ 7,5 mensajes/s, lejos de 100/s. Sin enfriamiento y con los móviles suscritos al canal de toques, el reparto sí podría superar el límite (30 toques/s × 31 = 930 mensajes/s → desconexiones). De ahí las dos reglas: enfriamiento por jugador y móviles no suscritos a `sala`.

### 2.4 Degradación

- Si la TV pierde la red, la partida sigue igual (como hoy); los tótems de la grada siguen calculándose en la TV; solo se pierden los toques.
- Si un móvil pierde la red, el tótem pasa a un estado neutro con el aviso «sin conexión con el bombo» y el marcado manual sigue funcionando.

## 3. El presentador (muñeco del amigo)

### 3.1 Opciones evaluadas

| Opción | Cómo | Ventajas | Inconvenientes | Coste |
|---|---|---|---|---|
| **A. Marioneta recortada** | 4–6 PNG recortados de fotos reales (cuerpo, cabeza, boca abierta/cerrada, ojos cerrados, pose de celebración). Animación CSS/GSAP: balanceo, parpadeo, saltos. Boca movida por la amplitud del audio (Web Audio `AnalyserNode`) | Muy personal, humor «de recortable», funciona sin red, ligero | Estética deliberadamente tosca | Bajo |
| **B. Vídeos del propio amigo** | Graba 30–60 frases ante un fondo liso; se quita el fondo y se exporta a WebM VP9 con transparencia | Máximo realismo y gracia; sin IA | Requiere su tiempo y edición; vídeos más pesados | Medio |
| **C. Personaje ilustrado en Rive** | Caricatura dibujada, con máquina de estados (reposo, habla, celebra, impaciente) | La mejor calidad de animación interactiva | Hay que dibujar y montar el personaje en el editor de Rive; curva de aprendizaje | Alto |
| **D. Cabeza parlante con IA** | SadTalker o derivados de LivePortrait generan vídeo desde una foto y un audio, fuera de línea | Habla con sincronía labial desde una sola foto | Necesita GPU; resultado con efecto «valle inquietante»; cara a 256–512 px | Medio-alto |

Datos verificados:
- WebM con transparencia (VP8/VP9) funciona en Chrome desde la versión 31 ([Chrome](https://developer.chrome.com/blog/alpha-transparency-in-chrome-video/)); la TV ya exige Chrome/Edge. En Safari habría que usar otro formato, lo que es irrelevante aquí porque el presentador solo aparece en la TV.
- Rive: en su runtime web las *inputs* de la máquina de estados están marcadas como heredadas y se recomienda *Data Binding* para trabajos nuevos ([Rive](https://rive.app/docs/runtimes/web/inputs.md)).
- SadTalker: foto + audio → vídeo; salida de 256/512 px ([repo](https://github.com/OpenTalker/SadTalker), [comparativa con sesgo de proveedor](https://sync.so/blog/what-is-sadtalker)).

**Recomendación: A + voz grabada (§3.2), con B como mejora si el amigo se presta a grabar.** C solo si alguien del grupo ya domina Rive. D no compensa para 14 días.

> **Prototipo (17/12/2026, rama `claude/presentador-recortable`).** Opción A con estética de animación de recortables (diseño original): piezas de cartulina con borde blanco de tijera y sombra entre capas, movimiento a saltos a 12 fotogramas por segundo, 5 bocas (cerrada, labios apretados, abierta ancha, muy abierta, redonda) y poses (reposo, habla, señala, celebra, sorpresa). Dos cabezas para comparar: dibujada, o la **foto del amigo partida por la mandíbula**, que baja al hablar. Banco de pruebas en `#/presentador` (foto, ajustes, voz, frases). Desde el 17/12 el bombo lo muestra por defecto (`?presentador=0` lo oculta). Voz: síntesis del navegador como respaldo; la boca sigue un temporizador calculado del texto y se resincroniza con los eventos de palabra si la voz los da (las voces remotas de Chrome no los emiten: [MDN](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisUtterance/onboundary), [W3C](https://lists.w3.org/Archives/Public/public-speech-api/2015Oct/0001.html)). Con voz grabada, la boca sigue el volumen (`AnalyserNode`). Guion en `src/lib/presentador.ts` (§3.3).

### 3.2 La voz

| Opción | Valoración |
|---|---|
| **Voz real grabada por el amigo** | La de más impacto. Una sesión de ~20 min: los 90 números («¡El 15…, la niña bonita!») + 30–60 frases de situación. Se empaqueta en un *audio sprite* (un fichero, tramos por frase), se precarga con el resto de medios |
| Clon de voz (ElevenLabs u otro) | Exige el **consentimiento** de la persona clonada; sus condiciones lo piden expresamente ([ElevenLabs](https://elevenlabs.io/docs/help-center/product/voices/voice-cloning/are-there-any-restrictions-on-what-voices-i-can-upload-for-voice-cloning)). Útil solo si el amigo acepta pero no tiene tiempo de grabar |
| Síntesis del navegador (Web Speech API) | Sin coste, pero voz impersonal y dependiente del equipo: Chrome trae pocas voces, Edge muchas más; las voces naturales de Windows («Pablo», «Helena») no está confirmado que se expongan al navegador ([Readium](https://readium.org/speech/docs/WebSpeech.html)). Solo como respaldo para frases dinámicas (nombres de ganadores) |

Apodos tradicionales de números (varían por región; habría que completar la lista y que el grupo añada los suyos): 1 «el galán», 10 «la rosa», 13 «la mala pata», 14 «la cerveza», 15 «la niña bonita», 22 «los dos patitos», 25 «Navidad», 33 «la edad de Cristo», 55 «los civiles», 69 «arriba y abajo», 75 «besos», 90 «el abuelo» ([noticiasdenavarra.com](https://www.noticiasdenavarra.com/loteria-de-navidad/2022/12/17/motes-populares-terminaciones-loteria-navidad-6300090.html), [casasdeapuestas.com](https://www.casasdeapuestas.com/blog/numeros-bingo/)). Apodos propios de esta fiesta: **26 «el que se va»**, **27 «el que llega»**, **31 «Nochevieja»**, **12 «las uvas»**. El valor diferencial está en los apodos internos del grupo.

### 3.3 Motor de frases

Un fichero JSON de frases con: disparador, condición, peso, enfriamiento y «no repetir». Disparadores ligados a las fases ya existentes del bombo y, con tiempo real, al estado de la sala:

| Disparador | Ejemplo |
|---|---|
| `ready` | Presentación del amigo |
| `extract` | Canto del número + apodo |
| `play` (solo antes de que empiece el clip) | «A ver quién sabe esto…» |
| `reveal` con elemento de un invitado | «¡Esto lo ha subido Fulano, qué vergüenza!» |
| Línea/bingo dados por buenos | Celebración con el nombre (Web Speech para el nombre si no está grabado) |
| Comprobación fallida | «¡Falsa alarma!» |
| ≥ 3 jugadores a una (tiempo real) | «Hay tres a una… silencio en la sala» |
| 30 bolas sin línea | «¿Pero aquí nadie juega o qué?» |
| Hora 23:5x | Aviso de uvas (§6.7) |

Prioridades de audio (Web Audio, un `GainNode` por canal): voz del presentador > clip del invitado > efectos de tótem. Un efecto de tótem solo suena si los canales superiores están en silencio; si no, se muestra solo la animación.

### 3.4 Comportamiento (17/12/2026)

El cuerpo lo decide un motor aparte del dibujo (`src/lib/actuacion.ts`): el componente solo pinta la postura que recibe, así el aspecto se puede rehacer sin tocar el comportamiento. Capas, de abajo arriba:

1. **Reposo**: respiración, cambio de peso y balanceo con ruido suave (sin repeticiones visibles), mirada que salta a cámara, a la fila o a la bola, parpadeo cada 2–6 s (a veces doble) y, cada 6–13 s sin nada que hacer, un tic (pajarita, aplauso, mirar el reloj, guiño, balanceo). Es el enfoque de las capas procedurales de reposo de los juegos y de los comportamientos de Adobe Character Animator (respiración, peso, mirada) ([Adobe](https://helpx.adobe.com/adobe-character-animator/using/behaviors/body--auto-animating-.html)).
2. **Desplazamiento**: anda a saltitos (un saltito cada 300 ms, alternando pies) por el escenario; sin ciclo de andar, como la animación de recortables, que mueve piezas entre poses ([Cutout animation](https://en.wikipedia.org/wiki/Cutout_animation)).
3. **Habla**: gestos con las dos manos sincronizados con las palabras según reglas de BEAT ([Cassell et al., SIGGRAPH 2001](https://www.media.mit.edu/gnl/publications/siggraph2001.pdf)): señala la bola al decir el número y a la persona al decir su nombre; «beats» con ambas manos (golpes de mano, que son la mitad de los gestos espontáneos; el señalamiento queda para la derecha) en las palabras con énfasis, más frecuentes con más energía; palmas arriba al final de una pregunta; cejas y cabeceo con cada golpe. Cada gesto tiene preparación, golpe, mantenimiento y retirada, y el mantenimiento sostiene el gesto mientras dura la palabra (fases de Kendon/McNeill y pausas de Kita: [revisión](https://arxiv.org/pdf/1312.4640)).
4. **Acciones de partida**: entrada saludando; en la cuenta atrás mira el bombo y se frota las manos; al cantar alguien, salto de sorpresa, mira a esa persona y se acerca; línea con puño; bingo con saltos, brazos arriba y vuelta; falsa alarma negando con la cabeza y el dedo; «a una», nervioso; sequía, encogiéndose de hombros; revelado, presentando con la palma; durante vídeos y audios, a un lado y agachado mirando la pantalla; cuando alguien toca su personaje en el móvil, a veces le echa un vistazo (como mucho cada 4,5 s).
5. **Energía**: sube con los cantos (bingo al máximo) y vuelve sola a la media en ~1 min; amplía y acelera los gestos.

Reglas de la animación de recortes que se aplican, según un animador de la serie de referencia: parpadear antes de hablar y que la cabeza gire antes que el cuerpo ([Game Informer, 2016](https://gameinformer.com/b/features/archive/2016/10/21/the-secrets-behind-south-park-s-pain-staking-animation)); aquí, además, los ojos se adelantan a la cabeza. Movimiento a 12 fotogramas por segundo.

**Voz que falla.** Si el navegador no puede hablar (en Chrome sin voces la síntesis responde al instante con el error `synthesis-failed`, comprobado), la frase sigue sin sonido con su tiempo calculado: boca, gestos y bocadillo no se cortan. Solo se corta si se interrumpe a propósito (`interrupted`/`canceled`).

**Apariencia.** Estilo de animación de recortables (cartulina), con rasgos genéricos del género y un personaje propio, sin copiar personajes existentes: cabeza enorme casi circular sobre un cuerpo bajo, ojos grandes juntos con pupilas de punto, cejas en tira, piernas cortas, colores planos y piezas rígidas que se mueven entre poses (la técnica de recortables mueve piezas en lugar de dibujar intermedios: [Wikipedia](https://en.wikipedia.org/wiki/Cutout_animation)). El papel se simula con un filtro SVG (borde ligeramente irregular, grano de fibra y sombra corta de pieza superpuesta). Las vistas de cabeza y cuerpo están cuantizadas (frente, 3/4 y perfil), como las poses de reemplazo del género, y el componente pinta a 12 fps. El presentador lleva tupé, patillas, bigote fino, pajarita y chaqueta (lentejuelas o esmoquin); no lleva micrófono: habla con las dos manos y señala con la derecha (del espectador).

## 4. Animaciones de extracción personalizadas

### 4.1 Opciones

| Idea | Descripción | Esfuerzo |
|---|---|---|
| **Bombo físico** | Canvas con matter.js: las 90 bolas reales rebotan con un soplador; la bola sorteada (ya decidida por `g.order`) se empuja hacia la salida con una fuerza dirigida y, si tarda, se coloca directamente. Las bolas extraídas desaparecen del bombo, de modo que la sala ve cómo se vacía. Hay tutoriales del efecto soplador ([freeCodeCamp](https://www.freecodecamp.org/news/how-to-create-a-lotto-balls-blowing-effect/)) | Medio |
| **Cinemáticas de números especiales** | Solo para ~10 números: 12 (doce campanadas y uvas), 15, 22 (dos patitos cruzan), 26/27 (el año que se va / el que llega), 31, 69, 90 (bastón y dentadura), y los apodos propios del grupo | Bajo-medio por número |
| **La bola de la Puerta del Sol** | Variante de extracción: la bola desciende por el mástil de un reloj estilizado y al llegar abajo muestra el número. En el original la bola baja unos segundos antes de los cuartos ([pixidia.com](https://pixidia.com/es/nochevieja-madrid-2026-puerta-del-sol-doce-uvas/)). Ilustración propia y genérica, sin reproducir emisiones de TV | Medio |
| **Descorche** | La bola sale disparada de una botella de cava | Bajo |
| **Rotación de estilos** | Alternar 2–3 estilos de extracción para combatir la repetición de 73 extracciones | Bajo, una vez existan |
| **Tensión real** | Si hay jugadores a una (tiempo real), la cuenta atrás se ralentiza, suena un latido y la grada muestra a quién le falta una | Bajo con tiempo real |
| **Bola de oro** | Una bola al azar (decidida al empezar) lanza un evento social: brindis general, el presentador manda una prueba. No altera premios | Bajo |

Restricción: la extracción actual dura 2,6 s (con contenido) o 1,8 s (sin él). Las cinemáticas largas deben reservarse a números especiales; para el resto, la variación ha de caber en ese tiempo.

> **Estado (17/12/2026): implementado (fase 1).**
> - **Bombo de aire con física** (`src/lib/bomboFisico.ts`, `src/components/BomboFisico.svelte`, matter.js 0.20): las bolas que quedan rebotan en una esfera de cristal con un chorro central desde la base, como las máquinas de sorteo de mezcla por aire (ventilador abajo y la bola sorteada sube por un tubo: [Wikipedia](https://en.wikipedia.org/wiki/Lottery_machine); el chorro se modela con fuerzas por paso, como en el tutorial de [freeCodeCamp](https://www.freecodecamp.org/news/how-to-create-a-lotto-balls-blowing-effect/)). La bola ya decidida por `g.order` se ilumina, se empuja hacia el cuello (como mucho 0,55 s) y sube por el tubo (0,65 s): la extracción dura como mucho 1,2 s y no depende del azar de la física. Simulación a paso fijo de 1/60 s con acumulador ([API de Body](https://brm.io/matter-js/docs/classes/Body.html): `applyForce` actúa durante un paso). Mientras la bola sube, todavía no cuenta: ni la TV ni los móviles la muestran.
> - **Entradas que se alternan** (`src/lib/extraccion.ts`, `src/components/Salida.svelte`): la bola llega desde la boca del tubo con salto, caída rodando o vuelo hacia la cámara, al azar y sin repetir la anterior. Tras salir se queda 1,7 s (con contenido) o 1 s (sin él, y sigue en pantalla durante su revelado), de modo que la partida no se alarga respecto a la versión anterior.
> - **Cinemáticas propias** (3,4 s): 12 «las uvas» (caen doce uvas), 15 «la niña bonita» (lazo y corazones), 22 «los dos patitos» (cruzan dos patos), 26 «el que se va» (se marcha el 2026), 27 «el que llega» (llega el 2027), 31 «Nochevieja» (hoja de calendario y fuegos), 69 «arriba y abajo» (la bola da la vuelta y se lee igual) y 90 «el abuelo» (gafas y bigote). Se muestra el apodo de cada número con apodo.
> - **Ensayo** en `#/extracciones` («Ensayar extracciones» en Partida).
> - **De la bola al contenido (28/12/2026):** tras el número, la bola gira y enseña lo que lleva dentro (`dentroDe` en `src/lib/extraccion.ts`, `DURACION.asomar`: 1,3 s más por bola con contenido) sin delatar la respuesta. La foto o el fotograma nacen exactamente de esa miniatura (`computeNacimiento` en `src/lib/transicion.ts`) y el vinilo pequeño se convierte en el grande. El vídeo arranca al terminar la apertura: hasta entonces crece su miniatura, porque recortar un vídeo en movimiento dejaba bloques negros en Chromium.
> - **Rendimiento** (Chromium sin GPU, 1920×1080, 24 personajes y presentador, CPU ralentizada ×4): mezcla a ~45 fps y salida de la bola a 55–60 fps (antes del bombo físico, ~55 fps). Las capas fijas del bombo se pintan una vez y, con la bola fuera, el bombo deja de simular. Conviene medirlo en el equipo real de la TV.

### 4.2 Herramientas de animación

| Herramienta | Uso indicado | Nota |
|---|---|---|
| CSS + Svelte (`svelte/motion` `Tween`/`Spring`, `svelte/transition`, `svelte/animate` `flip`) | Interfaz, tótems, grada | Ya en uso; sin dependencias ([Svelte](https://svelte.dev/docs/svelte/svelte-motion)) |
| **GSAP** | Secuencias del presentador y cinemáticas | Gratuito desde 2025 incluidos los antiguos *plugins* de pago, también para uso comercial; la licencia prohíbe usos que compitan con Webflow, que no aplican aquí ([Webflow](https://webflow.com/blog/gsap-becomes-free), [licencia](https://gsap.com/community/standard-license/)) |
| matter.js | Bombo físico | Motor 2D maduro |
| Rive | Personaje ilustrado con estados | Ver §3.1 |
| dotLottie | Tótems animados de bibliotecas existentes | Admite máquinas de estado en el reproductor web, núcleo en WASM ([dotlottie-web](https://github.com/lottiefiles/dotlottie-web)) |
| canvas-confetti | Celebraciones | Ya en uso; añadir colores por tótem |

No hay benchmarks independientes Lottie vs. Rive; las comparativas encontradas son de los propios fabricantes ([LottieFiles](https://lottiefiles.com/blog/lottie-animations/lottiefiles-or-rive), [Rive](https://rive.app/blog/rive-as-a-lottie-alternative)). Para este proyecto el rendimiento no es el criterio: lo es el tiempo de producción del arte.

## 5. Tótems con impacto real en la sala

### 5.1 Catálogo propuesto (con su propio comportamiento)

| Tótem | Reposo | En racha | Seco | A una | Ha cantado |
|---|---|---|---|---|---|
| Gato de la suerte | Mueve la pata | Pata a toda velocidad | Se le cae la pata | Ojos brillantes | Lluvia de monedas |
| Uva | Brillo suave | Rebota | Se arruga en pasa | Brilla | Se la comen (12 uvas) |
| Chupito | Medio lleno | Se llena | Vacío con telarañas | Rebosa | Brindis |
| Estampita | Aureola | Velas encendidas | Velas apagadas, humo | Coro celestial | Milagro |
| Ropa interior roja (tradición) | Ondea | Echa chispas | Se destiñe a rosa | Parpadea | Sale volando |
| Décimo de lotería | Quieto | Brilla | Sello de «reintegro» | Tiembla | «¡Premio!» |
| Botella de cava | Burbujas | Burbujas rápidas | Se desbrava | El corcho empuja | Descorche |
| Selfi del jugador (opcional) | Foto en marco | Marco de fuego | Filtro escarcha | Marco dorado | Corona |

Formas de producirlos, de menor a mayor coste: SVG propios con estados en CSS (recomendado: control total y nitidez en la TV); emojis animados de Google Noto en Lottie/WebP (licencia a confirmar en la fuente oficial, CC BY 4.0 según terceros: [catálogo](https://googlefonts.github.io/noto-emoji-files/)); Rive con un fichero de estados por tótem.

Los estados no deben distinguirse solo por el color (daltonismo, distancia a la TV): cada estado lleva movimiento o icono propio.

### 5.2 Estado reactivo: definición y calibración

Reglas, calculadas sobre los **números del cartón que han salido** (no sobre las marcas manuales, para no castigar a quien marca tarde):

| Estado | Regla | Frecuencia simulada (20 jugadores) |
|---|---|---|
| En racha | ≥ 2 aciertos en las 3 últimas bolas | 6,9 % del tiempo de cada jugador |
| Seco — humo | ≥ 8 bolas seguidas sin acierto | 19,6 % del tiempo; 3,9 jugadores a la vez |
| Seco — congelado | ≥ 10 | 12,6 %; 2,5 a la vez; 1,85 episodios por jugador y partida |
| Seco — telarañas | ≥ 15 | 4,0 %; 0,8 a la vez |
| A una de línea | Una fila con 4 de 5 | Primera aparición hacia la bola 22; alguien a una en 16 de las 37 bolas previas a la línea; 1,4 jugadores de media |
| A una de bingo | 14 de 15 | Alguien a una durante ~9 bolas antes del bingo |

Al cantarse la línea, de media **5,2 jugadores más estaban a una** (20 jugadores; 7,0 con 40); al cantarse el bingo, 3,2 estaban a una y 4,7 a dos. Esos momentos son el pico emocional que la grada debe mostrar.

Recomendación: tres niveles de «seco» (8/10/15) en lugar de uno solo de 10. Con solo 10, el estado aparece ~2 veces por jugador y partida; con escalones se ve progresar la desgracia. Script y resultados completos en el anexo A.

Decisión a tomar: si el móvil conoce las bolas extraídas, podría marcar solo. Opciones: (a) solo mostrar el estado del tótem (recomendada: conserva el marcado manual, que es parte del juego); (b) avisar «te has dejado un número» al pulsar «¡LÍNEA!/¡BINGO!»; (c) marcado automático.

### 5.3 Interacción rápida (tocar el propio tótem)

- Efecto en la TV: el tótem salta en la grada, con un sonido breve (< 1 s) de su catálogo, sujeto a las prioridades de audio de §3.3 (durante un clip, solo animación).
- **Enfriamiento de 8 s por jugador** en el móvil y límite global en la TV (máx. 3 efectos simultáneos, el resto en cola o descartados). Justificación en §2.3.
- Si el jugador está a una, el toque produce un efecto mayor («¡Marta está a una!»). Recomendado que sea **voluntario** (el jugador decide presumir); la grada puede mostrar el brillo de todos de forma pasiva.
- Vibración del móvil: `navigator.vibrate` no existe en Safari de iOS ([caniuse](https://caniuse.com/mdn-api_navigator_vibrate), [W3C](https://w3c.github.io/vibration/reports/implementation.html)); en Android sí. El diseño no debe depender de ella. Agitar el móvil para «tocar» exige un permiso en iOS en cada sesión, desde un gesto y por HTTPS ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/DeviceMotionEvent/requestPermission_static)): no compensa.

### 5.4 La grada (pantalla principal)

Franja con los tótems de todos los cartones asignados (incluidos los impresos), con nombre corto y estado. Cabe en la columna lateral actual del bombo (`aside`) o en una franja inferior. Con 40 jugadores, unos 48 px por tótem. Ordenación con `flip`: quien está a una sube.

> **Estado (17/12/2026): implementado** (§5, §6.1 y la parte de §6.8 que corresponde al organizador): `src/lib/totems.ts` (catálogo y reglas de §5.2, con las pruebas de `tests/totems.test.ts`), `src/components/Totem.svelte` y `TotemPicker.svelte` (8 tótems en SVG propio), elección y cambio en el móvil, grada en la columna del bombo (52/44/38 px según haya hasta 12, 24 o más tótems; con 40 cabe en 1920×1080), toque con enfriamiento de 8 s y un máximo de 3 saltos a la vez, y comprobación automática al recibir un canto. Decisión F5: (a), el móvil solo muestra el estado. Pendiente: sonido del toque (con el audio del presentador, §3.3), «¡Falsa alarma!» tras una comprobación fallida, efecto mayor al tocar estando a una, nombre para los cartones impresos y elección del tótem por el propio jugador de papel (exige un código impreso en el cartón para no permitir cambiar el de otro).

> **Revisión tras la prueba del 17/12/2026.** La grada en la columna lateral se sustituye por **personajes en un mostrador de feria al pie del escenario** (`src/components/Personaje.svelte`): cada tótem con cara, piernas, expresión según su estado y una reacción propia al tocarlo (gato: saluda; uva: suelta uvas; chupito: bebe e hipa; estampita: levita; ropa interior: gira con corazones; décimo: voltea con monedas; cava: descorcha; campana: repica). Orden fijo por cartón para que cada jugador encuentre el suyo (no se reordena por estado: quien está a una lo indica un foco). Durante la reproducción la fila se agacha y asoman las cabezas, para no tapar el contenido; un personaje que reacciona se asoma entero. La columna lateral pasa de 24 % a 15 % del ancho. El enfriamiento de 8 s se sustituye por toques agrupados (un envío por segundo con el número de toques) e intervalo adaptativo de la TV (1–3 s según demanda), por el límite de 100 mensajes/s del plan gratuito ([Supabase](https://supabase.com/docs/guides/realtime/limits)). Precedente del formato: los avatares de espectadores que caminan por la parte baja de un directo y reaccionan a comandos del chat (Stream Avatars, [Steam](https://store.steampowered.com/app/665300/Stream_Avatars)). Además: salto automático de los personajes que llevan la bola que sale y reacción grande del que canta.

## 6. Ideas adicionales

### 6.1 «¡Canto!» desde el móvil (mejora de UX con mayor retorno)
Al pulsar «¡LÍNEA!/¡BINGO!» el móvil envía el número de cartón; la TV **pausa sola y abre la comprobación con ese cartón ya cargado**. Elimina gritos, confusiones de número y el paso de teclear. Si la comprobación falla, el presentador dice «¡Falsa alarma!» y el tótem del jugador lo lleva marcado un rato.

### 6.2 Quiniela «¿Quién lo ha subido?»
Mientras suena un elemento, los móviles muestran 4 nombres de invitados que han subido contenido (el campo `uploader_name` ya existe). Puntuación aparte del bingo. Da algo que hacer al jugador que va mal en el bingo y explota el componente personal del contenido. Riesgo: `uploader_name` es texto libre y opcional; hay que normalizar nombres en moderación. Coste de mensajes: 30 votos × 2 por elemento.

### 6.3 Mal de ojo y amuleto
Una vez por partida, cada jugador puede «echar el mal de ojo» a otro tótem (efecto visual en la TV: «Juan le ha echado el mal de ojo a Marta») o ponerse un amuleto. **Solo estético**: nada de lo que hacen los móviles puede alterar el sorteo ni los premios. Esa regla protege la equidad con los cartones impresos.

### 6.4 Reacciones flotantes
Durante el revelado, 5 reacciones fijas (🤣 😱 🔥 🍇 🥂) que suben por un lateral sin tapar el contenido, con tope por segundo. Patrón habitual en Kahoot y plataformas de eventos ([Kahoot](https://kahoot.com/?p=106343)); no hay datos independientes sobre su efecto.

> **Estado (24/12/2026): implementado** (`src/lib/live.ts`, `src/components/Reacciones.svelte`, `src/routes/Player.svelte`).
> - Se abren al revelar un contenido y se cierran cuando sale la bola siguiente. La TV lo anuncia en el estado (`rx`: número de la bola), lo que añade un mensaje de estado por bola con contenido.
> - **No añaden envíos de los móviles:** viajan en el mismo mensaje que los toques (`rx: { ball, r: [5 cantidades] }`), con el mismo intervalo de 1 a 3 s que regula la TV. El límite del plan gratuito sigue siendo de 100 mensajes/s ([Supabase](https://supabase.com/docs/guides/realtime/limits), consultado el 24/12/2026).
> - Cada pulsación se ve al momento en el propio móvil y las ajenas llegan agrupadas, como en las reacciones de Vercel Ship ([Liveblocks](https://liveblocks.io/blog/how-vercel-used-live-reactions-to-improve-engagement-on-their-vercel-ship-livestream)).
> - En la TV suben por el lateral derecho, por detrás del texto, con un tope de ~12 por segundo y 40 a la vez; el resto se descarta.

### 6.5 Premios de la noche (resumen final)
Al terminar, una secuencia tipo «resumen del año» calculada en la TV: el eterno «a una» (más bolas a una sin cantar), el gafe (racha seca más larga), el más pesado (más toques), el mejor en la quiniela, quien más contenido subió. Coste bajo (la TV ya tiene los datos) y cierra la partida con un momento social.

> **Estado (24/12/2026): implementado** (`src/lib/premios.ts`, `src/components/Premios.svelte`; ensayo en `#/premios`).
>
> | Premio | Regla | Mínimo |
> |---|---|---|
> | La fábrica de recuerdos | Más contenidos en la partida por nombre de quien los subió (sin distinguir mayúsculas, tildes ni espacios) | 2 |
> | El más pesado | Más toques a su personaje con la partida en marcha | 10 |
> | El gafe de la noche | Racha más larga de bolas seguidas sin que saliera un número de su cartón | 8 |
> | El eterno «a una» | Más bolas exactamente a un número del premio en juego (línea hasta que se da; después, bingo) sin llevárselo | 3 |
>
> Los empates se comparten, solo optan los cartones asignados y un premio que no llega al mínimo no se entrega. La entrega se inicia a mano («Entregar los premios» o la tecla →), para no pisar la celebración del bingo.

### 6.6 Tótem que evoluciona
El tótem gana un accesorio por cada acierto (15 etapas); al final cada tótem cuenta visualmente cómo le ha ido a su dueño.

### 6.7 La medianoche
Si la partida coincide con las 00:00: pausa automática programada (p. ej. 23:55) con pantalla «¡A por las uvas!» y reloj, y reanudación manual. **No** se recomienda reproducir campanadas propias: la gente seguirá las de la televisión, con un desfase que crearía confusión, y es habitual equivocarse con los cuartos. Si se juega antes o después, la idea se reduce a la cinemática de la bola 12.

### 6.8 Cartones impresos
Para que quien juega en papel tenga tótem: el organizador se lo asigna desde el panel de cartones, o el jugador lo elige desde cualquier móvil introduciendo su número de cartón. Así la grada no se queda incompleta.

## 7. Priorización

**Plan acordado (17/12/2026):**

| Fase | Contenido | Estado |
|---|---|---|
| 1 | Extracciones: bombo de aire con física, entradas que se alternan y cinemáticas de números especiales (§4) | Implementada |
| 2 | Tótems nuevos (catálogo por definir: no se usarán los actuales) con efectos mayores, asignación a cartón con un minitótem como marca, tótem evolutivo (§6.6) y reacciones flotantes (§6.4) | Reacciones y minitótem implementados; el resto, pendiente de definir los tótems |
| 3 | Premios de la partida (§6.5) | Implementada |

Fuera de este plan: quiniela, mal de ojo y la pausa de medianoche (la partida no coincidirá con las 00:00). La voz del presentador se decidirá más adelante (probablemente un clon de voz con ElevenLabs, que exige el consentimiento de la persona clonada: §3.2).

<details><summary>Priorización inicial (antes del plan acordado)</summary>

Esfuerzos orientativos, para 14 días con ensayo general el 29/12.

| Prioridad | Bloque | Depende de | Esfuerzo |
|---|---|---|---|
| 1 | Tiempo real (§2) | — | 1–1,5 días |
| 1 | Tótems: elección, estados en móvil y grada en TV (§5) | Tiempo real | 2 días + arte |
| 1 | «¡Canto!» desde el móvil (§6.1) | Tiempo real | 0,5 días |
| 2 | Presentador A + voz grabada + motor de frases (§3) | Grabación del amigo | 1,5 días + grabación |
| 2 | Cánticos con apodos y 5–10 cinemáticas especiales (§4) | Grabación | 1–2 días |
| 2 | Premios de la noche (§6.5) | Tiempo real | 0,5 días |
| 3 | Bombo físico con matter.js | — | 1–1,5 días |
| 3 | Quiniela, reacciones, mal de ojo | Tiempo real | 0,5 días cada una |
| Descartado para esta fecha | Personaje Rive, cabeza parlante con IA, agitar el móvil | — | — |

</details>

## 8. Herramientas de trabajo (skills) disponibles

- **`frontend-design`** (instalada): dirección estética e interfaz; útil al rediseñar la TV y el móvil.
- **`run`** (instalada): arrancar la aplicación y hacer capturas para verificar animaciones en navegador (Chromium y Playwright ya están en el entorno, y el proyecto tiene pruebas e2e).
- **`code-review` / `simplify`**: revisión del código nuevo antes del ensayo.
- No hay en el catálogo de la organización *skills* específicas de animación, audio o juegos (búsqueda realizada sin resultados).

## 9. Decisiones pendientes

| # | Decisión | Opciones | Recomendación |
|---|---|---|---|
| F1 | ¿Se añade tiempo real? | Sí / tótems estáticos | Sí: sin ello las ideas de tótem no son viables |
| F2 | Canales privados con RLS | Sí / públicos | Sí para `bombo:*` |
| F3 | Presentador | A, A+B, C, D | Resuelta: personaje propio de recortables; voz por decidir (probablemente ElevenLabs, con consentimiento) |
| F4 | ¿Lo sabe el amigo? | Colabora / sorpresa | Colaborar: la voz real es lo que más aporta y un clon exige su consentimiento |
| F5 | Uso de las bolas extraídas en el móvil | (a) estado, (b) aviso, (c) automarcado | (a), con (b) opcional |
| F6 | Catálogo de tótems | Tabla §5.1 | Se redefine en la fase 2 (no se usarán los actuales) |
| F7 | Hora de la partida respecto a las 00:00 | Antes / durante / después | Resuelta: no coincide con la medianoche; §6.7 se descarta y la bola 12 conserva su cinemática |

## 10. Riesgos

| Riesgo | Mitigación |
|---|---|
| Fatiga por repetición en 73 extracciones | Cinemáticas solo en números especiales; rotación de estilos |
| Efectos que tapan el audio de los clips | Prioridades de audio; durante `play`, solo animación |
| Saturación de Realtime | Enfriamiento de 8 s; móviles sin suscripción a `sala` |
| Wi-Fi de la casa con 30–40 móviles | El bombo no depende de la red; los móviles degradan a tótem neutro |
| Pantalla del móvil que se apaga | Wake Lock ya en uso; soportado en Safari iOS ≥ 18.4 en pestaña, no confirmado en app instalada en inicio ([caniuse](https://caniuse.com/wake-lock), [WebKit](https://bugs.webkit.org/show_bug.cgi?id=254545)) |
| Audio del presentador bloqueado | Ya cubierto por el gesto «¡Comenzar!»; precargar el *sprite* con el resto de medios |
| Derechos de imagen y voz del amigo | Consentimiento explícito; no publicar los recursos fuera del evento |

## Fuentes adicionales consultadas

- Jackbox: el móvil como mando en el navegador, sin instalar aplicación, como clave para eliminar fricción ([TechCrunch](https://techcrunch.com/?p=1983469), [Built In](https://builtin.com/articles/jackbox-games-design-party-pack)).
- Efecto *near miss*: aumenta la activación fisiológica, pero la evidencia de que aumente el juego es discutida ([revisión 2020](https://pubmed.ncbi.nlm.nih.gov/31522339/), [revisión sistemática](https://pmc.ncbi.nlm.nih.gov/articles/PMC5663799/)). Se aprovecha aquí solo como tensión compartida en la sala, no como mecánica de retención.
- howler.js: *audio sprites* y desbloqueo automático del audio en móvil ([npm](https://npmjs.com/package/howler)); alternativa: Web Audio directo ([MDN](https://developer.mozilla.org/en-US/docs/Games/Techniques/Audio_for_Web_Games)).

## Anexo A. Simulación de estados de tótem

Generador real de cartones (`src/lib/cards.ts`, series de 6), orden de bombo con aleatoriedad criptográfica, 2.000 partidas por fila, hasta el primer bingo. Las bolas de línea y bingo coinciden con la tabla de `docs/PLAN.md`, lo que valida el modelo.

| Jugadores | Línea (bola) | Bingo (bola) | Seco ≥8 | Seco ≥10 | Seco ≥12 | Seco ≥15 | En racha | Alguien a una de línea (bolas) | A una al cantarse la línea | A una / a dos al cantarse el bingo |
|---|---|---|---|---|---|---|---|---|---|---|
| 10 | 42,8 | 75,6 | 19,8 % | 12,8 % | 8,2 % | 4,1 % | 7,0 % | 16,9 de 41,8 | 3,3 | 2,2 / 2,5 |
| 20 | 38,1 | 72,7 | 19,6 % | 12,6 % | 8,0 % | 4,0 % | 6,9 % | 16,0 de 37,1 | 5,2 | 3,2 / 4,7 |
| 40 | 33,3 | 70,1 | 19,6 % | 12,6 % | 8,1 % | 4,0 % | 6,9 % | 14,5 de 32,3 | 7,0 | 4,5 / 8,1 |

Los porcentajes de «seco» y «en racha» son la fracción de bolas (por jugador) en la que el jugador está en ese estado.

```ts
// Ejecutar con: node --experimental-strip-types sim.ts <jugadores>
// (cards.ts y rng.ts copiados junto al script, con import './rng.ts')
import { generateCards } from './cards.ts';
import { shuffle, cryptoRng } from './rng.ts';
const P = Number(process.argv[2] ?? 20), GAMES = 2000;
const K = [8, 10, 12, 15];
const acc: any = { balls: 0, lineBall: 0, bingoBall: 0, dry: Object.fromEntries(K.map(k => [k, 0])), dryEp: Object.fromEntries(K.map(k => [k, 0])),
  hot: 0, lineOneAwayAtLine: 0, bingoOneAwayAtBingo: 0, ballsAnyLineOneAway: 0, avgLineOneAway: 0, lineBallsCount: 0,
  ballsAnyBingoOneAway: 0, bingoTwoAwayAtBingo: 0, maxConsecutiveLineOneAway: 0, firstLineOneAwayBall: 0 };
for (let g = 0; g < GAMES; g++) {
  const cards = generateCards(P, 'sim' + g + Math.random());
  const order = shuffle(Array.from({ length: 90 }, (_, i) => i + 1), cryptoRng());
  const rows = cards.map(c => c.grid.map(r => new Set(r.filter((x): x is number => x != null))));
  const all = rows.map(rs => new Set([...rs[0], ...rs[1], ...rs[2]]));
  const rowLeft = rows.map(rs => rs.map(r => r.size));
  const left = all.map(a => a.size);
  const miss = Array(P).fill(0); const last3: number[][] = cards.map(() => []);
  let line = false, firstOneAway = -1;
  for (let i = 0; i < 90; i++) {
    const b = order[i];
    for (let p = 0; p < P; p++) {
      const hit = all[p].has(b);
      if (hit) { left[p]--; rows[p].forEach((r, k) => { if (r.has(b)) rowLeft[p][k]--; }); miss[p] = 0; }
      else { miss[p]++; for (const k of K) if (miss[p] === k) acc.dryEp[k]++; }
      last3[p].push(hit ? 1 : 0); if (last3[p].length > 3) last3[p].shift();
      for (const k of K) if (miss[p] >= k) acc.dry[k]++;
      if (last3[p].reduce((a, x) => a + x, 0) >= 2) acc.hot++;
    }
    acc.balls++;
    const lineDone = rowLeft.some(rs => rs.some(x => x === 0));
    const bingoDone = left.some(x => x === 0);
    if (!line) {
      const oneAway = rowLeft.filter(rs => !rs.some(x => x === 0) && rs.some(x => x === 1)).length;
      if (!lineDone) { acc.lineBallsCount++; acc.avgLineOneAway += oneAway; if (oneAway) { acc.ballsAnyLineOneAway++; if (firstOneAway < 0) firstOneAway = i + 1; } }
      if (lineDone) {
        line = true; acc.lineBall += i + 1; acc.firstLineOneAwayBall += firstOneAway;
        // jugadores que estaban a una en la bola anterior (excluye ganadores)
        acc.lineOneAwayAtLine += rowLeft.filter(rs => !rs.some(x => x === 0) && rs.some(x => x === 1)).length;
      }
    } else if (!bingoDone && left.some(x => x === 1)) acc.ballsAnyBingoOneAway++;
    if (bingoDone) {
      acc.bingoBall += i + 1;
      acc.bingoOneAwayAtBingo += left.filter(x => x === 1).length;
      acc.bingoTwoAwayAtBingo += left.filter(x => x === 2).length;
      break;
    }
  }
}
const f = (x: number) => (x / GAMES).toFixed(2);
const pb = acc.balls * P;
console.log(`Jugadores ${P}: línea bola ${f(acc.lineBall)}, bingo bola ${f(acc.bingoBall)}`);
for (const k of K) console.log(`  seco>=${k}: ${(100*acc.dry[k]/pb).toFixed(1)}% del tiempo-jugador; media simultáneos ${(acc.dry[k]/acc.balls).toFixed(2)}; episodios por jugador y partida ${(acc.dryEp[k]/GAMES/P).toFixed(2)}`);
console.log(`  en racha (>=2 aciertos en las 3 últimas): ${(100*acc.hot/pb).toFixed(1)}% del tiempo-jugador`);
console.log(`  fase línea: 1ª vez que alguien está a una: bola ${f(acc.firstLineOneAwayBall)}; bolas con alguien a una: ${f(acc.ballsAnyLineOneAway)} de ${f(acc.lineBallsCount)}; media a una por bola ${(acc.avgLineOneAway/acc.lineBallsCount).toFixed(2)}; a una (sin ganar) al cantarse la línea ${f(acc.lineOneAwayAtLine)}`);
console.log(`  fase bingo: bolas con alguien a una de bingo: ${f(acc.ballsAnyBingoOneAway)}; al cantarse el bingo: a una ${f(acc.bingoOneAwayAtBingo)}, a dos ${f(acc.bingoTwoAwayAtBingo)}`);
```
