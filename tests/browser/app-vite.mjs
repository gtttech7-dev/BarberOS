// Browser exercises must not be reloaded by another test writing evidence files.
import {createServer} from 'vite';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const cacheDir=await mkdtemp(path.join(tmpdir(),'barberos-app-vite-'));
const server=await createServer({cacheDir,server:{host:'127.0.0.1',port:5173,strictPort:true,watch:null,hmr:false}});
await server.listen();console.log('APP_VITE_READY');
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,async()=>{await server.close();await rm(cacheDir,{recursive:true,force:true});process.exit(0);});
