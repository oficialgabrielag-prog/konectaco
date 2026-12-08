import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

function disableHmrClientWsPlugin() {
  let hmrOrWsDisabled = false;
  return {
    name: 'disable-hmr-client-ws',
    apply: 'serve' as const,
    configResolved(config: any) {
      hmrOrWsDisabled = config.server?.hmr === false || config.server?.ws === false;
    },
    transform(code: string, id: string) {
      if (!hmrOrWsDisabled) return null;
      const cleanId = id.split('?')[0].replace(/\\/g, '/');
      if (
        cleanId.endsWith('/vite/dist/client/client.mjs') &&
        code.includes('const createWebSocketModuleRunnerTransport = (options) => {')
      ) {
        return {
          code: code.replace(
            'const createWebSocketModuleRunnerTransport = (options) => {',
            'const createWebSocketModuleRunnerTransport = () => ({ async connect() {}, disconnect() {}, send() {} }); const _disabledCreateWebSocketModuleRunnerTransport = (options) => {'
          ),
          map: null,
        };
      }
      return null;
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(), 
      tailwindcss(),
      disableHmrClientWsPlugin(),
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.ts',
        registerType: 'autoUpdate',
        includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'icon.svg'],
        manifest: {
          id: '/',
          name: 'KONECTA — Ideias que unem. Pessoas que realizam.',
          short_name: 'KONECTA',
          description: 'Plataforma de inovação, desafios, projetos e comunidade em Angola.',
          lang: 'pt-AO',
          dir: 'ltr',
          theme_color: '#102D57',
          background_color: '#0B1E3B',
          display: 'standalone',
          display_override: ['window-controls-overlay', 'standalone', 'minimal-ui'],
          orientation: 'any',
          start_url: '/',
          scope: '/',
          categories: ['social', 'productivity', 'education'],
          prefer_related_applications: false,
          launch_handler: {
            client_mode: ['navigate-existing', 'auto'],
          },
          icons: [
            {
              src: '/icon.svg',
              sizes: 'any',
              type: 'image/svg+xml',
              purpose: 'any',
            },
            {
              src: '/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/icon-384.png',
              sizes: '384x384',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/icon-1024.png',
              sizes: '1024x1024',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: '/pwa-maskable-1024x1024.png',
              sizes: '1024x1024',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [
            {
              name: 'Explorar',
              short_name: 'Explorar',
              description: 'Descobrir publicações e talentos na KONECTA',
              url: '/explore',
              icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Reels',
              short_name: 'Reels',
              description: 'Ver vídeos curtos da comunidade',
              url: '/reels',
              icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Mensagens',
              short_name: 'Mensagens',
              description: 'Abrir conversas diretas',
              url: '/messages',
              icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Projetos',
              short_name: 'Projetos',
              description: 'Acompanhar projetos e colaborações',
              url: '/projects',
              icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }],
            },
          ],
        },
        injectManifest: {
          maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff,woff2}'],
        },
        devOptions: {
          enabled: false,
          type: 'module',
          navigateFallback: 'index.html',
        },
      }),
    ],
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-router-dom',
        'lucide-react',
        'motion/react',
        'date-fns',
        'date-fns/locale',
        '@supabase/supabase-js',
      ],
    },
    resolve: {
      dedupe: ['react', 'react-dom', 'react-router-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      host: true,
      port: 3000,
      hmr: false,
      ws: false as const,
    },
  };
});
