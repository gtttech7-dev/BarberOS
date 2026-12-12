import {defineConfig} from 'vite';import tailwindcss from '@tailwindcss/vite';
export default defineConfig({plugins:[tailwindcss()],esbuild:{jsx:"automatic"},server:{port:5173,strictPort:true,proxy:{'/api':{target:'http://127.0.0.1:8787',changeOrigin:false}}},preview:{port:4173,strictPort:true,proxy:{'/api':{target:'http://127.0.0.1:8787',changeOrigin:false}}}});
