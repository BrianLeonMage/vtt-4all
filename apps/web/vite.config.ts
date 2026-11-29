import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const serverUrl = process.env.VITE_SERVER_URL ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  server: {
    // Escucha en la red para probar desde el celular o la tablet.
    host: true,
    port: 5173,
    proxy: {
      '/api': serverUrl,
      '/uploads': serverUrl,
      '/socket.io': { target: serverUrl, ws: true },
    },
  },
});
