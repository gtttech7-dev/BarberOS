import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
const api = { target: 'http://127.0.0.1:8787', changeOrigin: false };
// Mirror the commercial home rewrite, including visits with campaign parameters.
const proxy = { '/api': api, '^/(?:[?].*)?$': { ...api, rewrite: () => '/api/v1/marketing/page' } };
export default defineConfig({
  plugins: [tailwindcss()],
  esbuild: { jsx: 'automatic' },
  server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true, proxy },
});
