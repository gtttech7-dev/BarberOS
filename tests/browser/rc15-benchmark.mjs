// Controlled local RC14/RC15 comparison. Actual release frontend+BFF; common PGlite schema.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile,mkdtemp,rm,readFile,readdir,cp,symlink} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
const root=fileURLToPath(new URL('../../',import.meta.url));
const rc14Root=process.env.RC14_ROOT&&path.resolve(process.env.RC14_ROOT);
if(!rc14Root)throw new Error('RC14_ROOT must point to a local checkout of production commit 05aad95fc5abdf20cc4d64855ae8171dce3546e1.');
await readFile(path.join(rc14Root,'server/http/router.ts'));
const evidence=path.join(root,'docs/RC15/evidence');await mkdir(evidence,{recursive:true});
const webPort=Number(process.env.BARBEROS_BENCH_WEB_PORT||5184),apiPort=Number(process.env.BARBEROS_TEST_API_PORT||8784);
const origin='http://127.0.0.1:'+webPort,apiOrigin='http://127.0.0.1:'+apiPort;
const routes=[{name:'servicos',path:'/app/servicos',marker:'Corte de teste'},{name:'clientes',path:'/app/clientes',marker:'Benchmark 0001'},{name:'estoque',path:'/app/estoque',marker:'Pomada de teste'}];
const launch={headless:true,viewport:{width:1440,height:1000}};
if(process.env.RC15_CHROMIUM_MODULE){const module=await import(pathToFileURL(path.resolve(process.env.RC15_CHROMIUM_MODULE)).href);launch.executablePath=await module.default.executablePath();launch.args=module.default.args.filter(arg=>!arg.startsWith('--disable-web-security'));}
const records=[],runs=[],logs=[];let active=null;const pendingBodies=new Set();
const round=n=>Math.round(n*100)/100;
function observe(page){
 page.setDefaultTimeout(20000);
 page.on('pageerror',error=>{if(active)active.errors.push({type:'javascript',message:error.message});});
 const requests=new Map();
 page.on('request',request=>{if(!active||!request.url().includes('/api/'))return;let payload;try{payload=request.postDataJSON();}catch{}const rec={phase:active.name,route:active.route||null,release:active.release,path:new URL(request.url()).pathname,action:payload?.action||null,started:performance.now()};requests.set(request,rec);records.push(rec);});
 page.on('requestfailed',request=>{const rec=requests.get(request);if(rec){rec.failed=request.failure()?.errorText||'Request failed';if(active)active.errors.push({type:'network',path:rec.path,message:rec.failed});}});
 page.on('response',response=>{const rec=requests.get(response.request());if(!rec)return;const job=(async()=>{rec.status=response.status();try{rec.response_bytes=(await response.body()).length;const sizes=await response.request().sizes();rec.response_body_transfer_bytes=sizes.responseBodySize;rec.response_headers_bytes=sizes.responseHeadersSize;}catch(error){rec.measurement_error=error.message;}rec.duration_ms=round(performance.now()-rec.started);delete rec.started;if(rec.status>=400&&active)active.errors.push({type:'http',path:rec.path,status:rec.status});})();pendingBodies.add(job);job.finally(()=>pendingBodies.delete(job));});
}
const ready=(child,marker)=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Startup timeout: '+marker)),60000);child.stdout.on('data',chunk=>{logs.push(chunk.toString());if(String(chunk).includes(marker)){clearTimeout(timer);resolve();}});child.stderr.on('data',chunk=>logs.push(chunk.toString()));child.on('exit',code=>{clearTimeout(timer);reject(new Error('Child exited '+code+' before '+marker));});});
const stop=child=>new Promise(resolve=>{if(!child||child.exitCode!==null){resolve();return;}const timer=setTimeout(()=>{child.kill('SIGKILL');resolve();},3000);child.once('exit',()=>{clearTimeout(timer);resolve();});child.kill('SIGTERM');});
const control=async body=>{const response=await fetch(apiOrigin+'/__fixture/control',{method:'POST',headers:{'Content-Type':'application/json','x-barberos-fixture':'local-test'},body:JSON.stringify(body)});assert.equal(response.status,200);assert.equal((await response.json()).ok,true);};
const metrics=async()=>{const r=await fetch(apiOrigin+'/__fixture/metrics');assert.equal(r.status,200);return await r.json();};
async function settle(page){await page.waitForLoadState('networkidle');await page.waitForTimeout(200);await Promise.allSettled([...pendingBodies]);}
async function navigate(page,route,mode){const start=performance.now();if(mode==='spa')await page.evaluate(url=>{history.pushState(null,'',url);window.dispatchEvent(new PopStateEvent('popstate'));},route.path);else await page.goto(origin+route.path);await page.waitForFunction(marker=>document.querySelector('#main')?.textContent?.replace(/\D/g,'').includes(marker)||document.querySelector('#main')?.textContent?.includes(marker),route.marker);const renderMs=round(performance.now()-start);await settle(page);assert.equal(await page.locator('#main [role="alert"]').count(),0,'Module alert on '+route.path);assert.equal(await page.getByRole('heading',{name:'Não foi possível abrir esta tela',exact:true}).count(),0);return renderMs;}
async function prepare(page,release){
 await page.goto(origin+'/login');await page.getByLabel('E-mail',{exact:true}).fill('owner-a@example.invalid');await page.getByLabel('Senha',{exact:true}).fill('TesteRC15!2026');await page.getByRole('button',{name:'Entrar',exact:true}).click();
 if(release==='rc15'){
  await page.getByRole('heading',{name:'Termos, privacidade e este dispositivo',exact:true}).waitFor();
  await page.getByLabel('Li e concordo com os Termos de Uso do BarberOS.',{exact:true}).check();
  await page.getByLabel('Li e estou ciente da Política de Privacidade e das informações sobre o tratamento de dados pessoais.',{exact:true}).check();
  await page.getByLabel('Li e aceito as condições de armazenamento local necessário ao funcionamento e à segurança do BarberOS neste dispositivo, descritas na Política de Cookies e Armazenamento Local.',{exact:true}).check();
  await page.getByLabel('Permitir cache privado criptografado neste dispositivo pessoal.',{exact:true}).check();
  await page.getByRole('button',{name:'Continuar',exact:true}).click();
 }else{
  await page.getByRole('heading',{name:'Termos e privacidade',exact:true}).waitFor();
  await page.getByLabel('Aceito os Termos de Uso.',{exact:true}).check();
  await page.getByLabel('Confirmo ciência da Política de Privacidade.',{exact:true}).check();
  await page.getByLabel('Confirmo ciência sobre cookies e armazenamento local.',{exact:true}).check();
  await page.getByRole('button',{name:'Aceitar e continuar',exact:true}).click();
 }
 await page.locator('#main').waitFor();await settle(page);
 // Leave the dashboard in a fresh document before measuring catalog reads.
 // This avoids counting a late home-summary request as catalog cold traffic.
 await page.goto(origin+'/app/conta');await page.getByRole('heading',{name:'Minha conta',exact:true}).waitFor();await settle(page);
}
async function storageMetadata(page,release){if(release!=='rc15')return {type:'RAM only'};return page.evaluate(async()=>{const request=indexedDB.open('barberos-smart-private-v1');const db=await new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});if(!db.objectStoreNames.contains('entries')){db.close();return {entries:0};}const q=db.transaction('entries').objectStore('entries').getAll();const rows=await new Promise((resolve,reject)=>{q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});db.close();return {entries:rows.length,bytes:rows.reduce((n,row)=>n+(Number(row.bytes)||0),0),domains:rows.map(row=>({domain:row.domain,action:row.action,encrypted:!!row.cipher})),plaintext:rows.some(row=>Object.keys(row).some(key=>['value','key','token','phone','customer_name'].includes(key)))};});}
async function privateCacheCounters(page,release){
 if(release!=='rc15')return null;
 return page.evaluate(async()=>{const storage=await import('/src/lib/smart-local-storage.ts');const {hits,misses,writes}=await storage.localStorageStatus();return {hits,misses,writes};});
}
function summarize(phase){const rows=records.filter(r=>r.release===phase.release&&r.phase===phase.name);const byAction={};for(const row of rows){const key=row.path+(row.action?':'+row.action:'');const entry=byAction[key]??{requests:0,response_bytes:0};entry.requests++;entry.response_bytes+=row.response_bytes||0;byAction[key]=entry;}return {requests:rows.length,response_bytes:rows.reduce((n,r)=>n+(r.response_bytes||0),0),response_body_transfer_bytes:rows.reduce((n,r)=>n+(r.response_body_transfer_bytes||0),0),byAction};}
async function sourceManifest(sourceRoot){const files={};async function visit(folder){for(const item of(await readdir(folder,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const abs=path.join(folder,item.name);if(item.isDirectory())await visit(abs);else if(item.isFile())files[path.relative(sourceRoot,abs)]=createHash('sha256').update(await readFile(abs)).digest('hex');}}for(const dir of ['src','server','shared'])await visit(path.join(sourceRoot,dir));return {sha256:createHash('sha256').update(JSON.stringify(files)).digest('hex'),files};}
async function run(release,sourceRoot){
 const temporary=await mkdtemp(path.join(tmpdir(),'barberos-bench-'+release+'-'));const profile=path.join(temporary,'browser');const frozen=path.join(temporary,'source');await mkdir(frozen,{recursive:true});for(const name of ['src','server','shared','public','index.html','vite.config.ts','package.json','tsconfig.json'])await cp(path.join(sourceRoot,name),path.join(frozen,name),{recursive:true});await symlink(path.join(root,'node_modules'),path.join(frozen,'node_modules'),'dir');sourceRoot=frozen;let context;let page;
 const env={...process.env,BARBEROS_TEST_ORIGIN:origin,BARBEROS_TEST_API_PORT:String(apiPort),BARBEROS_TEST_SOURCE_ROOT:sourceRoot,BARBEROS_TEST_RELEASE:release,BARBEROS_BENCH_SOURCE_ROOT:sourceRoot,BARBEROS_BENCH_WEB_PORT:String(webPort)};
 const fixture=spawn(process.execPath,['--experimental-strip-types','tests/isolated-db/http-harness.mjs'],{cwd:root,env,stdio:['ignore','pipe','pipe']});
 const vite=spawn(process.execPath,['tests/browser/benchmark-vite.mjs'],{cwd:root,env,stdio:['ignore','pipe','pipe']});
 const source=await sourceManifest(sourceRoot);await writeFile(path.join(evidence,'benchmark-'+release+'-source-manifest.json'),JSON.stringify(source,null,2));const result={release,source:release==='rc14'?'05aad95fc5abdf20cc4d64855ae8171dce3546e1':'working RC15 candidate',source_fingerprint:source.sha256,schema:'common synthetic baseline + current RC15 migrations',dataset:{customers_in_main_unit:102,added_benchmark_customers:100,products:1,services:3},phases:[]};runs.push(result);
 try{
  await Promise.all([ready(fixture,'LOCAL_FIXTURE_READY'),ready(vite,'BENCHMARK_VITE_READY')]);
  await control({action:'seed_benchmark_customers',count:100});
  context=await chromium.launchPersistentContext(profile,launch);page=await context.newPage();observe(page);await prepare(page,release);
  const preparedAt=Date.now();
  for(const name of ['cold','warm_spa','reload','reopen']){
   if(name==='reopen'){await context.close();context=await chromium.launchPersistentContext(profile,launch);page=await context.newPage();observe(page);}
   await control({action:'reset_metrics'});
   const phase={release,name,started_at:new Date().toISOString(),age_since_preparation_ms:Date.now()-preparedAt,errors:[],routes:[],database_before:(await metrics()).database};active=phase;
   for(const [index,route]of routes.entries()){
    phase.route=route.name;const mode=name==='reload'||name==='reopen'&&index===0?'full':'spa';
    const before=mode==='full'?{hits:0,misses:0,writes:0}:await privateCacheCounters(page,release);
    const render=await navigate(page,route,mode),after=await privateCacheCounters(page,release);
    const privateCache=after?{hits:after.hits-before.hits,misses:after.misses-before.misses,writes:after.writes-before.writes}:null;
    phase.routes.push({route:route.path,mode,render_ms:render,private_cache:privateCache});
   }
   await settle(page);phase.server=await metrics();phase.storage=await storageMetadata(page,release);phase.database_growth_bytes=phase.server.database.bytes-phase.database_before.bytes;
   if(release==='rc15'){const counts=phase.routes.reduce((sum,r)=>({hits:sum.hits+r.private_cache.hits,misses:sum.misses+r.private_cache.misses,writes:sum.writes+r.private_cache.writes}),{hits:0,misses:0,writes:0});phase.private_cache={...counts,hit_ratio:counts.hits+counts.misses?counts.hits/(counts.hits+counts.misses):null,scope:'persistent encrypted cache only; RAM hits are not counted'};}
   delete phase.route;phase.browser=summarize(phase);active=null;result.phases.push(phase);assert.deepEqual(phase.errors,[],release+' '+name+' errors');assert.equal(phase.server.apiCalls,phase.browser.requests,'All backend HTTP calls must be observed by the browser measurement');
   if(release==='rc15'){assert.equal(phase.storage.plaintext,false);assert.ok(phase.storage.entries>0,'Expected actual persistent ciphertext');}
   console.log('BENCHMARK_PHASE',release,name,JSON.stringify({browser:phase.browser.requests,bytes:phase.browser.response_bytes,rpc:phase.server.rpcCalls,auth:phase.server.authCalls}));
  }
  result.status='passed';
 }catch(error){active=null;result.status='failed';result.error=error.message;if(page){result.body=await page.locator('body').innerText().catch(()=>'');await page.screenshot({path:path.join(evidence,'benchmark-'+release+'-failure.png'),fullPage:true}).catch(()=>{});}throw error;}
 finally{if(context)await context.close();await stop(vite);await stop(fixture);await rm(temporary,{recursive:true,force:true});}
}
const startedAt=new Date().toISOString();
try{await run('rc14',rc14Root);await run('rc15',root);}catch(error){console.error('BENCHMARK_FAILED',error.message);process.exitCode=1;}
finally{
 const limitations=['Vite em desenvolvimento e comunicação local: os tempos não medem a latência de produção.','Frontend e BFF reais de cada release; o schema sintético atual é comum às duas versões para comparar aplicação e cache.','Supabase Auth e o transporte de rede são simulados; as funções RPC e as permissões PostgreSQL executam em PostgreSQL 19.0/PGlite 0.6.3. A produção auditada usa PostgreSQL 17.12; este ambiente não substitui uma homologação hospedada nessa versão.','Os bytes são corpos JSON de respostas HTTP, não egress faturado de Supabase/Vercel. JS, CSS, imagens, cabeçalhos e TLS não entram na comparação response_bytes.','Uma execução controlada por release, com 102 clientes fictícios na unidade principal (100 adicionados para a comparação), um produto e três serviços. Modo equilibrado e cache opcional permitido em dispositivo pessoal na RC15. Paginação e redução dos campos de clientes também influenciam os bytes, além do cache. Não há projeção de custo mensal.','Reopen fecha o processo Chromium e reabre o mesmo perfil e cookies, com validação online da sessão. Não representa operação offline.','A agenda RC14 tem uma falha de renderização reproduzida separadamente e foi excluída para não contar tela quebrada como ganho de desempenho.','Cold é a primeira abertura dos três catálogos após login e aceite jurídico; preparo de autenticação e carregamento inicial ficam fora da medição. Antes de medir, as duas versões abrem Minha conta em um documento novo para encerrar a atividade do painel inicial.'];
 const output={started_at:startedAt,finished_at:new Date().toISOString(),synthetic:true,environment:{browser:'Chromium',web_security:'enabled',frontend:'Vite development server',database:'PostgreSQL 19.0 / PGlite 0.6.3 (WASM)',auth:'simulated',routes:routes.map(r=>r.path),mode:'balanced',rc15_device:'trusted optional encrypted cache'},limitations,runs,requests:records};
 await writeFile(path.join(evidence,'benchmark.json'),JSON.stringify(output,null,2));
 await writeFile(path.join(evidence,'benchmark-servers.log'),logs.join(''));
 const lines=['# Benchmark local controlado RC14 / RC15','',`Execução iniciada em ${new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'medium'}).format(new Date(startedAt))} (America/Sao_Paulo). Dados exclusivamente fictícios.`, '', '| Fase | Release | HTTP da aplicação | Corpo JSON recebido (bytes) | RPC no transporte | Auth no transporte | Gate jurídico separado |', '| --- | --- | ---: | ---: | ---: | ---: | ---: |'];
 for(const r of runs)for(const p of r.phases)lines.push(`| ${p.name} | ${r.release.toUpperCase()} | ${p.browser.requests} | ${p.browser.response_bytes} | ${p.server.rpcCalls} | ${p.server.authCalls} | ${p.server.byRpcAction['barberos_legal:gate']||0} |`);
 lines.push('','## Interpretação','', 'As contagens vêm das requisições observadas pelo navegador e das chamadas efetivas do BFF ao transporte local. Os bytes representam corpos de resposta HTTP da aplicação. Cada fase percorre serviços, clientes e estoque. `cold` e `warm_spa` usam navegação SPA; `reload` abre cada rota como documento novo; `reopen` fecha o processo Chromium, reabre o mesmo perfil e percorre as três rotas com validação online da sessão.','');
 if(runs.length===2&&runs.every(r=>r.status==='passed'))for(const p of runs[0].phases){const next=runs[1].phases.find(x=>x.name===p.name);const pct=(before,after)=>before?round((before-after)/before*100)+'%':after===0?'sem chamadas nas duas versões':'base zero; sem percentual';lines.push(`- **${p.name}:** HTTP ${p.browser.requests} → ${next.browser.requests} (${pct(p.browser.requests,next.browser.requests)} de redução); corpos JSON ${p.browser.response_bytes} → ${next.browser.response_bytes} bytes (${pct(p.browser.response_bytes,next.browser.response_bytes)}); RPC ${p.server.rpcCalls} → ${next.server.rpcCalls}.`);}
 else lines.push('A comparação está incompleta. Consulte o erro em benchmark.json; não interpretar medições parciais como ganho comprovado.');
 lines.push('','## Tempos locais até os dados ficarem visíveis','', '| Release | Fase | Serviços (ms) | Clientes (ms) | Estoque (ms) |','| --- | --- | ---: | ---: | ---: |');
 for(const r of runs)for(const p of r.phases)lines.push(`| ${r.release.toUpperCase()} | ${p.name} | ${p.routes.map(x=>x.render_ms).join(' | ')} |`);
 lines.push('','Esses tempos incluem execução local do navegador/Vite e não sustentam promessas de desempenho de produção. O tempo de estabilização entre telas é separado do tempo até o primeiro registro esperado ficar visível.','', '## Limitações','',...limitations.map(x=>'- '+x),'','Detalhes por ação, métricas do backend e metadados de cache criptografado estão em `evidence/benchmark.json`.');
 lines.push('','## Cache persistente e tamanho do banco sintético','','| Release | Fase | Acertos persistentes | Falhas de busca persistente | Taxa de acerto persistente | Bytes contabilizados pelo cache | Variação do banco local (bytes) |','| --- | --- | ---: | ---: | ---: | ---: | ---: |');
 for(const r of runs)for(const p of r.phases)lines.push(`| ${r.release.toUpperCase()} | ${p.name} | ${p.private_cache?.hits??'não instrumentado'} | ${p.private_cache?.misses??'não instrumentado'} | ${p.private_cache?.hit_ratio==null?'sem sondagem':round(p.private_cache.hit_ratio*100)+'%'} | ${p.storage.bytes??'não persistente'} | ${p.database_growth_bytes} |`);
 lines.push('','A taxa acima usa os contadores reais de leitura do armazenamento privado criptografado. Os bytes do cache são a soma dos metadados de tamanho das entradas, usada pelo limite de armazenamento da aplicação; não representam todo o espaço em disco ocupado pelo perfil do navegador. Uma consulta respondida diretamente pela RAM não sonda o IndexedDB e não entra no denominador. Zero sondagens é apresentado sem percentual. Os deltas são somados por rota, considerando que cada reload reinicia os contadores do documento. O tamanho do banco é `pg_database_size(current_database())` no PostgreSQL sintético; a coleta é uma sonda local excluída dos contadores de aplicação. Variação zero nesta carga de leitura não significa ausência de crescimento em uso comercial.');
 await writeFile(path.join(root,'docs/RC15/BENCHMARK_LOCAL.md'),lines.join('\n')+'\n');
 console.log('BENCHMARK_RESULT',JSON.stringify(runs.map(r=>({release:r.release,status:r.status,phases:r.phases.length}))));
}
