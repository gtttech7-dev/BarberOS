import {PGlite} from '@electric-sql/pglite';
import {btree_gist} from '@electric-sql/pglite/contrib/btree_gist';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readdir,readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {projectRoot as root,outputRoot as out} from './paths.mjs';
import path from 'node:path';

async function baselineSources(){
 const files=(await readdir(path.join(root,'supabase/migrations'))).filter(x=>x.endsWith('.sql')&&x<'20261211000000').sort();
 const hash=createHash('sha256').update(await readFile(new URL('./build.mjs',import.meta.url)));
 for(const file of files)hash.update(file).update(await readFile(path.join(root,'supabase/migrations',file)));
 return {files,fingerprint:hash.digest('hex')};
}
export async function ensureBaseline(){
 const sources=await baselineSources();
 try{const manifest=JSON.parse(await readFile(path.join(out,'baseline-manifest.json'),'utf8'));if(manifest.fingerprint===sources.fingerprint){await readFile(path.join(out,'baseline.dump'));return;}}catch{}
 await buildBaseline({runTests:false});
}
export async function buildBaseline({runTests=true}={}){
 await mkdir(out,{recursive:true});
 const sources=await baselineSources();
const pg=new PGlite({extensions:{btree_gist,pgcrypto}});
const results=[];let engine='unavailable';
try {
 engine=(await pg.query('select version() as engine')).rows[0].engine;
 await pg.exec(`
 create role anon nologin;
 create role authenticated nologin;
 create role service_role nologin bypassrls;
 create role supabase_auth_admin nologin;
 create schema auth;
 create schema storage;
 create schema extensions;
 grant usage on schema auth,storage,extensions to anon,authenticated,service_role;
 create table auth.users(id uuid primary key,aud text,role text,email text,encrypted_password text,email_confirmed_at timestamptz,banned_until timestamptz,raw_app_meta_data jsonb not null default '{}',raw_user_meta_data jsonb not null default '{}',created_at timestamptz default now(),updated_at timestamptz default now());
 create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id),created_at timestamptz default now(),updated_at timestamptz default now(),not_after timestamptz);
 create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
 create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt()->>'sub','')::uuid $$;
 create function auth.role() returns text language sql stable as $$ select auth.jwt()->>'role' $$;
 create table storage.buckets(id text primary key,name text not null,public boolean not null default false,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,owner uuid,owner_id text,metadata jsonb default '{}',created_at timestamptz default now(),updated_at timestamptz default now());
 alter table storage.objects enable row level security;
 `);
 for (const file of sources.files){
  try{await pg.exec(await readFile(path.join(root,'supabase/migrations',file),'utf8'));results.push({file,status:'pass'});console.log('PASS migration',file)}catch(e){console.log('FAIL migration',file,e.message,e.code,e.where);results.push({file,status:'fail',message:e.message,code:e.code,where:e.where});throw e;}
 }
 const summary=await pg.query("select count(*) as public_tables from pg_tables where schemaname='public'");console.log(summary.rows);
 await writeFile(path.join(out,'baseline.dump'),new Uint8Array(await (await pg.dumpDataDir()).arrayBuffer()));
 await writeFile(path.join(out,'baseline-manifest.json'),JSON.stringify({fingerprint:sources.fingerprint,migrations:sources.files,synthetic:true},null,2));
 console.log('BASELINE_SAVED');
 // The historical tests must exercise the new authorization predicate as well.
 if(runTests)await pg.exec(await readFile(path.join(root,'supabase/migrations/20261217181000_rc161_session_generation.sql'),'utf8'));
 if(runTests)for(const file of ['01_isolation.sql','02_rc2_structure.sql','03_rc7_reconcile_readonly.sql']){
  try{const r=await pg.exec(await readFile(path.join(root,'supabase/tests',file),'utf8'));const evidence=r.flatMap(x=>x.rows).filter(row=>!Object.hasOwn(row,'set_config'));console.log('PASS test',file,JSON.stringify(evidence));results.push({file,status:'pass',evidence});}catch(e){console.log('FAIL test',file,e.message,e.code,e.where);results.push({file,status:'fail',message:e.message,code:e.code,where:e.where});await pg.exec('rollback;reset role');}
 }
 if(results.some(x=>x.status==='fail'))throw new Error('Historical SQL validation failed; see baseline-results.json.');
}catch(e){throw e;}
finally{await writeFile(path.join(out,'baseline-results.json'),JSON.stringify({synthetic:true,engine,results},null,2));await pg.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 try{await buildBaseline();}catch(error){console.error('ISOLATED_BASELINE_FAILED',{message:error.message,code:error.code});process.exitCode=1;}
}

