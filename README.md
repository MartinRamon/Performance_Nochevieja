# Bingo multimedia de Nochevieja

Aplicación web para jugar al bingo con contenido de los invitados (fotos, vídeos, audios y textos).

- Los invitados suben contenido y eligen su **categoría**; el organizador lo modera.
- Los cartones (3×5, estilo español: línea y bingo) muestran **categorías**; se imprimen en PDF y/o se usan en el móvil.
- La pantalla del bombo reproduce cada elemento sin revelar la respuesta («¿Qué categoría es?») y después muestra la bola con miniatura, título y categoría.

Documentación:
- [docs/PLAN.md](docs/PLAN.md): estado del arte, decisiones y simulaciones.
- [docs/SETUP.md](docs/SETUP.md): puesta en marcha (Supabase + GitHub Pages) y guía para el día del evento.
- [docs/IDEAS_FRONTEND.md](docs/IDEAS_FRONTEND.md): investigación y propuestas de personalización del frontend (tótems, presentador, animaciones).

## Desarrollo

```bash
npm install
npm run dev        # modo demo si no hay .env.local (datos en IndexedDB del navegador)
npm test           # pruebas unitarias (generación y comprobación de cartones)
npm run check      # tipos y Svelte
npm run build && npm run e2e   # prueba completa en navegador (requiere ffmpeg y Playwright)
```

Tecnología: Vite + Svelte 5 + TypeScript; Supabase (Postgres, Auth, Storage) como backend; despliegue estático en GitHub Pages.
