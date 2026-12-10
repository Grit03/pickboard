import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const SERVER_URL = 'http://localhost:1234';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': SERVER_URL,
      '/samples': SERVER_URL,
      '/ws': { target: SERVER_URL, ws: true },
    },
  },
});
