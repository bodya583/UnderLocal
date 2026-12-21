import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const port = loadEnv(mode, '../..', 'PORT').PORT ?? '3000';
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535)
    throw new Error('Invalid PORT');
  return {
    build: {
      manifest: true,
      rollupOptions: {
        input: { index: 'index.html', offline: 'offline.html' },
      },
    },
    plugins: [
      react(),
      {
        name: 'client-boundary',
        enforce: 'pre',
        resolveId(source) {
          if (
            source.startsWith('@underlocal/server') ||
            /(^|\/)server(\/|$)/.test(source.replaceAll('\\', '/'))
          )
            this.error('Server modules are private');
        },
        transform(_, id) {
          if (id.replaceAll('\\', '/').includes('/apps/server/'))
            this.error('Server modules are private');
        },
      },
    ],
    server: {
      host: '127.0.0.1',
      strictPort: true,
      fs: {
        deny: [
          '.env',
          '.env.*',
          '*.{crt,pem}',
          '**/.git/**',
          '**/apps/server/**',
        ],
      },
      proxy: { '/api': 'http://127.0.0.1:' + port },
    },
  };
});
