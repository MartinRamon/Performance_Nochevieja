import { defineConfig } from 'vitest/config';
import { svelte, vitePreprocess } from '@sveltejs/vite-plugin-svelte';

// base relativa: funciona en GitHub Pages bajo /<repo>/ y en cualquier subruta.
export default defineConfig({
  base: './',
  plugins: [svelte({ preprocess: vitePreprocess() })],
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
