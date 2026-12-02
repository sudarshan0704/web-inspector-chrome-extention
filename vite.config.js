// Builds the POPUP (React app). Content script and service worker use
// vite.scripts.config.js because they must be single-file classic scripts.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  plugins: [react()],
  // Extension pages are served from chrome-extension://<id>/, so asset URLs
  // must be relative, not "/assets/...".
  base: './',
  build: {
    outDir: 'dist',
    // The three builds share dist/, so only `npm run clean` empties it.
    emptyOutDir: false,
    rollupOptions: {
      input: { popup: fileURLToPath(new URL('./popup.html', import.meta.url)) },
      output: {
        // Stable names (no hashes) keep the manifest/debugging simple.
        entryFileNames: 'assets/[name].js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
});
