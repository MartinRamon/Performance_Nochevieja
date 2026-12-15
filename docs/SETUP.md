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
2. **SQL Editor › New query**: pegar el contenido de [`supabase/schema.sql`](../supabase/schema.sql) y ejecutar. Crea tablas, reglas RLS, funciones y el bucket privado `media` (50 MB por fichero).
3. **Authentication › Sign In / Providers**: activar **«Allow anonymous sign-ins»**. Los invitados suben contenido con una sesión anónima, sin registrarse.
4. **Authentication › Users › Add user**: crear el usuario organizador con correo y contraseña (marcar *Auto Confirm User*).
5. En el SQL Editor, darle permisos de administrador:
   ```sql
   insert into public.admins (email) values ('correo-del-organizador@ejemplo.com');
   ```
6. **Project Settings › API**: copiar la *Project URL* y la clave pública (*anon* / *publishable*). Esta clave es pública por diseño; la seguridad la aplican las reglas RLS del esquema.

Desarrollo local contra Supabase: copiar `.env.example` a `.env.local` y rellenar los valores.

### Límites del plan gratuito a tener en cuenta

| Límite | Valor | Implicación |
|---|---|---|
| Tamaño por fichero | 50 MB | La página de subida lo comprueba antes de subir |
| Almacenamiento | 1 GB | ~50–100 vídeos cortos |
| Transferencia | 5 GB/mes | Los medios solo se descargan en la pantalla del bombo (y quedan en caché); los móviles no descargan medios |
| Inactividad | El proyecto se pausa tras 1 semana sin uso | Entrar en el panel unos días antes del evento |
| Inicios de sesión anónimos | 30 por hora y por IP (por defecto) | Si muchos invitados suben desde la misma wifi en la misma hora, subir el límite en **Authentication › Rate Limits** |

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
| 3 | Invitados | Suben foto/vídeo/audio/texto con un título corto y, si procede, el recorte del clip |
| 4 | Moderación | **En el equipo que hará de pantalla del bombo**: aprobar, rechazar, corregir el título. Lo marcado «No reproducible aquí» no se verá en la partida. Máximo 90 aprobados (uno por bola) |
| 5 | Cartones | Generar: crea los cartones y reparte al azar los números 1–90 entre lo aprobado (las bolas restantes se cantan solo con el número). La recogida sigue abierta: lo que se apruebe después recibe un número libre al azar. Reservar e imprimir rangos (6 por hoja; empezar en 1, 7, 13… imprime series completas). Compartir el QR de cartones digitales |
| 6 | Moderación (opcional) | Cambiar el número de bola de un elemento: si el número lo tenía otro, se intercambian |
| 7 | Partida | Abrir la pantalla del bombo en el equipo de la TV |

### Actualizar una base de datos creada con la versión por categorías

Volver a ejecutar `supabase/schema.sql` completo en el SQL Editor. El script migra la base de datos: **borra la tabla de categorías** y la columna de categoría de cada elemento, añade el número de bola y actualiza las funciones. El contenido subido se conserva. Los cartones generados antes de la migración dejan de ser válidos: en cada evento, «Deshacer cartones» y volver a generarlos.

## 5. Lista de comprobación del día del evento

- [ ] Equipo de la TV con **Chrome o Edge**, sonido probado, en pantalla completa (tecla `F`).
- [ ] Moderación revisada en ese mismo equipo (vídeos HEVC de iPhone: solo se reproducen si el equipo tiene decodificador por hardware).
- [ ] Abrir el bombo con antelación y esperar a que termine la precarga: después la partida funciona aunque falle la red.
- [ ] Cartones impresos (cartones reservados como impresos no se asignan a móviles).
- [ ] QR de cartones digitales visible para quien juegue con el móvil.
- [ ] Regla de empates acordada (simulación con 20 jugadores: ~5 % de líneas y ~10 % de bingos con empate; la pantalla de comprobación admite dar por buenos varios cartones).

Atajos en el bombo: `Espacio` pausa · `→` siguiente · `R` repetir · `V` comprobar cartón · `F` pantalla completa.

## 6. Limitaciones conocidas

- Sin tiempo real: los jugadores marcan a mano y cantan en voz alta (botones «¡LÍNEA!/¡BINGO!» muestran su número a pantalla completa); el organizador comprueba el número en el bombo.
- El estado de la partida vive en el navegador del bombo: no cambiar de equipo a mitad de partida.
- No hay transcodificación de vídeo: un vídeo que el equipo del bombo no pueda reproducir se muestra con su miniatura y título.
- Un jugador puede abrir otro número de cartón cambiando la URL; la comprobación muestra a quién se asignó cada cartón digital.
