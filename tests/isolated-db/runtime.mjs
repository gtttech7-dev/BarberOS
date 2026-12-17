import {PGlite} from '@electric-sql/pglite';
import {btree_gist} from '@electric-sql/pglite/contrib/btree_gist';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readFile,readdir} from 'node:fs/promises';
import {projectRoot as root,outputRoot} from './paths.mjs';
import {ensureBaseline} from './build.mjs';
import path from 'node:path';
export async function createFixture({accept=false,seed=true}={}){
 await ensureBaseline();
 const pg=new PGlite({extensions:{btree_gist,pgcrypto},loadDataDir:new Blob([await readFile(path.join(outputRoot,'baseline.dump'))])});
 for(const file of (await readdir(root+'/supabase/migrations')).filter(x=>x>='20261211000000'&&x<'20261217000000'&&x.endsWith('.sql')).sort()){
  try{await pg.exec(await readFile(root+'/supabase/migrations/'+file,'utf8'));console.log('PASS migration',file)}catch(e){console.error('FAIL migration',file,{message:e.message,code:e.code,where:e.where,position:e.position});await pg.close();throw e;}
 }
 await pg.exec(await readFile(path.join(root,'supabase/rc151-pendente/rc151_commercial_repairs.sql'),'utf8'));console.log('PASS RC15.1 incremental');
 for(const file of (await readdir(root+'/supabase/migrations')).filter(x=>x>='20261217000000'&&x.endsWith('.sql')).sort()){
  await pg.exec(await readFile(root+'/supabase/migrations/'+file,'utf8'));
  console.log('PASS migration',file);
 }
 if(seed){
  try{await pg.exec(await readFile(new URL('./fixture.sql',import.meta.url),'utf8'));console.log('PASS fixtures')}catch(e){console.error('FAIL fixtures',{message:e.message,code:e.code,where:e.where,position:e.position});await pg.close();throw e;}
 }
 const transaction=async(role,claims,fn)=>{
  await pg.exec('begin');
  try{
   await pg.exec(`set local role ${role}`);
   await pg.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify(claims)]);
   const result=await fn(pg);await pg.exec('commit');return result;
  }catch(e){await pg.exec('rollback');throw e}
 };
 const sessions=new Map();
 const claimsFor=n=>({sub:'10000000-0000-0000-0000-'+String(n).padStart(12,'0'),role:'authenticated',session_id:sessions.get(n)??'20000000-0000-0000-0000-'+String(n).padStart(12,'0')});
 const relogin=async n=>{
  const id=(await pg.query('insert into auth.sessions(id,user_id) values(gen_random_uuid(),$1) returning id',[claimsFor(n).sub])).rows[0].id;
  sessions.set(n,id);
 };
 const call=async(n,name,args={})=>transaction('authenticated',claimsFor(n),async db=>{
  if(!/^barberos_[a-z0-9_]+$/.test(name))throw new Error('Invalid fixture RPC');
  const entries=Object.entries(args);if(entries.some(([key])=>!/^[_a-z][_a-z0-9]*$/i.test(key)))throw new Error('Invalid fixture argument');
  return (await db.query(`select public.${name}(${entries.map(([key],i)=>`${key} => $${i+1}`).join(',')}) as result`,entries.map(([,value])=>value))).rows[0].result;
 });
 if(accept){
  for(const n of [1,2,3,4,5,6])await call(n,'barberos_legal',{action:'accept',p:{terms:true,privacy:true,cookies:true,document_ids:['86000000-0000-0000-0000-000000000001','86000000-0000-0000-0000-000000000002','86000000-0000-0000-0000-000000000003']}});
 }
 return {pg,transaction,claimsFor,call,relogin};
}
