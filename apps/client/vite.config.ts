import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig(({ mode }) => {
  const envDir = fileURLToPath(new URL('../../', import.meta.url));
  const { PORT = '3000' } = loadEnv(mode, envDir, 'PORT');
  return {
    plugins: [react()],
    envDir,
    server: {
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:' + PORT,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
  };
});
