Prueba de extremo a extremo en modo demo. Genera los medios de prueba con ffmpeg:

```bash
mkdir -p e2e/media && cd e2e/media
for i in 0 1 2 3 4 5; do ffmpeg -y -f lavfi -i "color=c=red:size=1280x800" -frames:v 1 img$i.png; done
for i in 0 1 2 3; do ffmpeg -y -f lavfi -i "testsrc2=duration=8:size=640x360:rate=25" -f lavfi -i "sine=frequency=440:duration=8" -c:v libvpx-vp9 -b:v 300k -c:a libopus -shortest vid$i.webm; done
for i in 0 1 2; do ffmpeg -y -f lavfi -i "sine=frequency=500:duration=8" -c:a libmp3lame aud$i.mp3; done
ffmpeg -y -f lavfi -i "testsrc=duration=5:size=640x360:rate=25" -f lavfi -i "sine=frequency=880:duration=5" -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest h264.mp4
```

Después, desde la raíz: `npm run build && npm run e2e`. Las capturas y el PDF quedan en `e2e/out/`.
