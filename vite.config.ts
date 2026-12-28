import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  root: resolve(__dirname, 'src'),
  base: './',
  build: {
    outDir: resolve(__dirname, 'dist-web'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        overlay: resolve(__dirname, 'src/overlay/index.html'),
        settings: resolve(__dirname, 'src/settings/index.html')
      }
    }
  },
  server: {
    port: 5173,
    strictPort: false
  }
});
