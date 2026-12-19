import { defineConfig } from 'vite';

// Allow running the API on a different port when 8000 is occupied.
const apiTarget = `http://127.0.0.1:${process.env.ADLD_API_PORT ?? '8000'}`;

export default defineConfig({
  server: {
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
      },
      '/health': {
        target: apiTarget,
        changeOrigin: true,
      },
      '/readiness': {
        target: apiTarget,
        changeOrigin: true,
      },
    },
  },
});
