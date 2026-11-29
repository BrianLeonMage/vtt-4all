import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const serverUrl = process.env.VITE_SERVER_URL ?? 'http://localhost:3000';

/**
 * Dominios desde los que se puede abrir el servidor de desarrollo, además de localhost y las IP.
 * Vite bloquea los demás por seguridad. Incluye los túneles más comunes para jugar fuera de casa;
 * para otro dominio: VITE_ALLOWED_HOSTS=mi.dominio.com npm run dev
 */
const allowedHosts = [
  '.trycloudflare.com', // Cloudflare Tunnel rápido
  '.devtunnels.ms', // Reenvío de puertos de VS Code
  '.ts.net', // Tailscale
  '.ngrok-free.app', // ngrok
  ...(process.env.VITE_ALLOWED_HOSTS?.split(',').map((host) => host.trim()).filter(Boolean) ?? []),
];

export default defineConfig({
  plugins: [react()],
  server: {
    // Escucha en la red para probar desde el celular o la tablet.
    host: true,
    port: 5173,
    allowedHosts,
    proxy: {
      '/api': serverUrl,
      '/uploads': serverUrl,
      '/socket.io': { target: serverUrl, ws: true },
    },
  },
});
