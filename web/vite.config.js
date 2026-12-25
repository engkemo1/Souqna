import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy: { '/api': 'http://localhost:4000', '/media': 'http://localhost:4000' },
  },
  preview: { proxy: { '/api': 'http://localhost:4000', '/media': 'http://localhost:4000' } },
  build: {
    target: 'es2020',
    cssCodeSplit: true,
    rollupOptions: {
      output: {
        // merge tiny chunks -> far fewer requests on first load (mobile)
        experimentalMinChunkSize: 30000,
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          motion: ['framer-motion'],
          // no «charts» group on purpose: with one, small shared pieces were merged beside the admin chart and every shopper page downloaded recharts (110 KB)
        },
      },
    },
  },
});
