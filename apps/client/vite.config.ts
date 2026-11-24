// SPDX-License-Identifier: BSD-3-Clause
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Quest reaches the dev server either through Caddy on a real domain (M0.2 target) or through
// `adb reverse tcp:5173 tcp:5173`, where http://localhost is a secure context (Build Plan §7).
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      // Spike pages are separate entry points next to the main app.
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        'spike-webcodecs': fileURLToPath(new URL('./spike-webcodecs.html', import.meta.url)),
        'spike-warp': fileURLToPath(new URL('./spike-warp.html', import.meta.url)),
        'spike-e2e': fileURLToPath(new URL('./spike-e2e.html', import.meta.url)),
      },
    },
  },
  server: { host: true, port: 5173, strictPort: true },
  preview: { host: true, port: 4173, strictPort: true },
});
