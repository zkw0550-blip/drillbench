import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { drillbenchSyncPlugin } from './server/syncPlugin';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), drillbenchSyncPlugin()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: false,
    watch: {
      ignored: ['**/.drillbench/**', '**/.drillbench', '**/*.tsbuildinfo'],
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
  },
  build: {
    target: 'esnext',
  },
  optimizeDeps: {
    esbuildOptions: {
      target: 'esnext',
    },
  },
});
