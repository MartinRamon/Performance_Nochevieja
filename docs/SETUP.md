# Puesta en marcha y guía del evento

## 1. Probar sin configurar nada (modo demo)

Sin variables de Supabase la aplicación funciona en **modo demo**: todo se guarda en el navegador (IndexedDB) y solo sirve en un único dispositivo. Útil para ensayar el flujo completo.

```bash
npm install
npm run dev
```

Abrir la URL que indica Vite y entrar en «Organizador».

## 2. Supabase (backend real)

1. Crear un proyecto gratuito en supabase.com (región UE).
2. **SQL Editor › New query**: pegar el contenido de [`supabase/schema.sql`](../supabase/schema.sql) y ejecutar. Crea tablas, reglas RLS, funciones, el bucket privado `media` (50 MB por fichero) y los permisos de los canales en tiempo real.
3. **Authentication › Sign In / Providers**: activar **«Allow anonymous sign-ins»**. Los invitados suben contenido y los móviles se conectan al bombo con una sesión anónima, sin registrarse.
4. **Realtime › Settings**: desactivar **«Allow public access»** (recomendado). La aplicación solo usa canales privados; con la opción desactivada el proyecto no admite canales públicos.
5. **Authentication › Users › Add user**: crear el usuario organizador con correo y contraseña (marcar *Auto Confirm User*).
6. En el SQL Editor, darle permisos de administrador:
   ```sql
   insert into public.admins (email) values ('correo-del-organizador@ejemplo.com');
   ```
7. **Project Settings › API**: copiar la *Project URL* y la clave pública (*anon* / *publishable*). Esta clave es pública por diseño; la seguridad la aplican las reglas RLS del esquema.

Desarrollo local contra Supabase: copiar `.env.example` a `.env.local` y rellenar los valores.

### Límites del plan gratuito a tener en cuenta

