import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [
      react(), 
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.png', 'apple-touch-icon.png'],
        manifest: {
          name: 'Mi Chamba',
          short_name: 'MiChamba',
          description: 'Conexión entre clientes y especialistas en Buenos Aires',
          start_url: '/',
          display: 'standalone',
          background_color: '#F7F1E8', // crema: fondo de la pantalla de carga
          theme_color: '#4A2E17',
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
          runtimeCaching: [
            // URLs firmadas de la documentación de verificación (vencen a los 10 min y
            // son privadas): nunca a la caché. Va primero porque gana la primera regla
            // que coincide. Hoy se abren en una pestaña nueva, fuera del alcance del SW;
            // esto cubre el caso de que alguna vez se muestren dentro de la app.
            {
              urlPattern: ({ url }) =>
                url.hostname.endsWith('cloudinary.com') &&
                (/\/(authenticated|private)\//.test(url.pathname) ||
                  /[?&](signature|__cld_token__|expires_at)=/.test(url.search)),
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({ request }) => request.destination === 'image',
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'images',
                expiration: {
                  maxEntries: 100,
                  maxAgeSeconds: 30 * 24 * 60 * 60,
                },
              },
            },
          ],
        }
      })
    ],
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
