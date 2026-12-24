# Bingo multimedia de Nochevieja

Aplicación web para jugar al bingo con contenido de los invitados (fotos, vídeos, audios, canciones y textos).

- Bingo español de **90 bolas**: cartones de 3×9 con 15 números (línea y bingo), generados en series de 6 que contienen del 1 al 90 sin repetir; se imprimen en PDF (6 por A4) y/o se usan en el móvil.
- Los invitados suben contenido; el organizador lo modera. Al generar los cartones, cada elemento aprobado recibe **al azar un número de bola** (reasignable).
- En la pantalla del bombo se canta el número (es cuando se marca); si la bola tiene contenido, se reproduce sin revelar el título («¿Sabes qué es?») y al final se revela. Las bolas sin contenido se cantan solo con el número.

Documentación:
- [docs/PLAN.md](docs/PLAN.md): estado del arte, decisiones y simulaciones.
- [docs/SETUP.md](docs/SETUP.md): puesta en marcha (Supabase + GitHub Pages) y guía para el día del evento.
- [docs/IDEAS_FRONTEND.md](docs/IDEAS_FRONTEND.md): investigación e ideas para personalizar el frontend (presentador, extracción, tótems, tiempo real).

## Desarrollo

```bash
npm install
npm run dev        # modo demo si no hay .env.local (datos en IndexedDB del navegador)
npm test           # pruebas unitarias (generación y comprobación de cartones)
npm run check      # tipos y Svelte
npm run build && npm run e2e   # prueba completa en navegador (requiere ffmpeg y Playwright)
```

Tecnología: Vite + Svelte 5 + TypeScript; Supabase (Postgres, Auth, Storage) como backend; despliegue estático en GitHub Pages.
