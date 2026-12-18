import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const apiPort = process.env.MD_READER_API_PORT || process.env.PORT || 4400;

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${apiPort}`,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1200,
  },
});
