# Bingo multimedia de Nochevieja: estado del arte y plan de acción

Fecha del documento: 14/12/2026. Evento objetivo: 31/12/2026 (17 días).

## 0. Decisiones tomadas (14/12/2026, revisadas el 15/12/2026)

**Cambio de diseño del 15/12/2026:** se abandona el bingo por categorías. Ahora es un bingo numérico en el que cada número de bola corresponde a un elemento multimedia. Las filas D3, D4 y D5 de la tabla recogen la decisión vigente.

| Decisión | Resolución |
|---|---|
| D1 Modalidad | Presencial: una pantalla grande + jugadores en la sala |
| D2 Reproducción | Solo en la pantalla anfitrión |
| D3 Representación | **El cartón muestra números** (opción c). Cada elemento aprobado se asocia a un número de bola, **asignado al azar** al generar los cartones; el organizador puede reasignarlo (intercambio). Sin categorías. *(Antes: categorías en el cartón.)* |
| D4 Mecánica | Se canta primero el número (se marca); si la bola tiene contenido, se reproduce sin título («¿Sabes qué es?») y después se revela. Las bolas sin contenido se cantan solo con el número |
| D5 Formato | Bingo español de **90 bolas fijas**: cartón 3×9 con 15 números (5 por fila, columnas por decenas 1–9 … 80–90), premios línea y bingo. Cartones generados en **series de 6** que cubren del 1 al 90 sin repetir. *(Antes: 3×5 con 15 categorías.)* |
| D6 Soporte | Impreso y digital, con el mismo número de cartón |
| D7 Marcado | Manual; verificación por número en la pantalla anfitrión |
| D8, D11–D13 | Según recomendación |
| D9 Sorteo | Mixto: avance automático con pausa, salto y repetición |
| D10 Infraestructura | GitHub Pages + Supabase |
| D14 Frontend | Vite + Svelte 5 + TypeScript (recomendación, sin objeción) |
| D15 Estética | Festiva con animaciones (bombo, cuenta atrás, revelado, confeti); tema centralizado en `src/theme.css` para personalizarlo |

### Consecuencia de D3/D5: bingo de 90 bolas (vigente)

