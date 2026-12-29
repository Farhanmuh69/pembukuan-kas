import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({
  build: { outDir: '../public', emptyOutDir: true },
  plugins: [preact(), VitePWA({
    registerType: 'autoUpdate',
    // kode dashboard owner tidak diunduh otomatis ke HP karyawan
    workbox: {
      globIgnores: ['**/Owner-*.js'],
      navigateFallbackDenylist: [/^\/(auth|reports|sales|expenses|shifts|branches|products|platforms|users|capital)/]
    },
    manifest: {
      name: 'Donat 57',
      short_name: 'Donat57',
      display: 'standalone',
      theme_color: '#972B07',
      background_color: '#FFF8F6',
      icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }]
    }
  })]
});
