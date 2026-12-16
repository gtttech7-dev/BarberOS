import type {IncomingMessage,ServerResponse} from 'node:http';
import {handle} from './router.ts';
export function createNodeAdapter(handler=handle){return async function nodeAdapter(req:IncomingMessage & {body?:unknown},res:ServerResponse){
 try{
  const headers=new Headers();for(const [k,v] of Object.entries(req.headers))if(v!==undefined)headers.set(k,Array.isArray(v)?v.join(k.toLowerCase()==='cookie'?'; ':','):v);
  let payload:string|undefined;
  if(req.method==='POST'){
   if(req.body!==undefined){payload=typeof req.body==='string'?req.body:Buffer.isBuffer(req.body)?req.body.toString():JSON.stringify(req.body);}
   else{const chunks:Buffer[]=[];let size=0;for await(const chunk of req){const b=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);size+=b.length;if(size>((req.url??'').split('?')[0]?.endsWith('/commands/page')?1400000:(req.url??'').startsWith('/api/v1/marketing/admin')?150000:8192)){res.writeHead(413,{'Cache-Control':'no-store'});res.end();return;}chunks.push(b);}payload=Buffer.concat(chunks).toString();}
  }
  const path=req.url?.startsWith('/api/')?req.url:'/api/v1/'+(req.url??'').replace(/^\//,'');
  const response=await handler(new Request('http://internal.invalid'+path,{method:req.method??'GET',headers,...(payload===undefined?{}:{body:payload})}));
  const outgoing=Object.fromEntries(response.headers);delete outgoing['set-cookie'];const cookies=response.headers.getSetCookie();if(cookies.length)res.setHeader('Set-Cookie',cookies);res.writeHead(response.status,outgoing);res.end(await response.text());
 }catch{res.writeHead(500,{'Cache-Control':'no-store'});res.end('Erro interno');}
}}
export const nodeAdapter=createNodeAdapter();