| Límite | Valor | Implicación |
|---|---|---|
| Tamaño por fichero | 50 MB | La página de subida lo comprueba antes de subir |
| Almacenamiento | 1 GB | ~50–100 vídeos cortos |
| Transferencia | 5 GB/mes | Los medios solo se descargan en la pantalla del bombo (y quedan en caché); los móviles no descargan medios |
| Inactividad | El proyecto se pausa tras 1 semana sin uso | Entrar en el panel unos días antes del evento |
| Inicios de sesión anónimos | 30 por hora y por IP (por defecto) | Cada móvil abre una sesión (se conserva en el navegador). No hace falta estar en la misma red que el bombo, pero los móviles que salen a internet por la misma IP (p. ej. la wifi de la casa) comparten el límite: por precaución, **subirlo en Authentication › Rate Limits** (p. ej. a 100) antes del evento. Si se alcanza, el móvil funciona igual pero sin directo |
| Tiempo real | 200 conexiones, 100 mensajes/s, 2 M mensajes/mes | Consumo estimado: < 40.000 mensajes por partida de 1 h con 30 jugadores ([cálculo](IDEAS_FRONTEND.md#23-consumo-frente-a-los-límites-del-plan-gratuito)) |

## 3. Publicación en GitHub Pages

1. **Settings › Pages › Build and deployment › Source: GitHub Actions**.
2. **Settings › Secrets and variables › Actions › Variables**: crear `SUPABASE_URL` y `SUPABASE_ANON_KEY`.
3. Integrar en `main`: el flujo [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) ejecuta las pruebas, compila y publica. También se puede lanzar a mano desde la pestaña *Actions*.

La aplicación usa rutas con `#`, por lo que funciona en `https://<usuario>.github.io/<repositorio>/` sin configuración adicional.

## 4. Flujo de uso

| Paso | Dónde | Qué hacer |
|---|---|---|
| 1 | Organizador › Nuevo evento | Nombre e identificador |
| 2 | Configuración | Compartir el enlace/QR de subida (incluye el código). Ajustar tiempos (incluido el de las bolas sin contenido) |
| 3 | Invitados | Suben foto/vídeo/audio/texto con un título corto y, si procede, el recorte del clip. O buscan una canción en Deezer y eligen los 20 s que sonarán ([detalles](#canciones-de-deezer)) |
| 4 | Moderación | **En el equipo que hará de pantalla del bombo**: aprobar, rechazar, corregir el título. Lo marcado «No reproducible aquí» no se verá en la partida. Máximo 90 aprobados (uno por bola) |
| 5 | Cartones | Generar: crea los cartones y reparte al azar los números 1–90 entre lo aprobado (las bolas restantes se cantan solo con el número). La recogida sigue abierta: lo que se apruebe después recibe un número libre al azar. Reservar e imprimir rangos (6 por hoja; empezar en 1, 7, 13… imprime series completas). Compartir el QR de cartones digitales. En «Asignaciones», dar un tótem a cada cartón impreso que se reparta (los jugadores con móvil lo eligen al pedir el cartón) |
| 6 | Moderación (opcional) | Cambiar el número de bola de un elemento: si el número lo tenía otro, se intercambian |
| 7 | Partida | Abrir la pantalla del bombo en el equipo de la TV |

### Canciones de Deezer

En la página de subida, «Canción» busca en el catálogo de Deezer, sin cuenta ni clave. El invitado escucha, elige el tramo (deslizador, «Desde el principio» o «Aleatorio») y envía. La pestaña aparece solo cuando la base de datos tiene la versión actual de `supabase/schema.sql`.

- **Fragmento de 30 s:** Deezer ofrece solo ese fragmento de cada canción y lo elige él; «Desde el principio» es el principio del fragmento. Para otro momento de la canción, subir el audio como fichero.
- **Necesitan internet durante la partida.** Los enlaces caducan a los 15 minutos y no se permite guardar copias, así que el bombo pide uno nuevo en la cuenta atrás de cada bola. Si no hay red o la canción se corta, en unos 6 s pasa al revelado con el número y el título, y la partida sigue.
- **Sin pistas:** mientras suena no se ven título, artista ni portada. Al revelar salen la portada y el título del invitado; si ese título no dice qué canción es, se añade debajo.
- **Condiciones de uso** ([términos](https://developers.deezer.com/termsofuse), consultados el 24/12/2026): exigen uso privado y no comercial y mostrar el logotipo (visible en la subida, la moderación y el bombo). También piden aprobar cada aplicación, usar el reproductor de Deezer y no combinar la música con imágenes, y esto **no se cumple estrictamente**. Usarlo solo en una fiesta privada y gratuita; con entradas o en un local público, subir ficheros.

Prueba contra el Deezer real (avisa si su API cambia): `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npm run build && REAL=1 node e2e/canciones.cjs`.

### Tiempo real

La pantalla del bombo publica el estado de la partida (bolas extraídas, ganadores) en el canal privado `bombo:<evento>` y los móviles lo reciben; los móviles avisan a la pantalla por `sala:<evento>` (al pulsar «¡LÍNEA!/¡BINGO!» aparece un aviso con el número de cartón y el nombre). Es opcional: si falla, la partida sigue igual y los jugadores marcan a mano. El icono 📡 del bombo y la línea «Conectado al bombo» del móvil indican si está activo.

Con el tiempo real activo:

- **Canto:** con la partida en marcha, el aviso de «¡LÍNEA!/¡BINGO!» pausa el bombo y abre la comprobación con ese cartón. Si ya había una comprobación abierta, no la cambia: solo aparece el aviso. Al cerrarla, la partida se reanuda.
- **Personajes (tótems):** cada jugador digital elige el suyo al pedir el cartón (y puede cambiarlo desde el mismo móvil); los impresos se asignan en *Cartones › Asignaciones*. Todos los cartones asignados salen como personajes con su nombre en un mostrador al pie del escenario, en orden de cartón (una fila hasta 12; con más, dos al tresbolillo). Su estado lo calcula la pantalla del bombo con las bolas que han salido, también sin red: con llamas si va en racha, echando humo, congelado en un bloque de hielo o con telarañas si llevan 8, 10 o 15 bolas sin salirle ninguno, y con un foco encima si está a una (el contador «A una» lo resume arriba). Al salir una bola, dan un saltito los que la llevan. Mientras se reproduce un contenido, la fila se agacha y solo asoman las cabezas. Los cartones nuevos aparecen en unos 20 s.
- **Marca del cartón:** en el móvil, cada número marcado se sella con el tótem del jugador (si lo cambia, cambian también las marcas), y así sale en *Comprobar cartón*. Quien no tiene tótem conserva la marca rosa. Es el mismo dibujo que el personaje (`Personaje.svelte`, opción `mini`): un tótem nuevo solo necesita ahí su recorte (`caja`).
- **Reacciones:** cuando se revela un contenido, los móviles con cartón pueden lanzar cinco emojis que suben por el lateral de la TV. Se cierran al salir la bola siguiente. Necesitan el directo (📡); sin él, los botones quedan apagados y la partida sigue igual.
- **Premios del final:** al terminar la partida aparece «Entregar los premios» (o la tecla →): cuatro premios de broma que calcula la TV. Los nombres salen de los cartones y de las subidas, así que conviene que los invitados pongan el suyo; un cartón impreso sin nombre sale por su número. Se pueden ver antes en *Partida › Ensayar premios y reacciones*. Los toques se guardan con la partida en el navegador de la TV: «Reiniciar partida» los pone a cero.
- **Toques:** al tocar su personaje en el móvil, reacciona al momento en el móvil y en la pantalla con su gesto propio (el gato saluda, el cava descorcha, la campana repica…). Sin espera para el jugador: el móvil agrupa los toques y envía como mucho uno por segundo con el número de toques; con 3 o más seguidos la reacción es mayor. Si muchos móviles tocan a la vez, la pantalla pide que el intervalo pase a 2 o 3 s para no superar los 100 mensajes por segundo del plan gratuito de Supabase (superarlo desconecta a los clientes hasta que baja). Probado hasta 40 personajes en 1920×1080.

Comprobación contra el proyecto real, tras ejecutar el esquema (URL y clave pública de *Project Settings › API*):

```bash
SUPABASE_URL=https://xxxx.supabase.co SUPABASE_KEY=clave-publica node e2e/live-realtime.cjs
```

Añadiendo `ADMIN_EMAIL=... ADMIN_PASSWORD=...` en la misma línea prueba también la entrega entre la pantalla y el móvil.

### Actualizar una base de datos existente

Volver a ejecutar `supabase/schema.sql` completo en el SQL Editor: es re‑ejecutable y conserva eventos, contenido y cartones. La versión con tiempo real añade el tótem y una clave privada a cada cartón y cambia lo que devuelve `claim_card` (número y clave): **ejecutar el esquema y publicar la nueva versión de la web a la vez**, porque la web anterior no entiende la nueva respuesta al pedir cartón.

La versión con canciones de Deezer añade la columna `deezer_id` a los elementos. Aquí el orden no importa: la web nueva oculta la pestaña «Canción» hasta que se ejecuta el esquema, y la web anterior sigue funcionando con el esquema nuevo.

### Actualizar una base de datos creada con la versión por categorías

Volver a ejecutar `supabase/schema.sql` completo en el SQL Editor. El script migra la base de datos: **borra la tabla de categorías** y la columna de categoría de cada elemento, añade el número de bola y actualiza las funciones. El contenido subido se conserva. Los cartones generados antes de la migración dejan de ser válidos: en cada evento, «Deshacer cartones» y volver a generarlos.

## 5. Lista de comprobación del día del evento

- [ ] Equipo de la TV con **Chrome o Edge**, sonido probado, en pantalla completa (tecla `F`).
- [ ] Moderación revisada en ese mismo equipo (vídeos HEVC de iPhone: solo se reproducen si el equipo tiene decodificador por hardware).
- [ ] Abrir el bombo con antelación y esperar a que termine la precarga: después la partida funciona aunque falle la red (salvo las canciones de Deezer, que saldrían sin sonido).
- [ ] Con canciones de Deezer: comprobar en el equipo de la TV que suenan (Moderación › ▶) y que la portada del bombo no avisa de «Sin conexión con Deezer».
- [ ] Cartones impresos (cartones reservados como impresos no se asignan a móviles).
- [ ] QR de cartones digitales visible para quien juegue con el móvil.
- [ ] Regla de empates acordada (simulación con 20 jugadores: ~5 % de líneas y ~10 % de bingos con empate; la pantalla de comprobación admite dar por buenos varios cartones).

Presentador: sale por defecto en el bombo, a la izquierda de la fila de personajes; anuncia las bolas señalándolas, comenta cantos, líneas, bingo y falsas alarmas (mirando y acercándose a quien canta), y durante vídeos, audios y textos se aparta agachado y calla. En `#/presentador` hay un escenario de ensayo con una partida simulada para ver todo su comportamiento. Su cabeza (dibujada o foto recortada), traje y voz se configuran en `#/presentador` («Configurar presentador» en Partida) y se guardan **en ese navegador**: hazlo en el equipo de la TV. Para ocultarlo, abre el bombo con `?presentador=0` («Bombo sin presentador»). Con voz del navegador conviene elegir una voz «local» (en Windows, Microsoft Helena o Pablo): las voces «en red» de Chrome no informan de las palabras y la boca va peor sincronizada.

Extracciones: el bombo es una esfera de aire con física; la bola sorteada (ya decidida al empezar la partida) se ilumina, sube por el tubo y llega al centro con un estilo que se alterna. Los números 12, 15, 22, 26, 27, 31, 69 y 90 tienen su propia escena. Si la bola tiene contenido, después gira y enseña lo que lleva dentro durante 1,3 s, con el número en una insignia: la imagen de la foto o del vídeo, un vinilo si es una canción o un audio (nunca la portada, que es la respuesta) o unas comillas si es un texto; la imagen crece desde la bola hasta llenar la pantalla. Para verlas sin jugar, «Ensayar extracciones» en Partida (`#/extracciones`).

Atajos en el bombo: `Espacio` pausa · `→` siguiente · `R` repetir · `V` comprobar cartón · `F` pantalla completa.

## 6. Limitaciones conocidas

- Los jugadores marcan a mano; el tiempo real no marca por ellos. Al cantar, el móvil muestra su número a pantalla completa y avisa a la pantalla del bombo; el organizador comprueba el cartón en el bombo.
- Los avisos de los móviles no llevan firma: un jugador malintencionado podría enviar un aviso con otro número de cartón. No afecta a la comprobación, que se hace siempre en el bombo.
- El estado de la partida vive en el navegador del bombo: no cambiar de equipo a mitad de partida.
- No hay transcodificación de vídeo: un vídeo que el equipo del bombo no pueda reproducir se muestra con su miniatura y título.
- Un jugador puede abrir otro número de cartón cambiando la URL; la comprobación muestra a quién se asignó cada cartón digital.
- Los cartones impresos aparecen en la grada como «nº N»: el panel aún no permite poner nombre a un cartón impreso. El tótem de un cartón digital solo se puede cambiar desde el móvil que lo pidió (o desde el panel).
- Las reacciones son solo visuales; el sonido llegará con el diseño de audio del presentador.
