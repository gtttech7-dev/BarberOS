import {rename,access} from 'node:fs/promises';
import {join} from 'node:path';

// Vercel checks physical files before rewrites. Keep the SPA entry out of /index.html
// so the commercial page at / can be served by the API without losing SPA routes.
const dist=join(process.cwd(),'dist');
await access(join(dist,'index.html'));
await rename(join(dist,'index.html'),join(dist,'app.html'));
console.log('BarberOS: SPA publicado em /app.html; a rota / fica reservada ao site comercial.');
