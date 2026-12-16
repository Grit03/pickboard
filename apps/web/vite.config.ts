import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

const SERVER_URL = 'http://localhost:1234';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': SERVER_URL,
      '/samples': SERVER_URL,
      '/ws': { target: SERVER_URL, ws: true },
    },
  },
});
