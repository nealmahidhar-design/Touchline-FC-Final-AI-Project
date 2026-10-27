// Vite config: dev server on 127.0.0.1:8000 (same origin as before, so saved careers in that browser still load)
import { defineConfig } from 'vite';
import { cpSync } from 'node:fs';

export default defineConfig({
  server: { host: '127.0.0.1', port: 8000, strictPort: true },
  preview: { host: '127.0.0.1', port: 8000, strictPort: true },
  plugins: [{
    // the game fetches data/nations.json at runtime; copy it into builds
    name: 'copy-data',
    closeBundle() { cpSync('data', 'dist/data', { recursive: true }); },
  }],
});
