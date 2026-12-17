// Small transport contract check. All people, credentials and records are synthetic.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import {projectRoot,outputRoot} from './paths.mjs';
import path from 'node:path';
const origin='http://127.0.0.1:5173',base='http://127.0.0.1:8787';
const results=[];
const child=spawn(process.execPath,['--experimental-strip-types','tests/isolated-db/http-harness.mjs'],{cwd:projectRoot,env:{...process.env,BARBEROS_TEST_ORIGIN:origin},stdio:['ignore','pipe','pipe']});
let errors='';child.stderr.on('data',chunk=>{errors+=chunk;});
const request=(url,body,cookie='',headers={})=>fetch(base+url,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,...(cookie?{Cookie:cookie}:{}),...headers},body:JSON.stringify(body)});
const control=async body=>{const r=await request('/__fixture/control',body,'',{'x-barberos-fixture':'local-test'});assert.equal(r.status,200);const data=await r.json();assert.equal(data.ok,true);return data;};
const test=async(name,fn)=>{await fn();results.push({name,status:'pass'});console.log('PASS',name);};
try{
 await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(new Error('Fixture start timeout')),45000);child.stdout.on('data',chunk=>{if(String(chunk).includes('LOCAL_FIXTURE_READY')){clearTimeout(timeout);resolve();}});child.on('exit',code=>{clearTimeout(timeout);reject(new Error('Fixture exited '+code));});});
 let cookies='';
 await test('local fixture declares synthetic data and simulated Auth',async()=>{const data=await(await fetch(base+'/__fixture/health')).json();assert.equal(data.synthetic,true);assert.equal(data.auth,'simulated');});
 await test('fixture controls reject absent header and foreign origin',async()=>{assert.equal((await request('/__fixture/control',{action:'reset_metrics'})).status,403);assert.equal((await request('/__fixture/control',{action:'reset_metrics'},'',{'x-barberos-fixture':'local-test',Origin:'https://example.invalid'})).status,403);});
 await test('real router issues HttpOnly access and refresh cookies',async()=>{const r=await request('/api/v1/auth/login',{email:'owner-a@example.invalid',password:'TesteRC15!2026'});assert.equal(r.status,200);const values=r.headers.getSetCookie();assert.equal(values.length,2);assert.ok(values.every(x=>x.includes('HttpOnly')));cookies=values.map(x=>x.split(';')[0]).join('; ');assert.equal((await r.json()).context.legal.required,true);});
 const renew=async()=>{
  assert.equal((await request('/api/v1/auth/session',{},cookies)).status,403);
  const login=await request('/api/v1/auth/login',{email:'owner-a@example.invalid',password:'TesteRC15!2026'});
  assert.equal(login.status,200);
  cookies=login.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
 };
 const session=async()=>{const r=await request('/api/v1/auth/session',{},cookies);assert.equal(r.status,200);return(await r.json()).context;};
 await test('legal gate accepts through HTTP and real PostgreSQL',async()=>{const r=await request('/api/v1/legal/command',{action:'accept',p:{terms:true,privacy:true,cookies:true,document_ids:['86000000-0000-0000-0000-000000000001','86000000-0000-0000-0000-000000000002','86000000-0000-0000-0000-000000000003']}},cookies);assert.equal(r.status,200);assert.equal((await session()).legal.required,false);});
 await test('fixture role control changes live SQL authorization context',async()=>{await control({action:'set_role',email:'owner-a@example.invalid',role:'barber'});await renew();assert.equal((await session()).membership.role,'barber');await control({action:'set_role',email:'owner-a@example.invalid',role:'owner'});await renew();});
 await test('fixture permission control updates and removes overrides',async()=>{await control({action:'set_permission',email:'owner-a@example.invalid',permission:'customers.view',allowed:false});await renew();assert.ok((await session()).overrides.some(x=>x.permission==='customers.view'&&x.allowed===false));await control({action:'set_permission',email:'owner-a@example.invalid',permission:'customers.view',allowed:null});await renew();});
 await test('organization suspension rejects and clears session until a fresh login after reactivation',async()=>{await control({action:'set_org_status',email:'owner-a@example.invalid',status:'suspended'});const rejected=await request('/api/v1/auth/session',{},cookies);assert.equal(rejected.status,403);assert.ok(rejected.headers.getSetCookie().every(x=>x.includes('Max-Age=0')));await control({action:'set_org_status',email:'owner-a@example.invalid',status:'active'});const login=await request('/api/v1/auth/login',{email:'owner-a@example.invalid',password:'TesteRC15!2026'});assert.equal(login.status,200);cookies=login.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');assert.equal((await session()).units.length,2);});
 await test('new real SQL legal publication invalidates prior acknowledgment',async()=>{const before=(await session()).legal.revision;await control({action:'publish_legal_revision',kind:'terms'});const current=await session();assert.notEqual(current.legal.revision,before);assert.equal(current.legal.required,true);});
 await test('session revocation rejects access and refresh cookies',async()=>{await control({action:'revoke_user',email:'owner-a@example.invalid'});assert.equal((await request('/api/v1/auth/session',{},cookies)).status,401);});
 await test('transport metrics contain real RPC calls with no production endpoint',async()=>{const data=await(await fetch(base+'/__fixture/metrics')).json();assert.equal(data.synthetic,true);assert.ok(data.rpcCalls>0);assert.ok(data.byRpc.barberos_rc15_context>0);});
}catch(error){results.push({name:'HTTP fixture smoke',status:'fail',message:error.message});console.error('FAIL',error.message);if(errors)console.error(errors.slice(-3000));process.exitCode=1;}
finally{child.kill('SIGTERM');await writeFile(path.join(outputRoot,'http-smoke-results.json'),JSON.stringify({synthetic:true,auth:'simulated',results},null,2));console.log('RESULT',results.filter(x=>x.status==='pass').length,'passed',results.filter(x=>x.status==='fail').length,'failed');}