Formato del cartón español de 90 bolas: 3 filas × 9 columnas, 15 números (5 por fila), con la columna determinada por la decena (1–9, 10–19, …, 80–90). Fuentes: [laps4.com](https://www.laps4.com/preguntas-y-respuestas/como-se-juega-al-bingo-de-90-bolas), [yogonet.com](https://www.yogonet.com/latinoamerica/noticias/2026/05/19/108934-reglas-basicas-para-jugar-bingo), [newsinamerica.com](https://newsinamerica.com/pdcc/gente/tecnologia/2026/75-80-o-90-bolas-como-el-formato-del-bingo-cambia-la-probabilidad-y-el-ritmo-de-juego/).

Simulación propia: cartones del generador real (series de 6), bombo de 90 bolas y 2.000 partidas por fila.

| Jugadores | 1ª línea (bola) | P(empate línea) | Bingo (bola) | P(empate bingo) |
|---|---|---|---|---|
| 10 | 42,9 | 2,4 % | 75,7 (84 %) | 6,1 % |
| 20 | 37,9 | 4,8 % | 73,0 (81 %) | 9,6 % |
| 40 | 33,5 | 6,5 % | 70,0 (78 %) | 11,3 % |

Conclusiones:
- El número de cartones distintos ya no depende de cuánto contenido haya. Los empates bajan mucho respecto al modelo por categorías: un bingo con 20 jugadores empataba el 51 % de las veces con 20 categorías y ahora empata el 9,6 %.
- La duración depende de cuántas bolas tienen contenido. Una bola sin contenido dura la cuenta atrás, más unos 2 s de animación, más el tiempo configurado para las bolas sin contenido (4 s por defecto).
- Con más de 90 elementos aprobados no se pueden generar los cartones: el organizador debe rechazar el exceso.

### Modelo anterior por categorías (sustituido el 15/12/2026)

Cada bola es un elemento concreto; al revelarse, se marca **su categoría**. Una categoría puede tener varios elementos: la segunda vez que sale no marca nada nuevo. Simulación (cartón 3×5 con 15 categorías distintas, 20 jugadores, 3.000 partidas por fila):

| Categorías | Elementos/categoría | Bolas | 1ª línea | P(empate línea) | Bingo | P(empate bingo) |
|---|---|---|---|---|---|---|
| 15 | 1–3 | 30 | 9,6 | 33,7 % | 26,4 | **100 %** (todos los cartones iguales) |
| 20 | 1–3 | 40 | 11,9 | 25,9 % | 29,3 (73 %) | 50,9 % |
| 30 | 1–3 | 60 | 16,7 | 17,8 % | 40,7 (68 %) | 32,0 % |
| 40 | 1–3 | 80 | 21,4 | 13,9 % | 52,8 (66 %) | 23,2 % |
| 30 | 2–4 | 90 | 17,0 | 17,5 % | 44,6 (50 %) | 33,0 % |

Conclusiones aplicadas: mínimo técnico 15 categorías con contenido aprobado, aviso por debajo de 30; los empates dependen del número de categorías, no de elementos; con más elementos por categoría el bingo llega antes en proporción, pero la partida es más larga.

## 1. Objetivo

Aplicación web en la que uno o varios usuarios suben elementos (vídeo, imagen, audio o texto). La aplicación:

1. Genera cartones de bingo a partir de esos elementos.
2. Simula el bombo: extrae los elementos en orden aleatorio y los reproduce en pantalla.
3. Permite comprobar línea / bingo.

## 2. Estado del arte

### 2.1 Productos existentes

| Producto | Qué cubre | Qué no cubre |
|---|---|---|
| [puzzel.org – Bingo](https://puzzel.org/bingo/build) | Contenido mixto texto + imagen + audio; tamaño de rejilla configurable; exige al menos filas×columnas elementos | Sin vídeo; servicio alojado; sin subida colaborativa |
| [Bingo Card Creator](https://www.bingocardcreator.com/) | Cartones con imágenes, *caller* integrado, salas online con invitación y reclamación de bingo ([doc](https://www.bingocardcreator.com/support/join-and-play-an-online-bingo-game/)) | Sin vídeo/audio como elemento del bombo; requiere cuenta |
| [Bingo Baker](https://BingoBaker.com/about) | Cartones con imágenes | Límite de 30 imágenes/24 h en la versión gratuita |
| myfreebingocards ([virtual](https://myfreebingocards.com/virtual-bingo)) | Imágenes en casillas, hoja de llamadas, cartones virtuales | Sin vídeo/audio |
| Music bingo ([SpeedQuizzing](https://www.speedquizzing.com/?p=18135), [Hitmix](https://hitmixbingo.helpscoutdocs.com/article/76-creating-digital-and-printed-bingo-cards)) | Bombo de clips de audio (mín. 24 ficheros en SpeedQuizzing), cartones impresos y digitales simultáneos | Solo audio; comerciales |
| Bingo Caller Pro / BingoBongo / Tap Bingo ([ref](https://alternativeto.net/software/bingo-caller-pro/about)) | Patrón "pantalla anfitrión + móviles de jugadores" con QR o código de sala; verificación por ID de cartón de 5 caracteres | Solo números |
| Proyectos open source ([BingoCardMaker](https://bingocardmaker.sourceforge.net/), [superbowlbingo](https://awesome.ecosyste.ms/projects/github.com%2Fcbuntain%2Fsuperbowlbingo), [smelendez/bingo](https://www.github.com/smelendez/bingo), [cmdwm/bingo](https://github.com/cmdwm/bingo)) | Generación de cartones con imágenes; sitios estáticos desplegables en GitHub Pages | Ninguno combina subida colaborativa + vídeo/audio + bombo |

**Conclusión:** no se ha localizado ninguna solución que combine subida colaborativa, los cuatro tipos de medio (en particular vídeo) y bombo reproducido. Está justificado construirla. puzzel.org queda como plan de contingencia (sin vídeo).

Patrones reutilizables identificados:
- **Pantalla anfitrión + dispositivos de jugadores**, unión por QR/código de sala.
- **Verificación por ID de cartón**: el anfitrión introduce el ID y el sistema comprueba contra lo extraído, sin revisar móviles.
- **Generación con semilla**: cada cartón se deriva de una semilla registrada, lo que permite regenerarlo y auditarlo ([patente US 6132312](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/6132312)); unicidad comprobada por hash del cartón completo ([CodeProject](https://www.codeproject.com/Articles/5354533/Bingo-Game-Suite-Part-1)).
- **Hoja de llamadas** impresa para el anfitrión y cartones nuevos en cada ronda.

### 2.2 Dinámica del juego: simulación propia

Se simularon 2.000–3.000 partidas por configuración (bombo sin reposición, cartones aleatorios). "Empate" = más de un ganador en la misma extracción. Script: reproducible, ver anexo A.

**5×5 con casilla libre central (24 elementos por cartón), línea = fila, columna o diagonal**

| Elementos (N) | Jugadores | Extracciones hasta 1ª línea | P(empate línea) | Extracciones hasta bingo | P(empate bingo) |
|---|---|---|---|---|---|
| 30 | 20 | 9,9 (33 %) | 22,6 % | 28,4 (95 %) | 56,3 % |
| 40 | 20 | 12,6 (32 %) | 14,1 % | 36,8 (92 %) | 38,8 % |
| 50 | 20 | 15,4 (31 %) | 13,3 % | 45,4 (91 %) | 28,8 % |
| 75 | 20 | 22,1 (30 %) | 8,2 % | 66,9 (89 %) | 18,4 % |

**4×4 sin casilla libre (16 elementos por cartón)**

| N | Jugadores | 1ª línea | P(empate línea) | Bingo | P(empate bingo) |
|---|---|---|---|---|---|
| 20 | 20 | 6,6 (33 %) | 32,3 % | 18,5 (92 %) | 60,0 % |
| 30 | 20 | 9,0 (30 %) | 20,0 % | 26,2 (87 %) | 33,3 % |
| 40 | 20 | 11,4 (29 %) | 16,0 % | 34,2 (85 %) | 24,9 % |

**3×5 estilo español simplificado (15 elementos, línea = fila completa)**

| N | Jugadores | 1ª línea | P(empate línea) | Bingo | P(empate bingo) |
|---|---|---|---|---|---|
| 40 | 20 | 18,0 (45 %) | 13,2 % | 33,7 (84 %) | 24,1 % |
| 60 | 20 | 25,9 (43 %) | 8,0 % | 49,4 (82 %) | 14,8 % |

Consecuencias directas para el diseño:
1. **El bingo completo exige extraer el 80–95 % de los elementos.** Con medios de duración no trivial, la duración de la partida la fija N × duración media por elemento. Ejemplo: 50 elementos × 20 s ≈ 15–17 min hasta bingo (sin contar pausas). Esto obliga a limitar la duración de los clips.
2. **Los empates son frecuentes** (10–60 % según configuración). Hay que definir una regla de desempate antes de jugar.
3. **Con pocos elementos los cartones se parecen mucho entre sí.** Recomendación: N ≥ 2× casillas por cartón (≥ 48 para 5×5; ≥ 30 para 3×5).

### 2.3 Infraestructura: hallazgos verificados

| Opción | Datos relevantes | Fuente |
|---|---|---|
| GitHub Pages | Solo estático; ~1 GB de sitio publicado, límite blando de 100 GB/mes de ancho de banda | [GitHub Docs](https://docs.github.com/pages/getting-started-with-github-pages/github-pages-limits) |
| Supabase (Free) | 1 GB de almacenamiento, 5 GB de egress/mes, **50 MB máx. por fichero**, subidas reanudables (TUS); Realtime: 200 conexiones concurrentes, 100 msg/s, 2 M msg/mes; **el proyecto se pausa tras 1 semana de inactividad** | [file limits](https://supabase.com/docs/guides/storage/uploads/file-limits), [Realtime limits](https://supabase.com/docs/guides/realtime/limits), [pricing](https://supabase.com/docs/guides/realtime/pricing) |
| Firebase | Desde el 03/02/2026 Cloud Storage **requiere plan Blaze** (tarjeta, sin tope de gasto duro); en Spark las llamadas devuelven 402/403 | [Firebase FAQ](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024) |
| Cloudflare R2 | 10 GB-mes gratis, **egress gratuito**; subida desde navegador con URL prefirmada PUT (requiere CORS; no admite POST de formulario; el Content-Type debe coincidir con el firmado) | [R2](https://www.cloudflare.com/en-gb/developer-platform/products/r2/), [presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/) |

### 2.4 Reproducción en navegador (política de autoplay)

- Chrome permite autoplay con sonido solo tras interacción del usuario con el dominio; muted siempre. Safari exige gesto del usuario para reproducir con sonido. En Android, `<audio>` no se autorreproduce. ([Chrome](https://developer.chrome.com/blog/autoplay), [Bitmovin](https://bitmovin.com/autoplay-policies-safari-14-chrome-64/))
- Implicación: la pantalla del bombo necesita un botón inicial "Comenzar partida" (gesto) y, preferiblemente, Chrome/Edge en el equipo anfitrión. En iOS, `playsinline` en `<video>`.

### 2.5 Procesado de medios en cliente

- WebCodecs (+ [Mediabunny](https://docsearch.algolia.com/mcp/docs/repo/vanilagy/mediabunny)) es varias veces más rápido que ffmpeg.wasm según benchmarks de terceros ([Remotion](https://awesome.ecosyste.ms/projects/github.com%2Fremotion-dev%2Fwebcodecs-benchmark), con sesgo de proveedor); ffmpeg.wasm cubre más formatos pero tiene problemas de memoria con ficheros grandes ([dev.to](https://dev.to/xzmhxdxh/how-i-built-a-100-local-video-compressor-in-the-browser-with-ffmpegwasm-and-what-breaks-1an3)).
- Relevante porque el límite de 50 MB de Supabase Free y el egress de 5 GB hacen recomendable recortar/comprimir en cliente.

## 3. Decisiones a tomar

Cada decisión indica opciones, recomendación y su impacto. Las marcadas con ★ bloquean el diseño y deben cerrarse primero.

### D1 ★ Modalidad del evento
- a) Presencial: una pantalla grande (TV/proyector) + jugadores en la sala.
- b) Remota (videollamada).
- c) Híbrida.
- **Recomendación: (a).** Simplifica sonido, sincronización y consumo de datos.

### D2 ★ Dónde se reproducen los medios
- a) Solo en la pantalla anfitrión; los móviles muestran únicamente el cartón.
- b) También en cada móvil.
- **Recomendación: (a).** Con (b) el egress se multiplica por el número de jugadores: 50 elementos × 10 MB × 40 móviles ≈ 20 GB, 4× el egress gratuito de Supabase.

### D3 ★ Cómo se representa un elemento en el cartón
Un vídeo o audio no cabe en una casilla; hace falta una representación:
- a) Título textual obligatorio para cada elemento (lo escribe quien sube).
- b) Miniatura (fotograma del vídeo / la propia imagen) + título corto.
- c) Solo número (el cartón es numérico y el medio "es" el número).
- **Recomendación: (b) para imagen/vídeo, (a) para audio y texto.**

### D4 ★ Mecánica: azar puro o adivinanza
- a) Azar: al reproducir se muestra también el título; los jugadores solo marcan.
- b) Adivinanza: se reproduce sin título (p. ej. "¿quién sale en este vídeo?", "¿qué canción es?"); se revela al final del clip.
- **Recomendación: (b) con revelado automático tras N segundos.** Aporta el componente de juego sin complicar la validación (el sistema sigue sabiendo qué elemento salió).

### D5 ★ Formato del cartón y premios
- a) 5×5 con casilla libre (formato EE. UU., 75 bolas).
- b) 3×5 estilo español (líneas = filas; premios "línea" y "bingo").
- c) 4×4.
- **Recomendación: (b)** por convención local y porque requiere menos elementos (≥ 30–40). Ver tablas en §2.2.
- Premios: línea + bingo. Opcional: patrones especiales (esquinas, X).

### D6 ★ Soporte del cartón
- a) Impreso (PDF A4, varios cartones por hoja, con ID y QR).
- b) Digital en el móvil.
- c) Ambos (el mismo ID sirve en los dos).
- **Recomendación: (c).** Con generación determinista por semilla (D8) ambos soportes son el mismo cartón sin coste adicional.

### D7 Marcado y verificación
- a) Marcado manual por el jugador; el anfitrión verifica introduciendo el ID del cartón.
- b) Marcado automático en el móvil (requiere tiempo real).
- **Recomendación: (a) en MVP**, con marcado táctil en el cartón digital. Patrón ya usado por Bingo Caller Pro.
- Regla de empates (obligatoria, §2.2): premio compartido / desempate por elemento extra / primero en cantar.

### D8 Generación de cartones
- Cartón = f(semilla de partida, ID de cartón). Selección aleatoria sin repetición dentro del cartón, rechazo de duplicados por hash del cartón completo.
- Restricción: N ≥ casillas por cartón (mínimo), N ≥ 2× casillas (recomendado).
- Opcional: equilibrar la frecuencia de aparición de cada elemento entre cartones.
- Al cambiar el conjunto de elementos, los cartones se invalidan: **congelar el contenido antes de generar**.

### D9 Sorteo (bombo)
- Orden aleatorio sin reposición, semilla registrada (auditable y reproducible).
- Avance: manual (botón "Siguiente") / automático temporizado / mixto.
- **Recomendación: mixto**: avance automático al terminar el clip con posibilidad de pausar y repetir.
- Historial visible de elementos ya extraídos.

### D10 ★ Infraestructura
| Opción | Ventajas | Inconvenientes |
|---|---|---|
| A. Estático puro (GitHub Pages) con medios en el repo, añadidos por el administrador | Coste 0, máxima simplicidad, funciona sin servicios externos | No cumple "distintos usuarios suben" salvo que envíen los ficheros al administrador |
| B. GitHub Pages + Supabase (Storage + Postgres + Auth) | Un solo proveedor para ficheros, datos y tiempo real; SDK maduro; sin tarjeta | 50 MB/fichero, 5 GB egress; pausa por inactividad (hay que mantenerlo activo o reactivarlo antes del 31/12) |
| C. Cloudflare Pages + R2 + Workers + D1 | 10 GB y egress gratis; sin pausa | Más desarrollo (firmar URLs en un Worker, CORS, D1) |
| D. Firebase | SDK conocido | Storage exige plan Blaze con tarjeta y sin tope de gasto |

**Recomendación: B** para el plazo disponible, con descarga previa de todos los medios a la pantalla anfitrión (D12) para no depender del egress ni de la wifi durante la partida. **C** si se prevé superar 1 GB o reutilizar la aplicación en eventos futuros.

### D11 Subida y moderación de contenido
- Acceso de subida: enlace con código de evento (sin cuentas) / login con enlace mágico.
- Moderación: los elementos entran como "pendientes" y el administrador los aprueba antes de entrar al bombo. **Recomendado.**
- Límites: tipos admitidos (jpg/png/webp, mp4/webm, mp3/m4a/ogg, texto ≤ 140 caracteres), tamaño ≤ 50 MB, duración ≤ 15–20 s (justificado en §2.2).
- Procesado en cliente: redimensionado de imágenes; recorte de clip (inicio/fin) — **recorte sin recompresión en MVP** (guardar marcas `start`/`end` y reproducir ese tramo), compresión con WebCodecs solo si hace falta.
- Formatos de vídeo: los móviles iPhone graban HEVC/MOV; reproducción en Chrome de escritorio no está garantizada → decidir si se transcodifica en cliente o se pide MP4/H.264.
- Antiabuso: código de evento + límite de subidas por usuario.

### D12 Robustez el día del evento
- Precarga de todos los medios en la pantalla anfitrión (Cache API / Service Worker) antes de empezar.
- Modo sin conexión de la pantalla anfitrión una vez precargado.
- Ensayo general completo con contenido real (fecha propuesta en §4).
- Plan B: exportar hoja de llamadas + PDF de cartones + carpeta de medios.

### D13 Privacidad y derechos
- Contenido personal de invitados: bucket **privado**, URLs firmadas, borrado tras el evento.
- Música con derechos: uso en fiesta privada; no publicar el bucket.
- Aviso breve en la página de subida sobre uso y borrado de los datos.

### D14 Tecnología de frontend
- Vite + framework ligero (Svelte o Preact) o JavaScript sin framework.
- PDF: CSS de impresión (`@media print`) o pdf-lib/jsPDF. QR: librería `qrcode`.
- **Recomendación:** Vite + Svelte; PDF por CSS de impresión (menos dependencias, el navegador ya genera PDF).

### D15 Aspecto y experiencia
- Estética Nochevieja, pantalla completa en el bombo, animación de extracción, cuenta atrás.
- Español como único idioma.
- Pantallas: Subida · Administración (moderación, congelar, generar cartones, imprimir) · Bombo (anfitrión) · Cartón (jugador) · Verificación.

## 4. Plan de acción propuesto

| Fase | Fechas | Entregable |
|---|---|---|
| 0. Cierre de decisiones ★ | 14–15/12 | Respuestas a D1–D6 y D10 |
| 1. Esqueleto | 15–16/12 | Repo con Vite, despliegue en GitHub Pages, proyecto Supabase, esquema de datos (`events`, `items`, `cards`, `draws`) |
| 2. Subida y moderación | 16–18/12 | Página de subida (código de evento, validación de tipo/tamaño/duración, recorte), panel de aprobación |
| 3. Cartones | 18–20/12 | Generador determinista con semilla, vista digital con marcado, PDF imprimible con ID + QR |
| 4. Bombo | 20–22/12 | Pantalla de sorteo con reproducción, revelado, historial, precarga; verificación por ID |
| 5. Pruebas | 23–26/12 | Pruebas en Chrome/Safari/Android/iOS, ficheros HEVC, partida completa cronometrada |
| 6. Recogida de contenido | 22–28/12 | Invitados suben contenido; moderación |
| 7. Ensayo general y congelación | 29/12 | Contenido congelado, cartones generados e impresos, precarga verificada, plan B exportado |
| Evento | 31/12 | — |

Supabase Free pausa el proyecto tras 1 semana sin actividad: la actividad de las fases 2–7 lo evita, pero se comprobará el 30/12.

## 5. Riesgos principales

| Riesgo | Mitigación |
|---|---|
| Partida demasiado larga | Límite de duración por clip; N ajustado según §2.2; premio de línea a mitad de partida |
| Empates frecuentes | Regla de desempate decidida y comunicada antes de jugar |
| Vídeos de iPhone no reproducibles | Validación de formato al subir; transcodificación o petición de MP4 |
| Fallo de red en la fiesta | Precarga completa + modo sin conexión + plan B |
| Bloqueo de autoplay | Botón "Comenzar" y Chrome/Edge en la pantalla anfitrión |
| Pausa/cuotas del plan gratuito | Comprobación previa; medios reproducidos solo en la pantalla anfitrión |
| Poco contenido aportado | Mínimo calculado (≥ 30–40) y contenido de relleno preparado por el organizador |

## Anexo A. Script de simulación

Modelo: N elementos, K cartones aleatorios sin repetición interna, bombo sin reposición; se mide la primera extracción en la que algún cartón completa una línea / el cartón completo y si hay más de un ganador en esa extracción. 2.000 partidas por configuración (3.000 en 3×5).

```python
import random, statistics as st

def lines(n):
    L = [[r*n+c for c in range(n)] for r in range(n)] + [[r*n+c for r in range(n)] for c in range(n)]
    return L + [[i*n+i for i in range(n)], [i*n+(n-1-i) for i in range(n)]]

def sim(N, K, n, free, trials=2000):
    cells = n*n - (1 if free else 0); L = lines(n); ctr = (n*n)//2
    fl, tl, ff, tf = [], [], [], []
    for _ in range(trials):
        cards = []
        for _ in range(K):
            items = random.sample(range(N), cells)
            if free: items.insert(ctr, None)
            cards.append(items)
        order = random.sample(range(N), N); pos = {x: i for i, x in enumerate(order)}
        lt, ft = [], []
        for cd in cards:
            t = [-1 if x is None else pos[x] for x in cd]
            lt.append(min(max(t[i] for i in l) for l in L)); ft.append(max(t))
        m = min(lt); fl.append(m+1); tl.append(lt.count(m) > 1)
        m = min(ft); ff.append(m+1); tf.append(ft.count(m) > 1)
    return st.mean(fl), sum(tl)/trials, st.mean(ff), sum(tf)/trials
```

Para 3×5 se sustituyen las líneas por las tres filas de 5 casillas.
