import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Site de usuário do GitHub Pages (tonarque.github.io) é servido na raiz.
export default defineConfig({
  base: '/',
  plugins: [react()],
  build: { outDir: 'dist', sourcemap: true },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
