Prueba de extremo a extremo en modo demo. Genera los medios de prueba con ffmpeg:

```bash
mkdir -p e2e/media && cd e2e/media
for i in 0 1 2 3 4 5; do ffmpeg -y -f lavfi -i "color=c=red:size=1280x800" -frames:v 1 img$i.png; done
for i in 0 1 2 3; do ffmpeg -y -f lavfi -i "testsrc2=duration=8:size=640x360:rate=25" -f lavfi -i "sine=frequency=440:duration=8" -c:v libvpx-vp9 -b:v 300k -c:a libopus -shortest vid$i.webm; done
for i in 0 1 2; do ffmpeg -y -f lavfi -i "sine=frequency=500:duration=8" -c:a libmp3lame aud$i.mp3; done
ffmpeg -y -f lavfi -i "testsrc=duration=5:size=640x360:rate=25" -f lavfi -i "sine=frequency=880:duration=5" -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest h264.mp4
```

Después, desde la raíz: `npm run build && npm run e2e`. Las capturas y el PDF quedan en `e2e/out/`.

## Canciones de Deezer

`e2e/canciones.cjs` recorre la subida, la moderación y el bombo con canciones. Por defecto simula Deezer y prueba también los fallos (sin red, canción que se corta, enlace caducado); con `REAL=1` usa el servicio real.

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npm run build && node e2e/canciones.cjs
```

## De la bola al contenido

`e2e/contenido.cjs` (≈ 35 s) recorre una foto, un vídeo, un audio y un texto: la bola gira y enseña lo que lleva dentro, la imagen nace en su sitio, el vídeo espera a la apertura, y ni el presentador ni su bocadillo tapan el texto o el título. Necesita los medios de `e2e/media`.

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npm run build && node e2e/contenido.cjs
```

## Reacciones y premios

`e2e/premios.cjs` (≈ 30 s) usa dos móviles y la pantalla del bombo: reacciones durante el revelado, recuento de toques, bingo y entrega de los cuatro premios, más la página de ensayo. Prepara el orden de las bolas en la partida guardada para no jugarla entera.

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npm run build && node e2e/premios.cjs
```

## Varias pruebas a la vez

Vite solo admite un servidor de vista previa por proyecto: para lanzar varias pruebas a la vez, abrir uno (`npm run preview`) y pasar su dirección en `BASE=http://localhost:4173/`.

## Vídeos HEVC (H.265)

`e2e/hevc.cjs` comprueba el comportamiento con vídeos HEVC en un navegador que **no** los decodifica (el Chromium sin decodificador por hardware de este entorno): aviso en la subida sin ofrecer recorte, marca «No reproducible aquí» en moderación, exclusión de la aprobación masiva y plan B en el bombo (miniatura/título). Medios adicionales:

```bash
cd e2e/media
ffmpeg -y -f lavfi -i "testsrc2=duration=8:size=1280x720:rate=30" -f lavfi -i "sine=frequency=660:duration=8" -c:v libx265 -tag:v hvc1 -pix_fmt yuv420p -c:a aac -shortest hevc_iphone.mov
ffmpeg -y -f lavfi -i "testsrc2=duration=8:size=1280x720:rate=30" -f lavfi -i "sine=frequency=660:duration=8" -c:v libx265 -tag:v hvc1 -pix_fmt yuv420p -c:a aac -shortest hevc.mp4
```

Se ejecuta contra una compilación en modo demo (sin variables de Supabase):

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npm run build && node e2e/hevc.cjs
```

Nota: si el navegador no decodifica el vídeo pero sí el audio (caso HEVC con AAC), no se dispara `error`; los eventos de carga llegan con normalidad y solo `videoWidth === 0` delata el problema.

## Tiempo real contra Supabase

`e2e/live-realtime.cjs` comprueba los permisos y la entrega de los canales `bombo:<evento>` y `sala:<evento>` contra el proyecto real (ver `docs/SETUP.md`, apartado «Tiempo real»). La prueba en modo demo (`e2e/run.cjs`) cubre el mismo flujo con `BroadcastChannel` entre pestañas.
