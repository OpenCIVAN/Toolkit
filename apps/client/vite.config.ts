// SPDX-License-Identifier: BSD-3-Clause
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Quest reaches the dev server either through Caddy on a real domain (M0.2 target) or through
// `adb reverse tcp:5173 tcp:5173`, where http://localhost is a secure context (Build Plan §7).
export default defineConfig({
  plugins: [react()],
  server: { host: true, port: 5173, strictPort: true },
  preview: { host: true, port: 4173, strictPort: true },
});
