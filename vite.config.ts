import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Strips redundant .woff and .ttf fallbacks from katex.min.css so Vite only emits
 * compact .woff2 fonts (all modern browsers support woff2; saves ~820 KB & 40 files).
 */
function katexWoff2OnlyPlugin(): Plugin {
  return {
    name: 'katex-woff2-only',
    enforce: 'pre',
    transform(code, id) {
      if (!id.includes('katex') || !id.endsWith('.css')) return null;
      const cleaned = code
        .replace(/,url\([^)]+\.woff\) format\("woff"\)/g, '')
        .replace(/,url\([^)]+\.ttf\) format\("truetype"\)/g, '');
      return { code: cleaned, map: null };
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [katexWoff2OnlyPlugin(), react(), tailwindcss()],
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
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('pdfjs-dist')) return 'vendor-pdf';
          if (id.includes('xlsx')) return 'vendor-xlsx';
          if (id.includes('katex') || id.includes('highlight.js')) return 'vendor-rich';
          if (id.includes('lucide-react')) return 'vendor-icons';
          if (id.includes('react-dom') || id.includes('/react/') || id.includes('\\react\\')) {
            return 'vendor-react';
          }
          return undefined;
        },
      },
    },
  },
  optimizeDeps: {
    esbuildOptions: {
      target: 'esnext',
    },
  },
});
