// Programmatic dev server for the local comparison; does not edit release configs.
import {createServer} from 'vite';
import path from 'node:path';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
const root=path.resolve(process.env.BARBEROS_BENCH_SOURCE_ROOT||process.cwd());
const port=Number(process.env.BARBEROS_BENCH_WEB_PORT||5184);
const apiPort=Number(process.env.BARBEROS_TEST_API_PORT||8784);
for(const n of [port,apiPort])if(!Number.isInteger(n)||n<1024||n>65535)throw new Error('Invalid local benchmark port.');
// Every release/process owns its optimized-dependency cache. Sharing the
// symlinked node_modules/.vite cache would contaminate concurrent comparisons.
const cacheDir=await mkdtemp(path.join(tmpdir(),'barberos-vite-benchmark-'));
const server=await createServer({root,cacheDir,configFile:path.join(root,'vite.config.ts'),server:{host:'127.0.0.1',port,strictPort:true,watch:null,hmr:false,proxy:{'/api':{target:'http://127.0.0.1:'+apiPort,changeOrigin:false}}}});
await server.listen();
console.log('BENCHMARK_VITE_READY http://127.0.0.1:'+port);
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,async()=>{await server.close();await rm(cacheDir,{recursive:true,force:true});process.exit(0);});
