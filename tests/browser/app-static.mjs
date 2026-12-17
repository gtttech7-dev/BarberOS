// Static server for the browser suite: final build plus the real local BFF fixture.
import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const dist=fileURLToPath(new URL('../../dist/',import.meta.url));
await stat(path.join(dist,'app.html')).catch(()=>{throw new Error('The production browser suite requires npm run build first.')});
const deployment=JSON.parse(await readFile(new URL('../../vercel.json',import.meta.url),'utf8'));
const globalHeaders=Object.fromEntries(deployment.headers.filter(rule=>rule.source==='/(.*)').flatMap(rule=>rule.headers).map(header=>[header.key,header.value]));
// Isolated upload tests replace the single HTTPS origin with a reserved fake hostname.
if(process.env.BARBEROS_TEST_STORAGE==='synthetic'){
 globalHeaders['Content-Security-Policy']=globalHeaders['Content-Security-Policy'].replace(/https:\/\/[a-z0-9]+\.supabase\.co/g,'https://fixture.supabase.invalid');
}
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=http.createServer(async(req,res)=>{
 for(const [name,value] of Object.entries(globalHeaders))res.setHeader(name,value);
 if(req.url==='/'||req.url.startsWith('/api/')){
  const proxy=http.request({hostname:'127.0.0.1',port:8787,path:req.url==='/'?'/api/v1/marketing/page':req.url,method:req.method,headers:req.headers},upstream=>{res.writeHead(upstream.statusCode,{...upstream.headers,'Cache-Control':'no-store'});upstream.pipe(res)});
  proxy.on('error',error=>{res.writeHead(502,{'Content-Type':'text/plain'});res.end(error.message)});req.pipe(proxy);return;
 }
 const pathname=new URL(req.url,'http://127.0.0.1:5173').pathname;
 const requested=path.resolve(dist,'.'+decodeURIComponent(pathname));
 if(requested!==dist.replace(/\/$/,'')&&!requested.startsWith(dist)){res.writeHead(403);res.end();return}
 let target=requested;
 try{if(!(await stat(target)).isFile())target=path.join(dist,'app.html')}catch{target=path.join(dist,'app.html')}
 try{const body=await readFile(target);const ext=path.extname(target);res.writeHead(200,{'Content-Type':types[ext]??'application/octet-stream','Content-Length':body.length,'Cache-Control':target.includes('/assets/')?'public, max-age=31536000, immutable':pathname==='/sw.js'?'no-cache, no-store, must-revalidate':'no-cache, must-revalidate'});res.end(body)}catch(error){res.writeHead(500);res.end(error.message)}
});
server.listen(5173,'127.0.0.1',()=>console.log('APP_STATIC_READY'));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>process.exit(0)));
