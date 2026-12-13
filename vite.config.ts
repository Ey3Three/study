import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// The app is served from https://ey3three.github.io/study/
export default defineConfig({
  base: '/study/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png', 'guide-sprites.png'],
      manifest: {
        name: 'Study',
        short_name: 'Study',
        description: 'Spaced repetition study from my own teaching notes.',
        theme_color: '#c8102e',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/study/',
        scope: '/study/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
