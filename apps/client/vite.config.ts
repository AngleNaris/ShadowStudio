import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  publicDir: '../../docs/ui/low-fidelity/assets',
  server: {
    host: '127.0.0.1',
    hmr: {
      host: '127.0.0.1',
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
